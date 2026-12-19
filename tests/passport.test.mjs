import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createAppServer, installLocalStorage } from './helpers.mjs';

let app;
let pp;
let gs;
let originalLocalStorage;

before(async () => {
  originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  app = await createAppServer(['/src/data/passport.ts', '/src/state/gameState.ts']);
  pp = app.modules['/src/data/passport.ts'];
  gs = app.modules['/src/state/gameState.ts'];
});

after(async () => {
  await app?.server.close();
  if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
  else delete globalThis.localStorage;
});

const baseGate = () => ({
  devotion: 12,
  roster: { instalments: 0, selene: 0, lessons: 0, tracks: [], appraised: [], refused: [], setDay: 0, lessonNight: -1, seleneDay: -1, worn: { cloak: '', hat: '', top: '', accessory: '' }, finishesOwned: [], finish: { floor: '', wall: '' }, boughtDay: -1, bought: [], commissioned: [], bait: { boost: 1, casts: 0 }, wisp: { night: -1, got: [], choice: '' }, tangents: 0 },
  visitors: {},
  milestones: [],
  grottoVisits: 0,
  donations: [],
});

test('a new game starts with the shore look and the creator unseen; legacy saves keep the current head and skip it', () => {
  const fresh = pp.defaultPassport();
  assert.equal(fresh.creatorSeen, false);
  assert.equal(fresh.name, 'Groundskeeper');
  assert.equal(fresh.skin, '#f6cfa8');
  assert.equal(fresh.hairStyle, 'cap');
  assert.equal(fresh.hairColor, '#6a4026');
  assert.equal(fresh.eyeShape, 'round');
  assert.equal(fresh.eyeColor, '#2a1f2d');
  assert.equal(fresh.mouth, 'smile');
  assert.equal(fresh.nose, 'button');
  assert.equal(fresh.sigil, 'none');
  assert.deepEqual(fresh.packs, ['shore']);

  const legacy = pp.legacyPassport();
  assert.equal(legacy.creatorSeen, true);
  assert.deepEqual(pp.normalizePassport(undefined), legacy);
  assert.deepEqual(pp.normalizePassport(null), legacy);
  assert.deepEqual(pp.normalizePassport('nope'), legacy);
  assert.deepEqual(pp.normalizePassport([]), legacy);
});

test('normalizePassport clamps birthday, names, palette values and packs', () => {
  const p = pp.normalizePassport({
    name: '  <b>Wren   Tides of the Hollow</b>  ',
    month: 2,
    day: 31,
    skin: '#ff00ff',
    hairStyle: 'mohawk',
    hairColor: '#3F7F8A',
    eyeShape: 'goggle',
    mouth: 'cat',
    sigil: 'rune',
    packs: ['abyss', 'shore', 'bogus', 7],
  });
  assert.equal(p.month, 2);
  assert.equal(p.day, 29, 'February clamps to 29 days');
  assert.ok(p.name.startsWith('Wren Tides of'), `name kept: ${p.name}`);
  assert.ok(p.name.length <= 16);
  assert.equal(/[<>]/.test(p.name), false, 'markup is stripped from the name');
  assert.equal(p.skin, '#f6cfa8', 'unknown hex falls back to the shell tone');
  assert.equal(p.hairStyle, 'cap', 'unknown hair style falls back to the cap');
  assert.equal(p.hairColor, '#3f7f8a', 'a palette hex is kept');
  assert.equal(p.eyeShape, 'goggle');
  assert.equal(p.mouth, 'cat');
  assert.equal(p.sigil, 'rune');
  assert.deepEqual(p.packs, ['shore', 'abyss']);
  assert.equal(p.creatorSeen, true, 'a partial block without creatorSeen keeps existing saves out of the creator');

  const clamped = pp.normalizePassport({ month: 13, day: 5, creatorSeen: false });
  assert.equal(clamped.month, 12);
  assert.equal(clamped.day, 5);
  assert.equal(clamped.creatorSeen, false);
  assert.equal(pp.normalizePassport({ month: 4, day: 31 }).day, 30);
  assert.equal(pp.normalizePassport({ month: 0, day: 0 }).month, 1);
  assert.equal(pp.cleanName('   '), 'Groundskeeper');
  assert.equal(pp.cleanName(42), 'Groundskeeper');
  assert.equal(pp.cleanName('  a   b  '), 'a b');
});

test('tide-signs cover the whole year with the lantern wrapping into January', () => {
  assert.equal(pp.tideSign(1, 1).name, 'The Lantern');
  assert.equal(pp.tideSign(1, 19).name, 'The Lantern');
  assert.equal(pp.tideSign(1, 20).name, 'The Anchor');
  assert.equal(pp.tideSign(2, 19).name, 'The Tide');
  assert.equal(pp.tideSign(6, 21).name, 'The Compass');
  assert.equal(pp.tideSign(8, 23).name, 'The Skiff');
  assert.equal(pp.tideSign(12, 21).name, 'The Deep');
  assert.equal(pp.tideSign(12, 24).name, 'The Lantern');
  assert.equal(pp.tideSign(13, 40).name, 'The Lantern', 'out-of-range dates clamp before lookup');
  for (let m = 1; m <= 12; m++) for (const d of [1, 10, 20]) assert.ok(pp.tideSign(m, d).omen.length > 8);
});

test('unlockable packs follow Devotion, tithe instalments, visitor milestones and the Grotto / Reliquary', () => {
  const base = baseGate();
  assert.deepEqual(pp.unlockedPackIds(base, 12), ['shore']);
  assert.deepEqual(pp.unlockedPackIds(base, 19), ['shore']);
  assert.deepEqual(pp.unlockedPackIds(base, 20), ['shore', 'devotion']);
  assert.deepEqual(pp.unlockedPackIds({ ...base, roster: { ...base.roster, instalments: 1 } }, 12), ['shore', 'tithe']);
  for (const gate of [
    { ...base, milestones: ['first_friend'] },
    { ...base, roster: { ...base.roster, selene: 1 } },
    { ...base, roster: { ...base.roster, lessons: 1 } },
    { ...base, roster: { ...base.roster, tracks: ['salt_lullaby'] } },
    { ...base, visitors: { marrow: { step: 1, lastTrade: 0, lastService: 0 } } },
  ]) assert.ok(pp.unlockedPackIds(gate, 12).includes('visitors'), 'visitor milestone unlocks the Visitors\' Pack');
  assert.ok(pp.unlockedPackIds({ ...base, grottoVisits: 1 }, 12).includes('abyss'));
  assert.ok(pp.unlockedPackIds({ ...base, donations: ['a', 'b', 'c', 'd', 'e'] }, 12).includes('abyss'));
  assert.equal(pp.unlockedPackIds({ ...base, donations: ['a', 'b', 'c', 'd'] }, 12).includes('abyss'), false);

  const p = pp.legacyPassport();
  const added = pp.refreshPassportUnlocks(p, { ...base, roster: { ...base.roster, instalments: 2 } }, 30);
  assert.deepEqual([...added].sort(), ['devotion', 'tithe']);
  assert.deepEqual(p.packs, ['shore', 'devotion', 'tithe']);
  assert.deepEqual(pp.refreshPassportUnlocks(p, { ...base, roster: { ...base.roster, instalments: 2 } }, 30), [], 'no repeat unlocks');
  assert.ok(pp.PASSPORT_PACKS.every((x) => pp.ALL_PACK_IDS.includes(x.id)));
  assert.equal(pp.PACK_LABEL.abyss, 'Abyssal Pack');
});

test('the passport look maps to the shared head look and staged looks unlock every pack', () => {
  const look = pp.playerHeadLook(pp.stagedPassport('wave'));
  assert.equal(look.hairStyle, 'wave');
  assert.equal(look.hair, '#3f7f8a');
  assert.equal(look.skin, '#b4dccf');
  assert.equal(look.eyes, 'goggle');
  assert.equal(look.iris, '#6a4a8a');
  assert.equal(look.nose, 'button');
  assert.equal(look.sigil, 'wave');
  assert.equal(look.sigilColor, '#d9b14a');
  assert.equal(look.ears, 'round');
  for (const kind of ['hood', 'crest']) {
    const staged = pp.stagedPassport(kind);
    assert.equal(staged.hairStyle, kind);
    assert.equal(staged.creatorSeen, true);
    assert.deepEqual([...staged.packs].sort(), [...pp.ALL_PACK_IDS].sort());
  }
});

test('v13 saves without a passport block keep the legacy look; new saves and round-trips keep the passport', () => {
  const initial = gs.createInitialState();
  assert.equal(initial.version, 13);
  assert.equal(initial.passport.creatorSeen, false);

  const legacy = { ...initial, version: 13, teeth: 4321, day: 12 };
  delete legacy.passport;
  let storage = installLocalStorage({ [gs.SAVE_KEY]: JSON.stringify(legacy) });
  const loaded = gs.loadState();
  assert.equal(loaded.version, 13);
  assert.equal(loaded.teeth, 4321);
  assert.equal(loaded.day, 12);
  assert.equal(loaded.passport.creatorSeen, true);
  assert.equal(loaded.passport.name, 'Groundskeeper');
  assert.equal(loaded.passport.hairStyle, 'cap');
  assert.deepEqual(loaded.passport.packs, ['shore']);
  assert.equal(storage.getItem(gs.SAVE_BACKUP_KEY), null, 'no backup or reset for a v13 save');

  const fresh = gs.createInitialState();
  fresh.passport = { ...pp.stagedPassport('wave'), creatorSeen: true, packs: ['shore', 'devotion'] };
  fresh.roster.instalments = 2;
  storage = installLocalStorage({ [gs.SAVE_KEY]: JSON.stringify(fresh) });
  const trip = gs.loadState();
  assert.equal(trip.passport.name, 'Wren');
  assert.equal(trip.passport.month, 6);
  assert.equal(trip.passport.day, 21);
  assert.equal(trip.passport.hairStyle, 'wave');
  assert.equal(trip.passport.sigil, 'wave');
  assert.equal(trip.passport.creatorSeen, true);
  assert.ok(trip.passport.packs.includes('shore') && trip.passport.packs.includes('devotion') && trip.passport.packs.includes('tithe'), 'earned packs are restored on load');
  assert.equal(storage.getItem(gs.SAVE_BACKUP_KEY), null);
});
