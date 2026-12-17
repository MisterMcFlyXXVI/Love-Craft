import type { ItemDef, RecipeDef } from '../types';

/**
 * Pass 5: what the Abyssal Grotto gives you. Harvest-node yields, fish-drop materials, and the crafted
 * props / tonic that use them. Merged into ITEMS / RECIPES by data/catalog.ts.
 */
export const ABYSS_ITEMS: Record<string, ItemDef> = {
  pressure_crystal: {
    id: 'pressure_crystal', name: 'Pressure Crystal', category: 'material', rarity: 'uncommon',
    description: 'Seawater squeezed into stone by a weight you cannot feel. It hums when you carry it up the stairs.', valueTeeth: 22, valuePearls: 1, color: '#7ad8e8',
  },
  glow_kelp: {
    id: 'glow_kelp', name: 'Glow-Kelp', category: 'material', rarity: 'common',
    description: 'Ribbons that shine a cold, patient cyan. Brew, braid, or just stare at them.', valueTeeth: 9, valuePearls: 0, color: '#4fe0b8',
  },
  abyssal_pearl: {
    id: 'abyssal_pearl', name: 'Abyssal Pearl', category: 'relic', rarity: 'eldritch', museumWing: 'lithic',
    description: 'A black pearl with a dim, drifting light inside it. Whatever the clam was keeping, it has now been kept by you.', valueTeeth: 70, valuePearls: 4, color: '#2e3b54',
  },
  drowned_idol_shard: {
    id: 'drowned_idol_shard', name: 'Drowned Idol Shard', category: 'relic', rarity: 'eldritch', museumWing: 'lithic',
    description: 'A piece of the temple’s god, worn smooth. The carved eye has a pupil; yesterday it did not.', valueTeeth: 54, valuePearls: 3, color: '#5f7a78',
  },
  trench_ink: {
    id: 'trench_ink', name: 'Trench Ink', category: 'material', rarity: 'eldritch',
    description: 'Wet, black, faintly warm. It writes by itself if you leave the lid off.', valueTeeth: 32, valuePearls: 2, color: '#241f33',
  },
  abyss_lamp: {
    id: 'abyss_lamp', name: 'Pressure-Crystal Lamp', category: 'crafted', rarity: 'eldritch', placeable: true, devotionBonus: 12,
    description: 'Crystals bound in a brass cage, glowing the cold green of deep water. Lights a wide, cool pool and mutters in a pressure you cannot hear.',
    prop: { light: { i: 1.1, radius: 3.0, color: '#6ae8d0', flicker: 0.1 }, whisper: { range: 2.2, dread: 0.5, lines: ['...the ceiling is the sea...', '...you are very far down...', '...breathe in, it will hold...'] } },
    valueTeeth: 62, valuePearls: 3, color: '#7ad8e8',
  },
  kelp_censer: {
    id: 'kelp_censer', name: 'Glow-Kelp Censer', category: 'crafted', rarity: 'uncommon', placeable: true, devotionBonus: 7,
    description: 'A hanging brass bowl of braided glow-kelp. It smokes in the dark and softly paints the floor sea-green.',
    prop: { light: { i: 0.7, radius: 2.4, color: '#4fe0b8', flicker: 0.16 } }, valueTeeth: 34, valuePearls: 1, color: '#4fe0b8',
  },
  abyssal_elixir: {
    id: 'abyssal_elixir', name: 'Abyssal Elixir', category: 'crafted', rarity: 'eldritch',
    description: 'Glow-kelp and a drop of ink in pearl-water. Sip from the Bag: -30 Dread, +14 Sanity, +4 Devotion. You will taste the stairs.',
    use: { dread: -30, sanity: 14, devotion: 4 }, valueTeeth: 48, valuePearls: 2, color: '#6ae8d0',
  },
};

const R = (category: RecipeDef['category'], id: string, resultId: string, name: string, ingredients: Array<[string, number]>, description: string, devotionReq = 0, manorReq: 0 | 1 | 2 = 0): RecipeDef => ({
  id, category, resultId, name, ingredients: ingredients.map(([itemId, qty]) => ({ itemId, qty })), devotionReq, manorReq, description,
});

export const ABYSS_RECIPES: RecipeDef[] = [
  R('outdoor', 'craft_abyss_lamp', 'abyss_lamp', 'Pressure-Crystal Lamp', [['pressure_crystal', 2], ['brass_scrap', 1], ['ocular_lens', 1]], 'A cold, wide lamp. Whispers if you linger. Raises Devotion.', 10, 1),
  R('sanctum', 'craft_kelp_censer', 'kelp_censer', 'Glow-Kelp Censer', [['glow_kelp', 3], ['shell_chitin', 1], ['driftwood', 1]], 'A sea-green hanging brazier for a Sanctum corner.', 4),
  R('tools', 'craft_abyssal_elixir', 'abyssal_elixir', 'Abyssal Elixir', [['glow_kelp', 2], ['trench_ink', 1], ['abyssal_pearl', 1]], 'The strongest tonic yet: -30 Dread, +14 Sanity.', 12, 1),
];

/** What a harvest node yields, in [item, min, max, chance] rolls. */
export const NODE_YIELDS: Record<string, Array<[string, number, number, number]>> = {
  crystal: [['pressure_crystal', 1, 2, 1], ['sea_glass', 1, 1, 0.3], ['glow_urchin', 1, 1, 0.22], ['seven_armed_star', 1, 1, 0.06]],
  kelp: [['glow_kelp', 1, 3, 1], ['abyssal_jelly', 1, 1, 0.2], ['choir_polyp', 1, 1, 0.07], ['hollow_nautilus', 1, 1, 0.05]],
  clam: [['abyssal_pearl', 1, 1, 1], ['trench_ink', 1, 1, 0.25], ['trench_crab', 1, 1, 0.25], ['abyssal_octopus', 1, 1, 0.05]],
  relic: [['drowned_idol_shard', 1, 1, 1], ['ancient_coin', 1, 1, 0.4], ['ocular_lens', 1, 1, 0.2], ['drowned_cherub', 1, 1, 0.05]],
};

/** What an abyss fish can drop on top of itself. */
export function abyssFishDrops(horror: boolean, rnd: () => number = Math.random): string[] {
  const out: string[] = [];
  if (rnd() < 0.3) out.push('glow_kelp');
  if (horror && rnd() < 0.6) out.push('trench_ink');
  if (rnd() < 0.08) out.push('abyssal_pearl');
  return out;
}
