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

test('a new game starts with a hidden intro hook and step-zero Shoreline Guide', () => {
  const t = tut.defaultTutorial();
  assert.equal(t.introSeen, false);
  assert.equal(t.skipped, false);
  assert.equal(t.step, 0);
  assert.equal(tut.tutorialView({ tutorial: t }), null);
  t.introSeen = true;
  const v = tut.tutorialView({ tutorial: t });
  assert.equal(v.step, 0);
  assert.equal(v.total, 4);
  assert.match(v.kicker, /Shoreline Guide/);
  assert.match(v.title, /Shore Fetch/);
  assert.equal(v.actionLabel, 'Skip');
  assert.equal(v.checks.length, 2);
});

test('legacy v13 saves and malformed tutorial blocks default to the hidden, completed guide', () => {
  assert.deepEqual(tut.normalizeTutorial(undefined), tut.legacyTutorial());
  assert.deepEqual(tut.normalizeTutorial(null), tut.legacyTutorial());
  assert.deepEqual(tut.normalizeTutorial('nope'), tut.legacyTutorial());
  assert.equal(tut.tutorialView({ tutorial: tut.normalizeTutorial(undefined) }), null);

  const clamped = tut.normalizeTutorial({ introSeen: true, skipped: false, step: 99, fetched: -4, satchel: 'yes', crafted: true });
  assert.equal(clamped.step, 3);
  assert.equal(clamped.fetched, 0);
  assert.equal(clamped.satchel, false);
  assert.equal(clamped.crafted, true);
});

test('step 0 advances after three starter wash-ups and the Satchel is opened', () => {
  const t = { ...tut.defaultTutorial(), introSeen: true };
  assert.equal(tut.tutorialNoteCatch(t), true, 'an early catch is recorded');
  assert.equal(t.caught, true);
  assert.equal(tut.tutorialNotePickup(t, 'rusted_relic'), false, 'relics do not count as starter wash-ups');
  assert.equal(tut.tutorialNotePickup(t, 'driftwood'), true);
  assert.equal(tut.tutorialNotePickup(t, 'sea_glass'), true);
  assert.equal(tut.tutorialNotePickup(t, 'sea_glass'), true);
  assert.equal(t.fetched, 3);
  assert.equal(tut.tutorialNotePickup(t, 'whalebone'), false, 'no more than three wash-ups count');
  assert.equal(t.step, 0);
  assert.equal(tut.tutorialNoteSatchel(t), true);
  assert.equal(t.step, 1, 'satchel completes shore fetch');
  assert.equal(tut.tutorialNoteSatchel(t), false);
});

test('step 1 needs a zero-Devotion starter tool and one dig/chop action', () => {
  const t = { ...tut.defaultTutorial(), introSeen: true, step: 1, fetched: 3, satchel: true };
  assert.equal(tut.tutorialNoteCraft(t, 'salt_brass_net'), false);
  assert.equal(tut.tutorialNoteCraft(t, 'driftwood_shovel'), true);
  assert.equal(t.crafted, true);
  assert.equal(t.step, 1);
  assert.equal(tut.tutorialNoteToolUse(t, 'dig'), true);
  assert.equal(t.step, 2);
  assert.equal(tut.tutorialNoteToolUse(t, 'chop'), false);
});

test('step 2 needs a catch and an exchange, then shows the Next Horizons pointers', () => {
  const t = { ...tut.defaultTutorial(), introSeen: true, step: 2, fetched: 3, satchel: true, crafted: true, toolUsed: true };
  assert.equal(tut.tutorialNoteExchange(t), true);
  assert.equal(t.step, 2);
  assert.equal(tut.tutorialNoteCatch(t), true);
  assert.equal(t.step, 3);
  const v = tut.tutorialView({ tutorial: t });
  assert.equal(v.title, 'Next Horizons');
  assert.equal(v.actionLabel, 'Dismiss');
  const text = v.horizon.map((h) => `${h.title} ${h.text}`).join(' | ');
  assert.match(text, /Broken Bridge/);
  assert.match(text, /2 Pearls/);
  assert.match(text, /98,000 Teeth/);
  assert.match(text, /Village Ledger/);
});

test('dismiss hides the guide and restart returns it to step zero', () => {
  const t = { ...tut.defaultTutorial(), introSeen: true, step: 3, fetched: 3, satchel: true, crafted: true, toolUsed: true, caught: true, exchanged: true };
  tut.dismissTutorial(t);
  assert.equal(t.skipped, true);
  assert.equal(tut.tutorialView({ tutorial: t }), null);
  assert.equal(tut.tutorialNoteExchange(t), false, 'dismissed notes are ignored');
  tut.restartTutorial(t);
  assert.equal(t.skipped, false);
  assert.equal(t.step, 0);
  assert.equal(t.fetched, 0);
  assert.equal(t.introSeen, true);
  assert.equal(tut.tutorialView({ tutorial: t }).title, 'Shore Fetch');
});

test('v13 saves without a tutorial block load hidden and intact, and new saves keep tutorial progress', () => {
  const initial = gs.createInitialState();
  assert.equal(initial.tutorial.introSeen, false, 'a new game shows the arrival intro');
  const legacy = { ...initial, version: 13, teeth: 4321, day: 12 };
  delete legacy.tutorial;
  let storage = installLocalStorage({ [gs.SAVE_KEY]: JSON.stringify(legacy) });
  const loaded = gs.loadState();
  assert.equal(loaded.version, 13);
  assert.equal(loaded.teeth, 4321);
  assert.equal(loaded.day, 12);
  assert.equal(loaded.tutorial.introSeen, true);
  assert.equal(loaded.tutorial.skipped, true);
  assert.equal(storage.getItem(gs.SAVE_BACKUP_KEY), null, 'no backup or reset for a v13 save');

  const fresh = gs.createInitialState();
  fresh.tutorial = { ...fresh.tutorial, introSeen: true, step: 1, fetched: 3, satchel: true };
  storage = installLocalStorage({ [gs.SAVE_KEY]: JSON.stringify(fresh) });
  const roundTrip = gs.loadState();
  assert.equal(roundTrip.tutorial.introSeen, true);
  assert.equal(roundTrip.tutorial.skipped, false);
  assert.equal(roundTrip.tutorial.step, 1);
  assert.equal(roundTrip.tutorial.fetched, 3);
  assert.equal(roundTrip.tutorial.satchel, true);
});
