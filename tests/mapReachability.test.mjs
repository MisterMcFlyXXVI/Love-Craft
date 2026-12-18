import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createAppServer } from './helpers.mjs';

let app;
let gameState;
let worldMap;

before(async () => {
  app = await createAppServer(['/src/state/gameState.ts', '/src/data/worldMap.ts']);
  gameState = app.modules['/src/state/gameState.ts'];
  worldMap = app.modules['/src/data/worldMap.ts'];
});

after(async () => {
  await app?.server.close();
});

const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BLOCKED = new Set(['deep_water', 'shallow_water', 'channel', 'cliff']);

/** Independent BFS mirroring the map's documented rules: same-tier walking, ramps, ladders and vault crossings. */
function bfs(includeTraversalLinks) {
  const W = gameState.PENINSULA_W;
  const H = gameState.PENINSULA_H;
  const grid = gameState.PENINSULA_GRID;
  const elev = gameState.PENINSULA_ELEV;
  const walkable = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    return !BLOCKED.has(grid[y][x]);
  };
  const links = new Map();
  const link = (a, b) => {
    for (const [from, to] of [[a, b], [b, a]]) {
      const key = `${from.tx},${from.ty}`;
      if (!links.has(key)) links.set(key, []);
      links.get(key).push([to.tx, to.ty]);
    }
  };
  if (includeTraversalLinks) {
    for (const spot of worldMap.LADDER_SPOTS) link(spot.lower, spot.upper);
    for (const crossing of worldMap.VAULT_CROSSINGS) link(crossing.a, crossing.b);
  }

  const startX = Math.floor(worldMap.LAYOUT.spawn.x);
  const startY = Math.floor(worldMap.LAYOUT.spawn.y);
  const seen = Array.from({ length: H }, () => Array(W).fill(false));
  assert.ok(walkable(startX, startY), 'spawn tile must be walkable');
  seen[startY][startX] = true;
  const stack = [[startX, startY]];
  while (stack.length) {
    const [x, y] = stack.pop();
    const onRamp = Boolean(worldMap.rampAt(x, y));
    const jumps = includeTraversalLinks ? (links.get(`${x},${y}`) ?? []) : [];
    const neighbors = [
      ...D4.map(([dx, dy]) => [x + dx, y + dy, false]),
      ...jumps.map(([nx, ny]) => [nx, ny, true]),
    ];
    for (const [nx, ny, jump] of neighbors) {
      if (!walkable(nx, ny) || seen[ny][nx]) continue;
      if (!jump && !onRamp && !worldMap.rampAt(nx, ny) && elev[ny][nx] !== elev[y][x]) continue;
      seen[ny][nx] = true;
      stack.push([nx, ny]);
    }
  }
  return seen;
}

test('full-tool BFS from spawn matches REACH and covers all four elevation tiers', () => {
  const reach = worldMap.REACH;
  const seen = bfs(true);
  const W = gameState.PENINSULA_W;
  const H = gameState.PENINSULA_H;
  const mismatches = [];
  const tiers = new Set();
  let reachableCount = 0;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (Boolean(seen[y][x]) !== Boolean(reach[y][x])) mismatches.push(`(${x},${y})`);
      if (reach[y][x]) {
        reachableCount++;
        tiers.add(gameState.PENINSULA_ELEV[y][x]);
        assert.ok(!BLOCKED.has(gameState.PENINSULA_GRID[y][x]), `REACH contains blocked tile (${x},${y})`);
      }
    }
  }

  assert.equal(mismatches.length, 0, `BFS and REACH differ at: ${mismatches.slice(0, 8).join(', ')}`);
  assert.ok(reachableCount > 3000, `expected a large connected island, got ${reachableCount} reachable tiles`);
  assert.deepEqual([...tiers].sort((a, b) => a - b), [0, 1, 2, 3], 'all four land tiers must be reachable');
  assert.equal(reach[Math.floor(worldMap.LAYOUT.spawn.y)][Math.floor(worldMap.LAYOUT.spawn.x)], true);
});

test('every ladder spot and vault crossing connects reachable tiles, and traversal opens extra areas', () => {
  const reach = worldMap.REACH;
  const withoutLinks = bfs(false);
  const count = (matrix) => matrix.flat().filter(Boolean).length;

  for (const spot of worldMap.LADDER_SPOTS) {
    assert.equal(reach[spot.lower.ty][spot.lower.tx], true, `ladder lower tile ${spot.name}`);
    assert.equal(reach[spot.upper.ty][spot.upper.tx], true, `ladder upper tile ${spot.name}`);
  }
  for (const crossing of worldMap.VAULT_CROSSINGS) {
    assert.equal(reach[crossing.a.ty][crossing.a.tx], true, `vault crossing ${crossing.id} side A`);
    assert.equal(reach[crossing.b.ty][crossing.b.tx], true, `vault crossing ${crossing.id} side B`);
  }
  assert.ok(count(reach) > count(withoutLinks), 'ladders/vaults should reach tiles that walking alone cannot');
});

test('world nodes sit on reachable tiles or next to a same-tier reachable tile', () => {
  const reach = worldMap.REACH;
  const elev = gameState.PENINSULA_ELEV;
  const ok = (node) =>
    reach[node.ty]?.[node.tx] ||
    D4.some(([dx, dy]) => reach[node.ty + dy]?.[node.tx + dx] && elev[node.ty + dy][node.tx + dx] === elev[node.ty][node.tx]);

  assert.ok(worldMap.NODES.length > 0);
  for (const node of worldMap.NODES) {
    assert.ok(ok(node), `node ${node.id} at (${node.tx},${node.ty}) is unreachable`);
  }
});
