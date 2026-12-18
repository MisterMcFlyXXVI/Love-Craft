import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createAppServer } from './helpers.mjs';

let app;
let catalog;
let fauna;
let fish;

before(async () => {
  app = await createAppServer([
    '/src/data/catalog.ts',
    '/src/data/fishCatalog.ts',
    '/src/data/contentFauna.ts',
  ]);
  catalog = app.modules['/src/data/catalog.ts'];
  fish = app.modules['/src/data/fishCatalog.ts'];
  fauna = app.modules['/src/data/contentFauna.ts'];
});

after(async () => {
  await app?.server.close();
});

test('catalog items have matching ids, names, required fields and non-negative Teeth values', () => {
  const items = Object.entries(catalog.ITEMS);
  assert.ok(items.length >= 900, `expected a full catalogue, got ${items.length} items`);

  for (const [key, item] of items) {
    assert.equal(item.id, key, `item id mismatch for ${key}`);
    assert.ok(typeof item.name === 'string' && item.name.trim().length > 0, `${key} needs a name`);
    assert.ok(typeof item.category === 'string' && item.category.length > 0, `${key} needs a category`);
    assert.ok(typeof item.rarity === 'string' && item.rarity.length > 0, `${key} needs a rarity`);
    assert.ok(typeof item.description === 'string', `${key} needs a description`);
    assert.ok(Number.isFinite(item.valueTeeth) && item.valueTeeth >= 0, `${key} needs a valid Teeth value`);
    if (item.valuePearls !== undefined) {
      assert.ok(Number.isFinite(item.valuePearls) && item.valuePearls >= 0, `${key} needs a valid Pearl value`);
    }
    if (item.trophyOf) assert.ok(catalog.ITEMS[item.trophyOf], `${key} references missing species ${item.trophyOf}`);
  }
});

test('recipes have unique ids and reference real result and ingredient items with positive integer amounts', () => {
  assert.ok(catalog.RECIPES.length >= 300, `expected a large recipe book, got ${catalog.RECIPES.length}`);
  const ids = new Set();
  const categories = new Set(['tools', 'outdoor', 'sanctum', 'trophies']);

  for (const recipe of catalog.RECIPES) {
    assert.ok(!ids.has(recipe.id), `duplicate recipe id: ${recipe.id}`);
    ids.add(recipe.id);
    assert.ok(categories.has(recipe.category), `${recipe.id} has unknown category ${recipe.category}`);
    assert.ok(catalog.ITEMS[recipe.resultId], `${recipe.id} makes missing item ${recipe.resultId}`);
    assert.ok(Array.isArray(recipe.ingredients) && recipe.ingredients.length > 0, `${recipe.id} needs ingredients`);
    for (const ingredient of recipe.ingredients) {
      assert.ok(catalog.ITEMS[ingredient.itemId], `${recipe.id} uses missing item ${ingredient.itemId}`);
      assert.ok(Number.isInteger(ingredient.qty) && ingredient.qty > 0, `${recipe.id} has a bad quantity for ${ingredient.itemId}`);
    }
  }
});

test('NPCS have unique ids, valid gift wants and valid reward values', () => {
  assert.ok(catalog.NPCS.length >= 5);
  const ids = new Set();
  for (const npc of catalog.NPCS) {
    assert.ok(!ids.has(npc.id), `duplicate NPC id: ${npc.id}`);
    ids.add(npc.id);
    assert.ok(catalog.ITEMS[npc.wantItemId], `${npc.id} wants missing item ${npc.wantItemId}`);
    assert.ok(Number.isFinite(npc.rewardTeeth) && npc.rewardTeeth >= 0, `${npc.id} has a bad Teeth reward`);
    assert.ok(Number.isFinite(npc.rewardPearls) && npc.rewardPearls >= 0, `${npc.id} has a bad Pearl reward`);
  }
});

test('fish, bug and sea-creature definitions all resolve to catalogue items', () => {
  assert.ok(fish.FISH_DEFS.length > 0);
  assert.ok(fish.BUG_DEFS.length > 0);
  assert.ok(fauna.SEA_ALL_IDS.length > 0);

  for (const def of fish.FISH_DEFS) assert.ok(catalog.ITEMS[def.id], `fish ${def.id} is missing from ITEMS`);
  for (const def of fish.BUG_DEFS) assert.ok(catalog.ITEMS[def.id], `bug ${def.id} is missing from ITEMS`);
  for (const id of fauna.SEA_ALL_IDS) assert.ok(catalog.ITEMS[id], `sea creature ${id} is missing from ITEMS`);
});
