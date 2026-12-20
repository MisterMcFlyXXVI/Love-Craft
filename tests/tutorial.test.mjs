import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createAppServer, installLocalStorage } from './helpers.mjs';

let app;
let tut;
let gs;
let originalLocalStorage;

before(async () => {
  originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  app = await createAppServer(['/src/data/tutorial.ts', '/src/state/gameState.ts']);
  tut = app.modules['/src/data/tutorial.ts'];
  gs = app.modules['/src/state/gameState.ts'];
});

after(async () => {
  await app?.server.close();
  if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
  else delete globalThis.localStorage;
});

test('a new game starts the First-Tide arc hidden behind the intro, then shows beat one', () => {
  const t = tut.defaultTutorial();
  assert.equal(t.arc, 'first-tide');
  assert.equal(t.introSeen, false);
  assert.equal(t.skipped, false);
  assert.equal(t.step, 0);
  assert.equal(tut.tutorialView({ tutorial: t }), null);
  t.introSeen = true;
  const v = tut.tutorialView({ tutorial: t });
  assert.equal(v.step, 0);
  assert.equal(v.total, 4);
  assert.match(v.kicker, /First-Tide/);
  assert.equal(v.title, 'Meet Obediah Marsh');
  assert.equal(v.actionLabel, 'Skip');
  assert.equal(v.checks.length, 1);
  assert.match(v.goal, /Obediah/);
});

test('legacy v13 saves, malformed blocks and old Shoreline Guide blocks default to the hidden completed state', () => {
  assert.deepEqual(tut.normalizeTutorial(undefined), tut.legacyTutorial());
  assert.deepEqual(tut.normalizeTutorial(null), tut.legacyTutorial());
  assert.deepEqual(tut.normalizeTutorial('nope'), tut.legacyTutorial());
  assert.equal(tut.tutorialView({ tutorial: tut.normalizeTutorial(undefined) }), null);

  // Pass 20 Shoreline Guide shape (no First-Tide arc marker) stays hidden for existing saves.
  const oldGuide = { introSeen: true, skipped: false, step: 1, fetched: 3, satchel: true, crafted: true, toolUsed: false, caught: false, exchanged: false };
  assert.deepEqual(tut.normalizeTutorial(oldGuide), tut.legacyTutorial());

  const clamped = tut.normalizeTutorial({ arc: 'first-tide', introSeen: true, skipped: false, step: 99, foraged: -4, met: 'yes', gear: true, caught: 1 });
  assert.equal(clamped.step, 4);
  assert.equal(clamped.foraged, 0);
  assert.equal(clamped.met, false);
  assert.equal(clamped.gear, true);
  assert.equal(clamped.caught, false);
});

test('beat one: meeting Obediah Marsh advances to Storage & Starter Gear', () => {
  const t = { ...tut.defaultTutorial(), introSeen: true };
  assert.equal(tut.tutorialNoteMeetObediah(t), true);
  assert.equal(t.met, true);
  assert.equal(t.step, 1);
  assert.equal(tut.tutorialNoteMeetObediah(t), false);
  const v = tut.tutorialView({ tutorial: t });
  assert.equal(v.title, 'Storage & Starter Gear');
  assert.equal(v.step, 1);
  assert.match(v.goal, /Satchel|Storage/);
});

test('beat two: placing, stowing or storing starter gear advances to Gather & Sell', () => {
  const t = { ...tut.defaultTutorial(), introSeen: true, step: 1, met: true };
  assert.equal(tut.tutorialNoteGear(t), true);
  assert.equal(t.step, 2);
  assert.equal(tut.tutorialNoteGear(t), false);
  const v = tut.tutorialView({ tutorial: t });
  assert.equal(v.title, 'Gather & Sell');
  assert.equal(v.checks.length, 2);
});

test('beat three: two forage/fruit picks plus first Teeth payout advances to First Specimen', () => {
  const t = { ...tut.defaultTutorial(), introSeen: true, step: 2, met: true, gear: true };
  assert.equal(tut.tutorialNoteEarned(t), true);
  assert.equal(t.step, 2, 'Teeth alone does not finish the gather beat');
  assert.equal(tut.tutorialNoteForage(t, 1), true);
  assert.equal(t.foraged, 1);
  assert.equal(t.step, 2);
  assert.equal(tut.tutorialNoteForage(t, 1), true);
  assert.equal(t.foraged, 2);
  assert.equal(t.step, 3);
  assert.equal(tut.tutorialNoteForage(t, 1), false, 'no more than two count');
  const v = tut.tutorialView({ tutorial: t });
  assert.equal(v.title, 'First Specimen');
  assert.match(v.goal, /tool wheel/i);
  assert.match(v.goal, /Armitage|Reliquary/);
});

test('beat four: tool wheel and a catch complete First-Tide and hide the HUD hint', () => {
  const t = { ...tut.defaultTutorial(), introSeen: true, step: 3, met: true, gear: true, foraged: 2, earned: true };
  assert.equal(tut.tutorialNoteCatch(t), true);
  assert.equal(t.step, 3, 'a catch alone does not finish the specimen beat');
  assert.equal(tut.tutorialNoteWheel(t), true);
  assert.equal(t.wheel, true);
  assert.equal(t.step, 4);
  assert.equal(tut.tutorialView({ tutorial: t }), null);
  assert.equal(tut.tutorialNoteWheel(t), false);
});

test('out-of-order notes settle through several ready beats', () => {
  const t = { ...tut.defaultTutorial(), introSeen: true };
  tut.tutorialNoteGear(t);
  assert.equal(t.step, 0, 'gear waits for the meet beat');
  tut.tutorialNoteMeetObediah(t);
  assert.equal(t.step, 2, 'gear was already done when the meet beat finished');
});

test('Obediah opening speech is short, beat-specific and null once the guide is hidden or done', () => {
  const t = { ...tut.defaultTutorial(), introSeen: true };
  const lines = [];
  for (let step = 0; step < 4; step++) {
    t.step = step;
    const line = tut.firstTideObediahGreeting({ tutorial: t });
    assert.ok(line && line.length > 40);
    assert.ok(line.length <= 180, `beat ${step} opener stays short: ${line.length}`);
    lines.push(line);
  }
  assert.equal(new Set(lines).size, 4);
  assert.match(lines[0], /Obediah Marsh/);
  assert.match(lines[3], /Armitage|Reliquary/);
  tut.dismissTutorial(t);
  assert.equal(tut.firstTideObediahGreeting({ tutorial: t }), null);
  assert.equal(tut.firstTideObediahGreeting({ tutorial: tut.legacyTutorial() }), null);
});

test('dismiss hides the guide and restart returns it to beat one with every flag cleared', () => {
  const t = { ...tut.defaultTutorial(), introSeen: true, step: 4, met: true, gear: true, foraged: 2, earned: true, wheel: true, caught: true };
  tut.dismissTutorial(t);
  assert.equal(t.skipped, true);
  assert.equal(tut.tutorialView({ tutorial: t }), null);
  assert.equal(tut.tutorialNoteCatch(t), false, 'dismissed notes are ignored');
  tut.restartTutorial(t);
  assert.equal(t.skipped, false);
  assert.equal(t.step, 0);
  assert.equal(t.met, false);
  assert.equal(t.gear, false);
  assert.equal(t.foraged, 0);
  assert.equal(t.earned, false);
  assert.equal(t.wheel, false);
  assert.equal(t.caught, false);
  assert.equal(t.introSeen, true);
  assert.equal(tut.tutorialView({ tutorial: t }).title, 'Meet Obediah Marsh');
});

test('v13 saves without a tutorial block load hidden and intact; old blocks migrate hidden; backups stay untouched', () => {
  const initial = gs.createInitialState();
  assert.equal(initial.tutorial.arc, 'first-tide');
  assert.equal(initial.tutorial.introSeen, false, 'a new game shows the arrival intro');
  assert.equal(initial.tutorial.step, 0);

  const legacy = { ...initial, version: 13, teeth: 4321, day: 12 };
  delete legacy.tutorial;
  let storage = installLocalStorage({ [gs.SAVE_KEY]: JSON.stringify(legacy), [gs.SAVE_BACKUP_KEY]: '{"raw":"backup"}' });
  const loaded = gs.loadState();
  assert.equal(loaded.version, 13);
  assert.equal(loaded.teeth, 4321);
  assert.equal(loaded.day, 12);
  assert.equal(loaded.tutorial.introSeen, true);
  assert.equal(loaded.tutorial.skipped, true);
  assert.equal(loaded.tutorial.step, 4);
  assert.equal(storage.getItem(gs.SAVE_BACKUP_KEY), '{"raw":"backup"}', 'backup slot is not touched on load');

  // A v13 save with a Pass 20 Shoreline Guide block also stays hidden, keeping the raw backup untouched.
  const oldGuideSave = {
    ...initial,
    version: 13,
    tutorial: { introSeen: true, skipped: false, step: 2, fetched: 3, satchel: true, crafted: true, toolUsed: true, caught: false, exchanged: false },
  };
  storage = installLocalStorage({ [gs.SAVE_KEY]: JSON.stringify(oldGuideSave), [gs.SAVE_BACKUP_KEY]: '{"raw":"keep"}' });
  const migrated = gs.loadState();
  assert.equal(migrated.tutorial.arc, 'first-tide');
  assert.equal(migrated.tutorial.skipped, true);
  assert.equal(migrated.tutorial.step, 4);
  assert.equal(storage.getItem(gs.SAVE_BACKUP_KEY), '{"raw":"keep"}');

  // New saves round-trip First-Tide progress.
  const fresh = gs.createInitialState();
  fresh.tutorial = { ...fresh.tutorial, introSeen: true, step: 2, met: true, gear: true, foraged: 1, earned: false };
  storage = installLocalStorage({ [gs.SAVE_KEY]: JSON.stringify(fresh) });
  const roundTrip = gs.loadState();
  assert.equal(roundTrip.tutorial.arc, 'first-tide');
  assert.equal(roundTrip.tutorial.introSeen, true);
  assert.equal(roundTrip.tutorial.skipped, false);
  assert.equal(roundTrip.tutorial.step, 2);
  assert.equal(roundTrip.tutorial.foraged, 1);
  assert.equal(roundTrip.tutorial.met, true);
  assert.equal(roundTrip.tutorial.gear, true);
  assert.equal(storage.getItem(gs.SAVE_BACKUP_KEY), null);
});

test('starting a new game resets the intro beats without copying over an existing raw backup', () => {
  installLocalStorage({ [gs.SAVE_BACKUP_KEY]: '{"raw":"previous"}' });
  const fresh = gs.createInitialState();
  assert.equal(fresh.tutorial.arc, 'first-tide');
  assert.equal(fresh.tutorial.introSeen, false);
  assert.equal(fresh.tutorial.step, 0);
  assert.equal(fresh.tutorial.met, false);
  assert.equal(fresh.tutorial.gear, false);
  assert.equal(fresh.tutorial.foraged, 0);
  assert.equal(fresh.tutorial.earned, false);
  assert.equal(fresh.tutorial.wheel, false);
  assert.equal(fresh.tutorial.caught, false);
  assert.equal(globalThis.localStorage.getItem(gs.SAVE_BACKUP_KEY), '{"raw":"previous"}');
});
