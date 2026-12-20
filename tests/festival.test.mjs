import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { createAppServer, installLocalStorage } from './helpers.mjs';

let app;
let fest;
let wx;
let dread;
let banter;
let gs;
let catalog;
let originalLocalStorage;

before(async () => {
  originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  app = await createAppServer([
    '/src/data/festival.ts',
    '/src/data/weather.ts',
    '/src/data/dreadLook.ts',
    '/src/data/banter.ts',
    '/src/state/gameState.ts',
    '/src/data/catalog.ts',
  ]);
  fest = app.modules['/src/data/festival.ts'];
  wx = app.modules['/src/data/weather.ts'];
  dread = app.modules['/src/data/dreadLook.ts'];
  banter = app.modules['/src/data/banter.ts'];
  gs = app.modules['/src/state/gameState.ts'];
  catalog = app.modules['/src/data/catalog.ts'];
});

afterEach(() => {
  wx.wxDebug.tideShiftMin = 0;
  wx.wxDebug.weather = null;
  fest.festivalDebug.force = null;
  gs.setSaveWriteErrorHandler(null);
});

after(async () => {
  await app?.server.close();
  if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
  else delete globalThis.localStorage;
});

// Plain winter dates: 15 Dec is neither the 1st nor the last day of its month.
const MS_PLAIN = new Date(2026, 11, 15, 20, 0).getTime();
const MS_FIRST = new Date(2026, 11, 1, 20, 0).getTime();
const MS_LAST = new Date(2026, 11, 31, 20, 0).getTime();

/** Find a non-anchor day + evening minute whose tide passes `pred`. */
function findEvening(pred) {
  for (let day = 1; day <= 28; day++) {
    if (fest.seasonDayOf(day) === fest.FESTIVAL_SEASON_DAY) continue;
    for (let m = fest.FESTIVAL_EVENING_START; m < fest.FESTIVAL_EVENING_END; m += 5) {
      if (pred(wx.tideHeightAt(day, m))) return { day, minute: m };
    }
  }
  return null;
}

test('festival runs in the evening high-tide window and never in the day or outside the evening window', () => {
  const high = findEvening((h) => h >= fest.FESTIVAL_TIDE_MIN + 0.05);
  const low = findEvening((h) => h < fest.FESTIVAL_TIDE_MIN - 0.12);
  assert.ok(high, 'there must be a non-anchor evening with a high tide within 28 days');
  assert.ok(low, 'there must be a non-anchor evening with a lower tide within 28 days');

  const info = fest.festivalAt(high.day, high.minute, MS_PLAIN);
  assert.equal(info.active, true);
  assert.equal(info.reason, 'tide');
  assert.equal(info.evening, true);
  assert.equal(info.tideHigh, true);
  assert.equal(info.key, `d${high.day}`);

  const dry = fest.festivalAt(low.day, low.minute, MS_PLAIN);
  assert.equal(dry.active, false);
  assert.equal(dry.reason, null);
  assert.equal(dry.key, '');

  // The daytime high tide is never a festival.
  for (let day = 1; day <= 28; day++) {
    if (fest.seasonDayOf(day) === fest.FESTIVAL_SEASON_DAY) continue;
    for (let m = 0; m < fest.FESTIVAL_EVENING_START; m += 10) {
      if (wx.tideHeightAt(day, m) >= fest.FESTIVAL_TIDE_MIN) {
        assert.equal(fest.festivalAt(day, m, MS_PLAIN).active, false, `daytime high tide at ${day} ${m} must not host the festival`);
      }
    }
  }

  // Window edges: 17:30 opens, 23:30 closes (even on a season anchor evening).
  assert.equal(fest.isFestivalEvening(1049), false);
  assert.equal(fest.isFestivalEvening(1050), true);
  assert.equal(fest.isFestivalEvening(1409), true);
  assert.equal(fest.isFestivalEvening(1410), false);
  assert.equal(fest.isFestivalEvening(1439), false);
  assert.equal(fest.isFestivalEvening(60), false);
});

test('seasonal and calendar anchors host the festival in the evening even when the tide is not high', () => {
  const low = findEvening((h) => h < fest.FESTIVAL_TIDE_MIN - 0.12);
  assert.ok(low);

  // Season anchor: every 7th day (last night of the 7-day season), any tide.
  assert.equal(fest.seasonDayOf(7), 7);
  assert.equal(fest.seasonDayOf(14), 7);
  assert.equal(fest.seasonDayOf(15), 1);
  for (const day of [7, 14, 21]) {
    // Even if the tide is low at this minute, the anchor evening still runs.
    const info = fest.festivalAt(day, 1110, MS_PLAIN);
    assert.equal(info.anchor, true);
    assert.equal(info.active, true);
    assert.equal(info.reason, 'season');
    assert.equal(info.key, `d${day}`);
  }
  // A non-anchor day at the same clock minute is not active when the tide is low.
  assert.equal(fest.festivalAt(8, 1110, MS_PLAIN).anchor, false);
  // ...and the daytime of an anchor day is not active either.
  assert.equal(fest.festivalAt(7, 720, MS_PLAIN).active, false);
  assert.equal(fest.festivalAt(7, 720, MS_PLAIN).anchor, true);

  // Calendar anchor: 1st and last day of the local month, evening, non-anchor season day.
  const first = fest.festivalAt(low.day, low.minute, MS_FIRST);
  assert.equal(fest.calendarAnchor(MS_FIRST), true);
  assert.equal(fest.calendarAnchor(MS_LAST), true);
  assert.equal(fest.calendarAnchor(MS_PLAIN), false);
  assert.equal(fest.seasonDayOf(low.day) === fest.FESTIVAL_SEASON_DAY, false);
  assert.equal(first.active, true);
  assert.equal(first.reason, 'calendar');
  const last = fest.festivalAt(low.day, low.minute, MS_LAST);
  assert.equal(last.active, true);
  assert.equal(last.reason, 'calendar');
  // Same day and minute at a plain calendar date is inactive (low tide, no anchor).
  assert.equal(fest.festivalAt(low.day, low.minute, MS_PLAIN).active, false);
  // Calendar anchor still needs the evening window.
  assert.equal(fest.festivalAt(low.day, 600, MS_FIRST).active, false);
});

test('nextFestival points at a real future window within a week', () => {
  for (const [day, minute] of [[1, 60], [3, 1200], [7, 1300], [9, 1050]]) {
    const nx = fest.nextFestival(day, minute, MS_PLAIN);
    assert.ok(nx.inMin > 0, `next festival from ${day} ${minute} must be in the future`);
    assert.ok(nx.inMin <= 8 * 1440, 'the seasonal anchor keeps the next festival within a week or so');
    assert.ok(['tide', 'season', 'calendar'].includes(nx.reason));
    assert.ok(nx.minute >= fest.FESTIVAL_EVENING_START && nx.minute < fest.FESTIVAL_EVENING_END, 'next festival sits in the evening window');
    const at = fest.festivalAt(nx.day, nx.minute, MS_PLAIN + (nx.day - day) * 86_400_000);
    assert.equal(at.active, true, `nextFestival at ${nx.day} ${nx.minute} must be active`);
    // A moment inside the running festival already points at a later one.
    if (at.active) {
      const later = fest.nextFestival(nx.day, nx.minute + 5, MS_PLAIN + (nx.day - day) * 86_400_000);
      assert.ok(later.inMin > 0);
    }
  }
  // A season anchor evening is always within 7 days.
  const fromDay1 = fest.nextFestival(1, 60, MS_PLAIN);
  assert.ok(fromDay1.inMin <= 6 * 1440 + 60, `expected a festival within 6 days, got ${fromDay1.inMin} minutes`);
});

test('debug toggle forces the festival on/off at runtime and never grants or saves anything', () => {
  // Forced on in the daytime on a non-anchor day.
  fest.festivalDebug.force = true;
  const forced = fest.festivalAt(2, 600, MS_PLAIN);
  assert.equal(forced.active, true);
  assert.equal(forced.reason, 'debug');
  assert.equal(forced.evening, false);
  // A forced festival can never pay out the keepsake.
  const save = { festival: fest.defaultFestival(), day: 2 };
  assert.equal(fest.claimFestivalKeepsake(save, forced), false);
  assert.deepEqual(save.festival.claimed, []);

  // Forced off on a season anchor evening.
  fest.festivalDebug.force = false;
  assert.equal(fest.festivalAt(7, 1110, MS_PLAIN).active, false);
  assert.equal(fest.festivalAt(7, 1110, MS_PLAIN).reason, null);

  // Back to automatic.
  fest.festivalDebug.force = null;
  assert.equal(fest.festivalAt(7, 1110, MS_PLAIN).active, true);
  assert.equal(fest.festivalAt(7, 1110, MS_PLAIN).reason, 'season');
});

test('keepsake claim: once per festival night, bounded, and blocked while the debug override is set', () => {
  const save = { festival: fest.defaultFestival(), day: 7 };
  const anchor = fest.festivalAt(7, 1110, MS_PLAIN);
  assert.equal(anchor.active, true);
  assert.equal(fest.claimFestivalKeepsake(save, anchor), true);
  assert.deepEqual(save.festival.claimed, ['d7']);
  assert.equal(fest.claimFestivalKeepsake(save, anchor), false, 'second claim on the same night is refused');

  // Inactive festival never claims.
  const inactive = fest.festivalAt(8, 660, MS_PLAIN);
  assert.equal(inactive.active, false);
  assert.equal(fest.claimFestivalKeepsake(save, inactive), false);

  // Explicit debug flag blocks the claim even for an otherwise real festival.
  const before = save.festival.claimed.length;
  assert.equal(fest.claimFestivalKeepsake(save, anchor, { debug: true }), false);
  assert.equal(save.festival.claimed.length, before);

  // Runtime debug override blocks the claim too.
  fest.festivalDebug.force = true;
  assert.equal(fest.claimFestivalKeepsake(save, fest.festivalAt(9, 1110, MS_PLAIN)), false);
  fest.festivalDebug.force = null;

  // Old festival nights drop off beyond the cap.
  const big = { festival: fest.defaultFestival(), day: 400 };
  for (let d = 1; d <= fest.FESTIVAL_CLAIM_MAX + 5; d++) {
    if (!fest.claimFestivalKeepsake(big, { active: true, reason: 'tide', evening: true, anchor: false, tideHigh: true, seasonDay: 1, key: `d${d}` })) {
      // days that are season anchors still claim through the same path; nothing should refuse here
      assert.fail(`claim ${d} was refused`);
    }
  }
  assert.equal(big.festival.claimed.length, fest.FESTIVAL_CLAIM_MAX);
  assert.equal(big.festival.claimed[0], 'd6', 'oldest keys drop off first');
  assert.equal(big.festival.claimed.at(-1), `d${fest.FESTIVAL_CLAIM_MAX + 5}`);
});

test('normalizeFestival repairs old or malformed blocks and keeps only valid festival-night keys', () => {
  assert.deepEqual(fest.normalizeFestival(undefined), { claimed: [] });
  assert.deepEqual(fest.normalizeFestival(null), { claimed: [] });
  assert.deepEqual(fest.normalizeFestival('nonsense'), { claimed: [] });
  assert.deepEqual(fest.normalizeFestival([]), { claimed: [] });
  assert.deepEqual(fest.normalizeFestival({ claimed: 'd1' }), { claimed: [] });
  assert.deepEqual(fest.normalizeFestival({ claimed: ['d3', 7, 'bad', 'd3', 'd4', 'd-1', null] }), { claimed: ['d3', 'd4'] });
  const many = Array.from({ length: 60 }, (_, i) => `d${i + 1}`);
  const out = fest.normalizeFestival({ claimed: many });
  assert.equal(out.claimed.length, fest.FESTIVAL_CLAIM_MAX);
  assert.equal(out.claimed[0], 'd21');
  assert.equal(out.claimed.at(-1), 'd60');
});

test('lantern colours pair warm amber and crimson with Pass A Dread hues and never wash out', () => {
  for (const kind of ['amber', 'crimson']) {
    const t0 = fest.festivalLanternTint(kind, 0), t5 = fest.festivalLanternTint(kind, 0.5), t1 = fest.festivalLanternTint(kind, 1);
    for (const d of [0, 0.5, 1]) {
      const c = fest.festivalLanternTint(kind, d);
      assert.ok(c.every((v) => v >= 0 && v <= 1), `tint in range at Dread ${d * 100}`);
      assert.ok(dread.saturationOf(c) >= 0.5, `${kind} lantern stays saturated at Dread ${d * 100} (${dread.saturationOf(c).toFixed(2)})`);
      assert.ok(c[0] > c[1] && c[1] > c[2], `${kind} lantern stays a warm lantern hue at Dread ${d * 100}`);
    }
    // Higher Dread pulls the lantern hue toward Pass A's lantern-lit crimson (less green in the paper).
    assert.ok(t1[1] < t0[1] - 0.02, `${kind} lantern loses green toward high Dread (${t0[1].toFixed(2)} -> ${t1[1].toFixed(2)})`);
    assert.ok(!(t5[0] === t0[0] && t5[1] === t0[1] && t5[2] === t0[2]), `${kind} lantern follows the Dread hue ramp`);
  }
  // Dread 0 is the friendly warm base; Dread 100 has moved toward crimson.
  const a0 = fest.festivalLanternTint('amber', 0), a1 = fest.festivalLanternTint('amber', 1);
  assert.ok(a1[1] < a0[1] - 0.1, 'amber turns copper/crimson at high Dread');
  const cr = fest.festivalLanternTint('crimson', 0);
  assert.ok(cr[0] > cr[1] * 1.8, 'crimson is firmly red-dominant');
});

test('festival item and recipe exist, are wired into ITEMS/RECIPES, and the recipe is gated to the event', () => {
  const item = catalog.ITEMS[fest.FESTIVAL_KEEPSAKE];
  assert.ok(item, 'commemorative festival item is registered');
  assert.equal(item.placeable, true);
  assert.ok(item.prop?.light, 'keepsake carries a warm light pool');
  assert.ok(item.devotionBonus > 0);
  const recipe = catalog.RECIPES.find((r) => r.resultId === fest.FESTIVAL_KEEPSAKE);
  assert.ok(recipe, 'festival recipe is in the Recipe Book');
  assert.equal(recipe.event, fest.FESTIVAL_RECIPE_EVENT);
  assert.ok(recipe.ingredients.length >= 2);
  for (const ing of recipe.ingredients) assert.ok(catalog.ITEMS[ing.itemId], `ingredient ${ing.itemId} exists`);
  // Event lock helper: locked outside the festival, open during it, other recipes unaffected.
  assert.match(fest.festivalRecipeLock(recipe.event, false), /Drowned Lantern Festival/);
  assert.equal(fest.festivalRecipeLock(recipe.event, true), '');
  assert.equal(fest.festivalRecipeLock(undefined, false), '');
  assert.equal(fest.festivalRecipeLock('some-other-event', false), '');
});

test('festival barks, greetings and toasts exist for the whole cast', () => {
  const archetypes = ['laidback', 'refined', 'theatrical', 'earnest', 'gruff', 'stoic', 'protective'];
  for (const a of archetypes) {
    const line = fest.festivalBark(a, 0);
    assert.ok(typeof line === 'string' && line.length > 10, `festival bark for ${a}`);
    assert.equal(fest.festivalGreeting('some_visitor', a), fest.festivalGreeting('some_visitor', a));
    assert.ok(fest.festivalGreeting('some_visitor', a).length > 5);
    // barkFor switches to festival lines while the festival runs.
    const normal = banter.barkFor({ archetype: a, weather: 'clear', tide: 'low', phase: 'dusk', dread: 20, n: 0 });
    const party = banter.barkFor({ archetype: a, weather: 'clear', tide: 'low', phase: 'dusk', dread: 20, n: 0, festival: true });
    assert.equal(party, fest.festivalBark(a, 0));
    assert.notEqual(party, normal);
  }
  for (const id of ['malakor', 'mordecai', 'barnaby', 'vespera', 'gideon', 'lamplighter', 'quillon', 'marrow', 'pip_pym', 'maren_selene', 'salt_draper', 'vex', 'orin', 'wisp']) {
    assert.ok(fest.festivalGreeting(id, 'stoic').length > 10, `festival greeting for ${id}`);
  }
  const info = { active: true, reason: 'season', evening: true, anchor: true, tideHigh: false, seasonDay: 7, key: 'd7' };
  assert.match(fest.festivalEntryToast(info, false), /Drowned Lantern Festival/);
  assert.match(fest.festivalEntryToast(info, true), /Keepsake/);
  assert.match(fest.festivalExitToast(), /Drowned Lantern Festival/);
  assert.match(fest.festivalNextLabel({ day: 9, minute: 1110, inMin: 1500, reason: 'tide' }), /Day 9 at 18:30/);
});

test('save compatibility: festival block defaults, item normalization, and no debug state in normal saves', () => {
  // Fresh game: v13, empty festival block.
  const initial = gs.createInitialState();
  assert.equal(initial.version, 13);
  assert.deepEqual(initial.festival, { claimed: [] });

  // An existing v13 save with no festival block loads unchanged: no reset, no backup, defaults filled in.
  const legacyRaw = JSON.stringify({ ...initial, version: 13, teeth: 4321, day: 12, festival: undefined });
  let storage = installLocalStorage({ [gs.SAVE_KEY]: legacyRaw });
  const loaded = gs.loadState();
  assert.equal(loaded.version, 13);
  assert.equal(loaded.teeth, 4321);
  assert.equal(loaded.day, 12);
  assert.deepEqual(loaded.festival, { claimed: [] });
  assert.equal(gs.saveWasReset, false);
  assert.equal(gs.saveResetNotice, null);
  assert.equal(storage.getItem(gs.SAVE_BACKUP_KEY), null);

  // Garbage festival data and the keepsake in inventory/storage normalize cleanly.
  const messyRaw = JSON.stringify({
    ...initial,
    version: 13,
    festival: { claimed: ['d3', 7, 'nope', 'd3', 'd4'] },
    inventory: { ...initial.inventory, festival_lantern: 2, bogus_item: 1 },
    storage: { festival_lantern: 1.9, junk: 2, sunken_lantern: -2 },
  });
  storage = installLocalStorage({ [gs.SAVE_KEY]: messyRaw });
  const messy = gs.loadState();
  assert.deepEqual(messy.festival, { claimed: ['d3', 'd4'] });
  assert.equal(messy.inventory.festival_lantern, 2);
  assert.deepEqual(messy.storage, { festival_lantern: 1 });
  // A real (non-debug) festival night claims the keepsake and round-trips through saveState at v13.
  gs.addItem(messy, fest.FESTIVAL_KEEPSAKE, 1);
  const info = fest.festivalAt(7, 1110, MS_PLAIN);
  assert.equal(fest.claimFestivalKeepsake(messy, info), true);
  assert.equal(gs.saveState(messy), true);
  const written = JSON.parse(storage.getItem(gs.SAVE_KEY));
  assert.equal(written.version, 13);
  assert.deepEqual(written.festival, { claimed: ['d3', 'd4', 'd7'] });
  assert.equal(written.inventory.festival_lantern, 3);
  const reloaded = gs.loadState();
  assert.deepEqual(reloaded.festival, { claimed: ['d3', 'd4', 'd7'] });
  assert.equal(reloaded.inventory.festival_lantern, 3);

  // A debug-forced festival never writes its state: the save stays free of debug fields and claimed keys.
  const clean = gs.createInitialState();
  fest.festivalDebug.force = true;
  const forced = fest.festivalAt(clean.day, 600, MS_PLAIN);
  assert.equal(forced.reason, 'debug');
  assert.equal(fest.claimFestivalKeepsake(clean, forced), false);
  storage = installLocalStorage();
  gs.saveState(clean);
  const savedRaw = storage.getItem(gs.SAVE_KEY);
  const saved = JSON.parse(savedRaw);
  assert.equal(saved.version, 13);
  assert.deepEqual(saved.festival, { claimed: [] });
  assert.equal(/festivalDebug|"force"|"debug"/.test(savedRaw), false, 'debug hook state is never serialized');
  assert.equal(savedRaw.includes('"toast"'), false);
});
