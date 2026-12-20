import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createAppServer } from './helpers.mjs';

let app;
let exhibits;
let museum;
let catalog;

before(async () => {
  app = await createAppServer(['/src/ui/exhibits.ts', '/src/data/museum.ts', '/src/data/catalog.ts']);
  exhibits = app.modules['/src/ui/exhibits.ts'];
  museum = app.modules['/src/data/museum.ts'];
  catalog = app.modules['/src/data/catalog.ts'];
});

after(async () => {
  await app?.server.close();
});

test('exhibit rosters, unique entries and caps match the documented 193/70 living-wing split', () => {
  const expected = { coastal: 42, pelagic: 28, abyss: 40, atrium: 55, gallery: 28 };
  let totalRoster = 0;

  for (const [id, count] of Object.entries(expected)) {
    const roster = exhibits.exhibitRoster(id);
    assert.equal(roster.length, count, `${id} roster size`);
    assert.equal(new Set(roster).size, count, `${id} roster must be unique`);
    for (const itemId of roster) {
      assert.ok(catalog.ITEMS[itemId], `${id} roster item ${itemId} must exist`);
      assert.equal(museum.exhibitOf(itemId), id, `${itemId} belongs in ${id}`);
    }
    totalRoster += roster.length;
  }

  assert.equal(totalRoster, 193);
  assert.deepEqual(museum.EXHIBITS.map((exhibit) => [exhibit.id, exhibit.cap]), [
    ['coastal', 16],
    ['pelagic', 12],
    ['abyss', 14],
    ['atrium', 24],
    ['gallery', 4],
  ]);
  assert.equal(museum.EXHIBIT_DISPLAY_CAP, 70);
  assert.deepEqual(museum.WING_CAP, { tanks: 42, atrium: 24, gallery: 4 });
});

test('ordinary fish, sea creatures, horrors and relics are routed to separate displays', () => {
  const coastal = exhibits.exhibitRoster('coastal');
  const pelagic = exhibits.exhibitRoster('pelagic');
  const abyss = exhibits.exhibitRoster('abyss');
  const gallery = exhibits.exhibitRoster('gallery');

  assert.ok(coastal.includes('codling'), 'an ordinary fish is in the coastal tank');
  assert.ok(!coastal.includes('the_sleeper_below'), 'a horror is never in the coastal tank');
  assert.ok(abyss.includes('the_sleeper_below'), 'the Sleeper Below is in the abyssal tank');
  assert.ok(abyss.includes('abyssal_octopus'), 'a deep/eldritch sea creature is in the abyssal tank');
  assert.ok(pelagic.includes('moon_jelly'), 'a shore sea creature is in the pelagic tank');
  assert.ok(pelagic.includes('clearnose_ray'), 'a ray is in the pelagic tank');
  assert.ok(!pelagic.some((id) => coastal.includes(id) || abyss.includes(id)), 'tank rosters never overlap');
  assert.ok(gallery.every((id) => catalog.ITEMS[id].museumWing === 'lithic'), 'the relic gallery holds only relics');
});

test('the Butterfly & Critter Atrium flutters moths/butterflies and jars beetles and shore bugs', () => {
  const atrium = exhibits.exhibitRoster('atrium');
  const fliers = atrium.filter((id) => museum.isFlutteringCritter(id));
  const jars = atrium.filter((id) => !museum.isFlutteringCritter(id));

  assert.ok(fliers.length >= 10, 'enough fluttering species to scale a living atrium');
  assert.ok(jars.length >= 20, 'enough crawling species for readable jar displays');
  for (const id of ['bark_moth', 'luna_moth', 'grave_moth', 'bog_dragonfly']) assert.ok(museum.isFlutteringCritter(id), `${id} should flutter`);
  for (const id of ['shore_crab', 'salt_scarab', 'pine_beetle', 'shell_snail', 'rock_slater']) assert.ok(!museum.isFlutteringCritter(id), `${id} should sit in a jar`);
  assert.ok(jars.includes('shore_crab') && jars.includes('pine_beetle'), 'shore bugs and beetles sit in jars');
});

test('exhibit population shows the first cap donations and keeps overflow In storage', () => {
  const all = museum.EXHIBIT_IDS.flatMap((id) => exhibits.exhibitRoster(id));
  const pop = museum.exhibitPopulation(all);

  for (const id of museum.EXHIBIT_IDS) {
    const ex = museum.EXHIBIT_BY_ID[id];
    const donated = pop.donated[id];
    assert.equal(donated.length, exhibits.exhibitRoster(id).length, `${id} donated count`);
    assert.deepEqual(pop.shown[id], donated.slice(0, ex.cap), `${id} displayed = first cap donations`);
    assert.deepEqual(pop.stored[id], donated.slice(ex.cap), `${id} overflow kept in storage`);
    assert.equal(pop.shown[id].length + pop.stored[id].length, donated.length, `${id} nothing is lost`);
    donated.forEach((itemId, i) => {
      const status = museum.exhibitDisplayStatus(ex, i);
      assert.equal(status, i < ex.cap ? 'On display' : 'In storage', `${id} ${itemId} plaque status`);
    });
    for (const itemId of pop.stored[id]) {
      const index = donated.indexOf(itemId);
      assert.equal(museum.exhibitDisplayStatus(ex, index), 'In storage', `${itemId} overflow is never On display`);
      assert.ok(index >= ex.cap);
    }
  }

  // coastal overflow: 20 ordinary fish donated -> 16 on display, 4 in storage, in donation order
  const twenty = exhibits.exhibitRoster('coastal').slice(0, 20);
  const coastal = museum.exhibitPopulation(twenty);
  assert.deepEqual(coastal.shown.coastal, twenty.slice(0, 16));
  assert.deepEqual(coastal.stored.coastal, twenty.slice(16));
  // malformed entries and duplicates are ignored, donations of other wings do not leak in
  const mixed = museum.exhibitPopulation(['not_an_item', twenty[0], twenty[0], 'driftwood', ...twenty.slice(1)]);
  assert.equal(mixed.donated.coastal.length, 20);
  assert.equal(mixed.donated.gallery.length, 0);
  assert.equal(mixed.donated.atrium.length, 0);
});

test('exhibit summary surfaces wing counts and honest storage totals', () => {
  const all = museum.EXHIBIT_IDS.flatMap((id) => exhibits.exhibitRoster(id));
  const sum = exhibits.exhibitSummary({ donations: all });

  assert.equal(sum.preserved, 193);
  assert.equal(sum.total, 193);
  assert.equal(sum.onDisplay, 70);
  assert.equal(sum.displayCap, 70);
  assert.equal(sum.inStorage, 123);
  assert.deepEqual(sum.wings, {
    tanks: { onDisplay: 42, cap: 42, inStorage: 68 },
    atrium: { onDisplay: 24, cap: 24, inStorage: 31 },
    gallery: { onDisplay: 4, cap: 4, inStorage: 24 },
  });

  // partial donations never report more on display than donated
  const partial = exhibits.exhibitSummary({ donations: exhibits.exhibitRoster('atrium').slice(0, 30) });
  assert.equal(partial.wings.atrium.onDisplay, 24);
  assert.equal(partial.wings.atrium.inStorage, 6);
  assert.equal(partial.wings.tanks.onDisplay, 0);
});

test('exhibit progress counts full rosters even when display space is capped', () => {
  const galleryRoster = exhibits.exhibitRoster('gallery');
  assert.deepEqual(exhibits.exhibitProgress({ donations: galleryRoster }, 'gallery'), { donated: 28, total: 28 });

  const partial = exhibits.exhibitProgress({ donations: galleryRoster.slice(0, 4) }, 'gallery');
  assert.deepEqual(partial, { donated: 4, total: 28 });
});
