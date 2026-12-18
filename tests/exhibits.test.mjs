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

test('exhibit rosters, unique entries and caps match the documented 193/40 split', () => {
  const expected = { coastal: 70, abyss: 40, gallery: 83 };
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
    ['abyss', 14],
    ['gallery', 10],
  ]);
  assert.equal(museum.EXHIBIT_DISPLAY_CAP, 40);
});

test('donations beyond an exhibit cap are labelled In storage, including North Gallery overflow', () => {
  for (const exhibit of museum.EXHIBITS) {
    assert.equal(exhibits.exhibitDisplayStatus(exhibit, 0), 'On display');
    assert.equal(exhibits.exhibitDisplayStatus(exhibit, exhibit.cap - 1), 'On display');
    assert.equal(exhibits.exhibitDisplayStatus(exhibit, exhibit.cap), 'In storage');
    assert.equal(exhibits.exhibitDisplayStatus(exhibit, exhibit.cap + 73), 'In storage');
  }
});

test('exhibit progress counts full rosters even when display space is capped', () => {
  const galleryRoster = exhibits.exhibitRoster('gallery');
  assert.deepEqual(exhibits.exhibitProgress({ donations: galleryRoster }, 'gallery'), { donated: 83, total: 83 });

  const partial = exhibits.exhibitProgress({ donations: galleryRoster.slice(0, 10) }, 'gallery');
  assert.deepEqual(partial, { donated: 10, total: 83 });
});
