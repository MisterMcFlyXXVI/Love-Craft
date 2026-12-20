import { BUG_DEFS, FISH_DEFS } from './fishCatalog';
import { NEW_SEA_ITEMS, SEA_ALL_IDS } from './contentFauna';
import { abyssFishDrops } from './abyssCatalog';
import { ItemDef, PropBehavior, RecipeCategory, RecipeDef } from '../types';

/**
 * Pass 2: new crafting materials, placeable props (with their runtime behaviours), consumables, and the
 * generated Mounted Trophy / Specimen Jar recipes for every Field Guide species.
 * Merged into ITEMS / RECIPES by data/catalog.ts.
 */

export const RECIPE_TABS: Array<{ id: RecipeCategory; label: string; blurb: string }> = [
  { id: 'tools', label: 'Tools & Gear', blurb: 'Rods, tonics and trinkets for the working Groundskeeper.' },
  { id: 'outdoor', label: 'Outdoor & Ritual', blurb: 'Lanterns, braziers, totems and gates for the peninsula and Sanctum yard.' },
  { id: 'sanctum', label: 'Sanctum Furnishings', blurb: 'Warm things for the inside of the house. Mostly warm.' },
  { id: 'trophies', label: 'Trophies & Taxidermy', blurb: 'Mount or bottle anything you have caught. Only species in your Field Guide appear.' },
];

// ---------------------------------------------------------------- materials (drops from fish and critters)
export const MATERIAL_ITEMS: Record<string, ItemDef> = {
  hagfish_slime: {
    id: 'hagfish_slime', name: 'Hagfish Slime', category: 'material', rarity: 'uncommon',
    description: 'Iridescent, stringy, and impossible to wash off. Binds almost anything.', valueTeeth: 8, valuePearls: 0, color: '#b9a8c8',
  },
  ocular_lens: {
    id: 'ocular_lens', name: 'Ocular Lens', category: 'material', rarity: 'eldritch',
    description: 'A perfect glass-clear eye lens. It tracks you, but only when you are not looking.', valueTeeth: 18, valuePearls: 1, color: '#9fd6d8',
  },
  shell_chitin: {
    id: 'shell_chitin', name: 'Shell Chitin', category: 'material', rarity: 'common',
    description: 'Light, hard plate shed by crabs and scarabs. Takes a brass-like polish.', valueTeeth: 5, valuePearls: 0, color: '#c98a4a',
  },
};

/** What each catch can additionally yield. Rolled once per catch / net-catch. */
export function rollFishDrops(fishId: string, rnd: () => number = Math.random): string[] {
  const def = FISH_DEFS.find((d) => d.id === fishId);
  const out: string[] = [];
  if (!def) return out;
  if (fishId === 'barnacle_crowned_hagfish') out.push('hagfish_slime');
  else if (def.shape === 'long' && rnd() < 0.3) out.push('hagfish_slime');
  if (def.horror && rnd() < (def.shadow === 'anomaly' ? 1 : 0.45)) out.push('ocular_lens');
  if ((def.shadow === 'large' || def.shadow === 'huge' || def.shadow === 'anomaly') && rnd() < 0.35) out.push('whalebone');
  if (def.zones.includes('abyss')) out.push(...abyssFishDrops(!!def.horror, rnd));
  if (rnd() < 0.12) out.push('sea_glass');
  if (def.shape === 'flat' && rnd() < 0.2) out.push('shell_chitin');
  return out;
}

export function rollBugDrops(bugId: string, rnd: () => number = Math.random): string[] {
  const def = BUG_DEFS.find((d) => d.id === bugId);
  const out: string[] = [];
  const chance = bugId === 'shore_crab' ? 1 : bugId === 'salt_scarab' ? 0.8 : def?.horror ? 0.35 : 0.25;
  if (rnd() < chance) out.push('shell_chitin');
  if (def?.horror && rnd() < 0.2) out.push('ocular_lens');
  return out;
}

// ---------------------------------------------------------------- crafted items
const prop = (p: PropBehavior): PropBehavior => p;

export const CRAFT_ITEMS: Record<string, ItemDef> = {
  brine_tonic: {
    id: 'brine_tonic', name: 'Brine Tonic', category: 'crafted', rarity: 'common',
    description: 'Slime, sea glass and salt in a stoppered vial. Tastes like regret. Use from the Bag: +20 Sanity, -6 Dread.',
    use: { sanity: 20, dread: -6 }, valueTeeth: 10, valuePearls: 0, color: '#8fb8a8',
  },
  lens_charm: {
    id: 'lens_charm', name: 'Lensed Whalebone Charm', category: 'crafted', rarity: 'uncommon',
    description: 'An ocular lens set in bone. Hold it up and the dark looks away first. Use: -18 Dread, +3 Devotion.',
    use: { dread: -18, devotion: 3 }, valueTeeth: 26, valuePearls: 1, color: '#d8cfb8',
  },
  carved_totem: {
    id: 'carved_totem', name: 'Barnacle-Eye Totem', category: 'crafted', rarity: 'eldritch', placeable: true, devotionBonus: 14,
    description: 'A carved pole crusted with barnacles. The third eye is lit from inside. It mutters when you linger.',
    prop: prop({ light: { i: 0.7, radius: 1.8, color: '#9be0c0', flicker: 0.12 }, whisper: { range: 2.6, dread: 1.2, lines: ['...the tide keeps your name...', '...three eyes, never closing...', '...you are standing on someone...'] } }),
    valueTeeth: 38, valuePearls: 2, color: '#9a6a3e',
  },
  iron_brazier: {
    id: 'iron_brazier', name: 'Iron Tripod Brazier', category: 'crafted', rarity: 'uncommon', placeable: true, devotionBonus: 8,
    description: 'A weathered fire-bowl on a splayed tripod. Casts a big, warm, flickering pool and thins the dark around it.',
    prop: prop({ light: { i: 1.7, radius: 3.4, color: '#ff9a48', flicker: 0.22 } }),
    valueTeeth: 24, valuePearls: 0, color: '#3c4347',
  },
  whalebone_bench: {
    id: 'whalebone_bench', name: 'Driftwood & Whalebone Bench', category: 'crafted', rarity: 'common', placeable: true, devotionBonus: 5,
    description: 'Crooked on purpose. Press E beside it to sit: Sanity returns and Dread eases until you stand.',
    prop: prop({ seat: true }), valueTeeth: 16, valuePearls: 0, color: '#b58650',
  },
  mossy_gravestone: {
    id: 'mossy_gravestone', name: 'Mossy Slate Headstone', category: 'crafted', rarity: 'uncommon', placeable: true, devotionBonus: 10,
    description: 'Tilted, mossy, carved with a tidy little sigil. Whoever it is for has not been told yet.',
    prop: prop({ whisper: { range: 2.0, dread: 0.8, lines: ['...rest, they said...', '...the earth is damp and listening...', '...you left the name off...'] } }),
    valueTeeth: 20, valuePearls: 1, color: '#7b8da3',
  },
  tide_gate: {
    id: 'tide_gate', name: 'Weathered Tide-Gate', category: 'crafted', rarity: 'uncommon', placeable: true, devotionBonus: 12,
    description: 'A stone sanctuary arch with a tide-lantern at the apex. Walk around it; it is not for walking through.',
    prop: prop({ light: { i: 0.9, radius: 2.2, color: '#ffd877', flicker: 0.08 } }), valueTeeth: 30, valuePearls: 1, color: '#9a9a8c',
  },
  apothecary_jar: {
    id: 'apothecary_jar', name: 'Apothecary Specimen Jar', category: 'crafted', rarity: 'uncommon', placeable: true, devotionBonus: 6,
    description: 'Glass slats and brass, with something pale and unidentified floating inside. Bottled without a label.',
    valueTeeth: 22, valuePearls: 0, color: '#9fd6d8',
  },
  // Pass B: commemorative Drowned Lantern Festival keepsake (claimed once per festival night, and craftable while it runs).
  festival_lantern: {
    id: 'festival_lantern', name: 'Drowned Lantern Keepsake', category: 'crafted', rarity: 'uncommon', placeable: true, devotionBonus: 8,
    description: 'A paper-and-driftwood tide lantern in amber and crimson, given out on Drowned Lantern Festival nights. Place it to keep a warm pool of festival light.',
    prop: prop({ light: { i: 0.9, radius: 2.4, color: '#ffb25a', flicker: 0.1 } }),
    valueTeeth: 160, valuePearls: 0, color: '#ffbe6a',
  },
};

// ---------------------------------------------------------------- generated trophies / specimen jars
const NAME_OF: Record<string, string> = {};
const TROPHY_ITEMS: Record<string, ItemDef> = {};
const TROPHY_RECIPES: RecipeDef[] = [];

export function trophyId(kind: 'mount' | 'jar' | 'model', speciesId: string): string { return `${kind === 'mount' ? 'trophy' : kind === 'model' ? 'model' : 'jar'}_${speciesId}`; }

export function buildTrophies(speciesName: (id: string) => string, speciesTeeth: (id: string) => number, speciesColor: (id: string) => string): { items: Record<string, ItemDef>; recipes: RecipeDef[] } {
  if (Object.keys(TROPHY_ITEMS).length) return { items: TROPHY_ITEMS, recipes: TROPHY_RECIPES };
  const species: Array<{ id: string; kind: 'fish' | 'bug'; horror: boolean; big: boolean }> = [
    ...FISH_DEFS.map((d) => ({ id: d.id, kind: 'fish' as const, horror: !!d.horror, big: d.shadow === 'huge' || d.shadow === 'anomaly' })),
    ...BUG_DEFS.map((d) => ({ id: d.id, kind: 'bug' as const, horror: !!d.horror, big: false })),
    ...SEA_ALL_IDS.map((id) => ({ id, kind: 'bug' as const, horror: NEW_SEA_ITEMS[id].rarity === 'eldritch', big: false })),
  ];
  for (const s of species) {
    const name = (NAME_OF[s.id] = speciesName(s.id));
    const teeth = speciesTeeth(s.id);
    const color = speciesColor(s.id);
    if (s.kind === 'fish') {
      const id = trophyId('mount', s.id);
      TROPHY_ITEMS[id] = {
        id, name: `Mounted ${name}`, category: 'crafted', rarity: s.horror ? 'eldritch' : 'uncommon', placeable: true, devotionBonus: s.horror ? 9 : s.big ? 7 : 4,
        description: `${name}, lacquered and mounted on a driftwood plaque. Its glass eye follows the room, within reason.`,
        trophyOf: s.id, trophyKind: 'mount', valueTeeth: Math.round(teeth * 2.2) + 8, valuePearls: s.horror ? 1 : 0, color,
        prop: s.horror ? prop({ whisper: { range: 1.8, dread: 0.6, lines: ['...it is not finished being caught...', '...it is still breathing, a little...'] } }) : undefined,
      };
      TROPHY_RECIPES.push({
        id: `craft_${id}`, category: 'trophies', resultId: id, name: `Mounted ${name}`,
        ingredients: [{ itemId: s.id, qty: 1 }, { itemId: 'driftwood', qty: 1 }, ...(s.big ? [{ itemId: 'whalebone', qty: 1 }] : []), ...(s.horror ? [{ itemId: 'hagfish_slime', qty: 1 }] : [])],
        devotionReq: s.horror ? 8 : 0, description: `A wall-less plaque trophy of your ${name}.`,
      });
    }
    // Pass 7: commissioned display models (a little plinth and a figurine of the species): Wilcox for fish, Tillinghast for critters and sea creatures.
    const mid = trophyId('model', s.id);
    TROPHY_ITEMS[mid] = {
      id: mid, name: `${name} Figurine`, category: 'crafted', rarity: s.horror ? 'eldritch' : 'uncommon', placeable: true, devotionBonus: s.horror ? 6 : 2,
      description: `A hand-carved, hand-painted model of a ${name} on a little plinth. The glaze is still warm. Commissioned, never crafted.`,
      trophyOf: s.id, trophyKind: 'model', valueTeeth: Math.round(teeth * 1.6) + 12, valuePearls: 0, color,
      prop: s.horror ? prop({ whisper: { range: 1.4, dread: 0.35, lines: ['...the paint is not quite dry...', '...it turned its head, I am sure...'] } }) : undefined,
    };
    const jid = trophyId('jar', s.id);
    TROPHY_ITEMS[jid] = {
      id: jid, name: `${name} in Brine`, category: 'crafted', rarity: s.horror ? 'eldritch' : 'uncommon', placeable: true, devotionBonus: s.horror ? 8 : 3,
      description: `${name}, suspended in a brass-and-glass specimen jar. It bobs gently, whether or not anything is moving the brine.`,
      trophyOf: s.id, trophyKind: 'jar', valueTeeth: Math.round(teeth * 2) + 10, valuePearls: s.horror ? 1 : 0, color,
      prop: s.horror ? prop({ whisper: { range: 1.6, dread: 0.5, lines: ['...the glass is only a suggestion...', '...it is counting you...'] }, light: { i: 0.35, radius: 1.3, color: '#b6e08a', flicker: 0.1 } }) : undefined,
    };
    TROPHY_RECIPES.push({
      id: `craft_${jid}`, category: 'trophies', resultId: jid, name: `${name} in Brine`,
      ingredients: [{ itemId: s.id, qty: 1 }, { itemId: 'sea_glass', qty: 2 }, { itemId: 'shell_chitin', qty: 1 }, ...(s.horror ? [{ itemId: 'ocular_lens', qty: 1 }] : [])],
      devotionReq: 0, manorReq: s.horror ? 1 : 0, description: `A specimen jar for your ${name}. Shell Chitin is polished into the brass fittings.`,
    });
  }
  return { items: TROPHY_ITEMS, recipes: TROPHY_RECIPES };
}

// ---------------------------------------------------------------- hand-written recipes
const R = (category: RecipeCategory, id: string, resultId: string, name: string, ingredients: Array<[string, number]>, description: string, devotionReq = 0, manorReq: 0 | 1 | 2 = 0): RecipeDef => ({
  id, category, resultId, name, ingredients: ingredients.map(([itemId, qty]) => ({ itemId, qty })), devotionReq, manorReq, description,
});

export const NEW_RECIPES: RecipeDef[] = [
  R('tools', 'craft_brine_tonic', 'brine_tonic', 'Brine Tonic', [['hagfish_slime', 1], ['sea_glass', 1]], 'Calms the nerves: +20 Sanity, -6 Dread when used from the Bag.'),
  R('tools', 'craft_lens_charm', 'lens_charm', 'Lensed Whalebone Charm', [['ocular_lens', 1], ['whalebone', 1]], 'A ward against the dark: -18 Dread, +3 Devotion when used.', 6),
  R('outdoor', 'craft_brazier', 'iron_brazier', 'Iron Tripod Brazier', [['rusted_relic', 1], ['driftwood', 2], ['shell_chitin', 1]], 'A big warm light pool. Stand near it and the dark loosens its grip.', 4),
  R('outdoor', 'craft_carved_totem', 'carved_totem', 'Barnacle-Eye Totem', [['driftwood', 2], ['ocular_lens', 1], ['shell_chitin', 2]], 'Faintly lit and faintly talkative. Raises Devotion.', 14, 1),
  R('outdoor', 'craft_gravestone', 'mossy_gravestone', 'Mossy Slate Headstone', [['whalebone', 1], ['sea_glass', 1], ['shell_chitin', 1]], 'For whoever is next. Whispers if you linger.', 8),
  R('outdoor', 'craft_tide_gate', 'tide_gate', 'Weathered Tide-Gate', [['driftwood', 2], ['whalebone', 2], ['rusted_relic', 1]], 'A sanctuary arch with a tide-lantern at the apex.', 12, 1),
  R('sanctum', 'craft_bench', 'whalebone_bench', 'Driftwood & Whalebone Bench', [['driftwood', 2], ['whalebone', 1]], 'Sit (E) to recover Sanity and ease Dread. Works indoors and out.'),
  R('sanctum', 'craft_apothecary_jar', 'apothecary_jar', 'Apothecary Specimen Jar', [['sea_glass', 2], ['shell_chitin', 1], ['hagfish_slime', 1]], 'An empty-looking jar with a pale something in it.', 5),
  // Pass B: festival-only recipe (locked outside the Drowned Lantern Festival by main.ts recipeStatus).
  { ...R('outdoor', 'craft_festival_lantern', 'festival_lantern', 'Drowned Lantern Keepsake', [['driftwood', 1], ['sea_glass', 2], ['shell_chitin', 1]], 'A paper tide lantern for the Drowned Lantern Festival. Craftable only while the festival lanterns burn.', 0), event: 'drowned-lantern-festival' },
];
