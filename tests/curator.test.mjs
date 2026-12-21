import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createAppServer, MemoryStorage } from './helpers.mjs';

let app, roster, catalog, original;
before(async () => {
  original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true, writable: true });
  app = await createAppServer(['/src/data/roster.ts', '/src/data/catalog.ts']);
  roster = app.modules['/src/data/roster.ts'];
  catalog = app.modules['/src/data/catalog.ts'];
});
after(async () => {
  await app.server.close();
  if (original) Object.defineProperty(globalThis, 'localStorage', original); else delete globalThis.localStorage;
});

const donatable = () => Object.values(catalog.ITEMS).filter((i) => i.museumWing);

// Pass 23: the curator reads each plaque, so notes must vary with the item instead of one stock line.
test('curator notes vary across the roster and are stable per item', () => {
  const items = donatable();
  assert.ok(items.length > 100);
  const notes = items.map((i) => roster.curatorNote(i.id));
  for (const [i, it] of items.entries()) assert.equal(roster.curatorNote(it.id), notes[i], 'same item, same note');
  const distinct = new Set(notes);
  assert.ok(distinct.size > items.length * 0.5, `only ${distinct.size} distinct notes for ${items.length} items`);
  const counts = {};
  for (const n of notes) counts[n] = (counts[n] ?? 0) + 1;
  assert.ok(Math.max(...Object.values(counts)) <= items.length * 0.05, 'no single note may dominate');
});

test('curator notes follow the kind of item', () => {
  const byWing = (wing) => donatable().filter((i) => i.museumWing === wing && i.rarity !== 'eldritch').map((i) => roster.curatorNote(i.id));
  assert.ok(new Set(byWing('ichthyology')).size > 20);
  assert.ok(new Set(byWing('entomology')).size > 10);
  const horror = donatable().find((i) => i.rarity === 'eldritch');
  assert.match(roster.curatorNote(horror.id), /wavering|Armitage/);
  assert.ok(!/Splendid specimen/.test(donatable().map((i) => roster.curatorNote(i.id)).join('\n')));
});
