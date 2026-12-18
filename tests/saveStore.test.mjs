import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { MemoryStorage, createAppServer, installLocalStorage } from './helpers.mjs';

let app;
let gs;
let originalLocalStorage;

before(async () => {
  originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  app = await createAppServer(['/src/state/gameState.ts']);
  gs = app.modules['/src/state/gameState.ts'];
});

afterEach(() => {
  gs.setSaveWriteErrorHandler(null);
});

after(async () => {
  await app?.server.close();
  if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
  else delete globalThis.localStorage;
});

test('a pre-v13 save is reset only after its raw data is backed up, and the reset notice is complete', () => {
  const oldSave = JSON.stringify({
    version: 12,
    teeth: 5000,
    manorTier: 2,
    bridgeUnlocked: true,
    day: 9,
    donations: ['codling'],
    inventory: { codling: 3 },
  });
  const storage = installLocalStorage({ [gs.SAVE_KEY]: oldSave });

  const state = gs.loadState();

  assert.equal(state.version, 13);
  assert.equal(state.teeth, 500);
  assert.equal(state.manorTier, 0);
  assert.equal(state.bridgeUnlocked, false);
  assert.equal(state.day, 1);
  assert.deepEqual(state.donations, []);
  assert.equal(storage.getItem(gs.SAVE_BACKUP_KEY), oldSave);
  assert.equal(gs.saveWasReset, true);
  assert.deepEqual(gs.saveResetNotice, {
    reason: 'pre-v13',
    raw: oldSave,
    backedUp: true,
    backupError: null,
  });
});

test('corrupt save data is backed up before reset, including invalid JSON and non-object JSON', () => {
  for (const raw of ['{"version":13,', 'null', '[]', '"not a save"']) {
    const storage = installLocalStorage({ [gs.SAVE_KEY]: raw });
    const state = gs.loadState();

    assert.equal(state.version, 13);
    assert.equal(state.teeth, 500);
    assert.equal(storage.getItem(gs.SAVE_BACKUP_KEY), raw, `raw backup for ${raw}`);
    assert.equal(gs.saveWasReset, true);
    assert.deepEqual(gs.saveResetNotice, {
      reason: 'corrupt',
      raw,
      backedUp: true,
      backupError: null,
    });
  }
});

test('a valid v13 save loads normally, keeps progress, normalizes bad fields, and creates no backup', () => {
  const initial = gs.createInitialState();
  const raw = JSON.stringify({
    ...initial,
    version: 13,
    teeth: 4321,
    day: 12,
    storage: { codling: 2.9, driftwood: -1, sea_glass: '3', nope: 4 },
    roster: {
      ...initial.roster,
      lessons: 99,
      bought: ['bait_ragworm', 7],
      bait: { boost: 'bad', casts: 2 },
    },
    sanctum: {
      target: 'nowhere',
      visited: ['kitchen', 4],
      finish: { kitchen: { floor: 'salt_stripe', wall: 5 } },
      daily: { kitchen: 'bad', hall: 3 },
    },
    unlocks: { ...initial.unlocks, sold: -5, seen: ['reli1', 9] },
    placedProps: [],
  });
  const storage = installLocalStorage({ [gs.SAVE_KEY]: raw });

  const state = gs.loadState();

  assert.equal(state.teeth, 4321);
  assert.equal(state.day, 12);
  assert.deepEqual(state.storage, { codling: 2 });
  assert.equal(state.roster.lessons, 3);
  assert.deepEqual(state.roster.bought, ['bait_ragworm']);
  assert.equal(state.roster.bait.boost, 1);
  assert.equal(state.roster.bait.casts, 2);
  assert.equal(state.sanctum.target, 'hall');
  assert.deepEqual(state.sanctum.visited, ['hall', 'kitchen']);
  assert.deepEqual(state.sanctum.finish, { kitchen: { floor: 'salt_stripe', wall: '' } });
  assert.deepEqual(state.sanctum.daily, { hall: 3 });
  assert.equal(state.unlocks.sold, 0);
  assert.deepEqual(state.unlocks.seen, ['reli1']);
  assert.equal(gs.saveWasReset, false);
  assert.equal(gs.saveResetNotice, null);
  assert.equal(storage.getItem(gs.SAVE_BACKUP_KEY), null);
});

test('if the backup write fails (quota), the raw save is still kept in the notice for export', () => {
  const oldSave = JSON.stringify({ version: 12, teeth: 5000 });
  const storage = installLocalStorage({ [gs.SAVE_KEY]: oldSave });
  storage.failKeys.add(gs.SAVE_BACKUP_KEY);

  const state = gs.loadState();

  assert.equal(state.version, 13);
  assert.equal(storage.getItem(gs.SAVE_BACKUP_KEY), null);
  assert.equal(gs.saveResetNotice.reason, 'pre-v13');
  assert.equal(gs.saveResetNotice.raw, oldSave);
  assert.equal(gs.saveResetNotice.backedUp, false);
  assert.match(gs.saveResetNotice.backupError, /storage is full/i);
  assert.match(gs.saveWriteError, /storage is full/i);
});

test('restoreSaveBackup puts the raw backup back into the active slot', () => {
  const oldSave = JSON.stringify({ version: 12, teeth: 5000 });
  const storage = installLocalStorage({ [gs.SAVE_KEY]: oldSave });
  gs.loadState();

  storage.setItem(gs.SAVE_KEY, JSON.stringify({ version: 13, marker: 'fresh' }));
  assert.equal(gs.restoreSaveBackup(), true);
  assert.equal(storage.getItem(gs.SAVE_KEY), oldSave);
  assert.equal(storage.getItem(gs.SAVE_BACKUP_KEY), oldSave);

  const empty = installLocalStorage();
  assert.equal(gs.restoreSaveBackup(), false);
  assert.equal(empty.getItem(gs.SAVE_KEY), null);
});

test('saveState reports quota failures, avoids duplicate alerts, and clears the warning after a successful save', () => {
  const storage = installLocalStorage();
  const state = gs.createInitialState();
  const seen = [];
  gs.setSaveWriteErrorHandler((message) => seen.push(message));
  storage.failKeys.add(gs.SAVE_KEY);

  assert.equal(gs.saveState(state), false);
  assert.match(gs.saveWriteError, /storage is full/i);
  assert.equal(seen.length, 1);
  assert.match(seen[0], /storage is full/i);
  assert.equal(storage.getItem(gs.SAVE_KEY), null);

  assert.equal(gs.saveState(state), false);
  assert.equal(seen.length, 1, 'the same error should not fire the alert again');

  storage.failKeys.delete(gs.SAVE_KEY);
  assert.equal(gs.saveState(state), true);
  assert.equal(gs.saveWriteError, null);
  assert.deepEqual(seen, [seen[0], null]);
  assert.equal(JSON.parse(storage.getItem(gs.SAVE_KEY)).version, 13);
});

test('loadState reports a storage read failure instead of throwing', () => {
  const original = new MemoryStorage();
  original.getItem = () => {
    throw new Error('blocked');
  };
  Object.defineProperty(globalThis, 'localStorage', { value: original, configurable: true, writable: true });

  const state = gs.loadState();

  assert.equal(state.version, 13);
  assert.match(gs.saveWriteError, /blocked saving/i);
  assert.equal(gs.saveResetNotice, null);
});
