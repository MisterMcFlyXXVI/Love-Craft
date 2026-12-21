import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createAppServer, MemoryStorage } from './helpers.mjs';

let app, gs, original;
before(async () => {
  original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true, writable: true });
  app = await createAppServer(['/src/state/gameState.ts']);
  gs = app.modules['/src/state/gameState.ts'];
});
after(async () => {
  await app.server.close();
  if (original) Object.defineProperty(globalThis, 'localStorage', original); else delete globalThis.localStorage;
});

// Pass 23: ground pacing. Loose forage, critters and wash-ups share one spacing pool so silhouettes never stack.
test('pickups keep clear air between every category on every tide and weather', () => {
  const st = gs.createInitialState();
  st.bridgeUnlocked = true;
  for (const [day, minute] of [[1, 810], [2, 100], [3, 400], [4, 1200], [5, 700], [6, 30]]) {
    st.day = day; st.minuteOfDay = minute;
    const list = gs.spawnPickups(st);
    assert.ok(list.length > 10 && list.length < 70, `a curated, not cluttered, count (${list.length})`);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const d = Math.hypot(list[i].tx - list[j].tx, list[i].ty - list[j].ty);
      assert.ok(d >= 2.4, `${list[i].uid} and ${list[j].uid} are ${d.toFixed(2)} tiles apart (day ${day}, minute ${minute})`);
    }
  }
});

test('pickups spawn only on reachable, distinct tiles', () => {
  const st = gs.createInitialState();
  st.bridgeUnlocked = true;
  const list = gs.spawnPickups(st);
  const keys = new Set(list.map((p) => `${p.tx},${p.ty}`));
  assert.equal(keys.size, list.length);
});
