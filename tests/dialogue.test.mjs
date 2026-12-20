import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createAppServer } from './helpers.mjs';

let app;
let dlg;

before(async () => {
  app = await createAppServer(['/src/data/dialogue.ts']);
  dlg = app.modules['/src/data/dialogue.ts'];
});

after(async () => {
  await app?.server.close();
});

test('short speech stays on a single page and empty text still yields one page', () => {
  assert.deepEqual(dlg.paginateSpeech('Good day, Groundskeeper.'), ['Good day, Groundskeeper.']);
  assert.deepEqual(dlg.paginateSpeech('   '), ['']);
  assert.deepEqual(dlg.paginateSpeech('One. Two.', 138), ['One. Two.']);
});

test('a long opening speech splits on sentence ends into bounded pages', () => {
  const text = 'Ah, Groundskeeper! Obediah Marsh, broker of leases. Welcome to Drowned Hollow. Your lease is brief. Mostly blank. Settle in, gather a little, and show me a catch. The tide keeps its own ledger, and it is watching yours.';
  const pages = dlg.paginateSpeech(text, 90);
  assert.ok(pages.length >= 2);
  for (const p of pages) {
    assert.ok(p.length > 0 && p.length <= 90, `page fits cap (${p.length}): ${p}`);
  }
  assert.equal(pages.join(' ').replace(/\s+/g, ' '), text);
  assert.match(pages[pages.length - 1], /[.!?]$/);
});

test('a single overly long sentence wraps at words and never overflows the cap', () => {
  const text = 'supercalifragilisticexpialidocious '.repeat(6).trim();
  const pages = dlg.paginateSpeech(text, 60);
  assert.ok(pages.length >= 3);
  for (const p of pages) assert.ok(p.length <= 60, `page over cap: ${p.length}`);
  assert.equal(pages.join('').replace(/\s+/g, ''), text.replace(/\s+/g, ''));
  assert.ok(pages.every((p) => p.trim().length > 0));
});

test('the First-Tide Obediah opener fits a small fixed speech region in two or fewer pages', async () => {
  const tut = (await app.server.ssrLoadModule('/src/data/tutorial.ts'));
  const t = { ...tut.defaultTutorial(), introSeen: true };
  for (let step = 0; step < 4; step++) {
    t.step = step;
    const pages = dlg.paginateSpeech(tut.firstTideObediahGreeting({ tutorial: t }));
    assert.ok(pages.length <= 2, `beat ${step} takes ${pages.length} pages`);
    for (const p of pages) assert.ok(p.length <= dlg.SPEECH_PAGE_MAX);
  }
});
