import { COSTS } from './economy';
import { ItemDef, RecipeDef, SaveState } from '../types';

/**
 * Pass 3: ACNH-style tool progression. Tool tiers are derived from what the Groundskeeper owns (the best owned item of a
 * family wins), so a save needs no extra "equipped tier" field. The Woven Reed Net (tier 0) is the free starter.
 */

export type ToolFamily = 'net' | 'shovel' | 'axe';

export const NET_TIERS = [
  { name: 'Woven Reed Net', radius: 2.1, max: 1 },
  { name: 'Salt-Brass Net', radius: 2.8, max: 2 },
  { name: 'Whisper Net', radius: 3.5, max: 3 },
] as const;
export const SHOVEL_NAMES = ['Driftwood Spade', 'Brass-Tooth Shovel', 'Grave-Iron Shovel'] as const;
export const AXE_NAMES = ['Driftwood Hatchet', 'Whalebone Axe', 'Void-Edge Axe'] as const;
/** Swings needed to fell a tree / clear brush per axe tier. */
export const AXE_SWINGS = [4, 3, 2] as const;

export const TOOL_MATERIALS: Record<string, ItemDef> = {
  fixed_ladder: { id: 'fixed_ladder', name: 'Fixed Ladder Kit', category: 'material', rarity: 'uncommon', description: 'A bolted hardwood ladder. Face a cliff with brass brackets and press E / ACT to install it for good: anyone can climb it after, no Portable Ladder needed.', valueTeeth: 40, valuePearls: 0, color: '#b08a52' },
  hardwood: { id: 'hardwood', name: 'Hollow Hardwood', category: 'material', rarity: 'uncommon', description: 'Dense, pale timber from the Area 4 Hardwood Forest. Strong enough to bear a ladder; it creaks when nobody is on it.', valueTeeth: 9, valuePearls: 0, color: '#c49a62' },
  timber: { id: 'timber', name: 'Salt Timber', category: 'material', rarity: 'common', description: 'Straight-grained wood from a felled pine. Smells of resin and brine.', valueTeeth: 4, valuePearls: 0, color: '#a07a4a' },
  brass_scrap: { id: 'brass_scrap', name: 'Brass Scrap', category: 'material', rarity: 'uncommon', description: 'Verdigris-crusted fittings from the shoal wrecks. Melts into tool heads.', valueTeeth: 9, valuePearls: 0, color: '#d9b64a' },
  clam: { id: 'clam', name: 'Mud Clam', category: 'forage', rarity: 'common', description: 'Dug from the wet sand. It clicks quietly when you are not looking.', valueTeeth: 6, valuePearls: 0, color: '#c9b79c' },
  pearl_oyster: { id: 'pearl_oyster', name: 'Pearl Oyster', category: 'forage', rarity: 'uncommon', description: 'Heavy for its size. Something round and cold rolls inside.', valueTeeth: 14, valuePearls: 1, color: '#e6e0d4' },
  blight_sap: { id: 'blight_sap', name: 'Blight Sap', category: 'material', rarity: 'eldritch', description: 'Ochre ooze from cursed brush. It crawls toward the nearest warm hand.', valueTeeth: 12, valuePearls: 0, color: '#c4aa4a' },
  ancient_coin: { id: 'ancient_coin', name: 'Ancient Coin', category: 'relic', rarity: 'uncommon', museumWing: 'lithic', description: 'Stamped with a face that is not quite a face. Armitage would love to see it.', valueTeeth: 16, valuePearls: 0, color: '#c8b370' },
};

const tool = (id: string, name: string, kind: NonNullable<ItemDef['toolKind']>, tier: 0 | 1 | 2, description: string, color: string): ItemDef =>
  ({ id, name, category: 'tool', rarity: tier === 2 ? 'eldritch' : tier === 1 ? 'uncommon' : 'common', description, toolKind: kind, toolTier: tier, valueTeeth: 0, valuePearls: 0, color });

export const TOOL_ITEMS: Record<string, ItemDef> = {
  vaulting_pole: tool('vaulting_pole', 'Vaulting Pole', 'vault', 0, 'Face a tidal channel and press E / ACT to vault the gap. Look for the teal pennant signs.', '#a07a4a'),
  ladder: tool('ladder', 'Portable Ladder', 'ladder', 0, 'Carried on your back and hooked onto the brass brackets when you climb: face a bracketed cliff and press E / ACT. Nothing is left standing on the rock.', '#8c6a3d'),
  salt_brass_net: tool('salt_brass_net', NET_TIERS[1].name, 'net', 1, 'A wider hoop. Reaches farther and can scoop 2 critters per swing.', '#d9b64a'),
  whisper_net: tool('whisper_net', NET_TIERS[2].name, 'net', 2, 'Hoop of hagfish silk. Critters drift into it on their own: 3 per swing, longest reach.', '#9ad8d0'),
  driftwood_shovel: tool('driftwood_shovel', SHOVEL_NAMES[0], 'shovel', 0, 'Digs marked mounds on shore sand: clams, glass and scrap.', '#a07a4a'),
  brass_tooth_shovel: tool('brass_tooth_shovel', SHOVEL_NAMES[1], 'shovel', 1, 'Bites into buried relic mounds on the shoals and bluffs.', '#d9b64a'),
  grave_iron_shovel: tool('grave_iron_shovel', SHOVEL_NAMES[2], 'shovel', 2, 'Cold iron. Reaches the deepest seeps, where the ground exhales.', '#9ad8d0'),
  driftwood_axe: tool('driftwood_axe', AXE_NAMES[0], 'axe', 0, 'Fells pines in four swings. Not for blighted brush.', '#a07a4a'),
  whalebone_axe: tool('whalebone_axe', AXE_NAMES[1], 'axe', 1, 'Three swings per pine, and it can clear blighted brush.', '#d8cfb8'),
  void_edge_axe: tool('void_edge_axe', AXE_NAMES[2], 'axe', 2, 'Two swings. The brush parts before the blade lands.', '#9ad8d0'),
};

/** Blueprints: bought from or earned with the villagers, shown as a lock on the Recipe Book entry until owned. */
export interface BlueprintDef { id: string; name: string; npc: 'malakor' | 'barnaby' | 'mordecai'; teeth?: number; items?: Array<[string, number]>; manorReq?: 0 | 1 | 2; blurb: string }
export const BLUEPRINTS: BlueprintDef[] = [
  { id: 'vaulting_pole', name: 'Vaulting Pole Plans', npc: 'malakor', teeth: COSTS.bpVault, blurb: 'A spare pole needs the plans. The first one waits in the rack in Area 2.' },
  { id: 'ladder', name: 'Ladder Plans', npc: 'barnaby', items: [['hardwood', 1]], blurb: 'Show Zadok a plank of Hardwood from the Area 4 forest and he draws you the ladder plans (they also come to you with your first Hardwood).' },
  { id: 'fixed_ladder', name: 'Fixed Ladder Plans', npc: 'barnaby', items: [['hardwood', 3], ['brass_scrap', 2]], manorReq: 1, blurb: 'Once the Cottage stands, Zadok shows you how to bolt a ladder to the rock for good.' },
  { id: 'whisper_net', name: 'Whisper Net Pattern', npc: 'malakor', teeth: COSTS.bpWhisperNet, manorReq: 1, blurb: 'A pattern for silk that listens. Requires the Salt-Timber Cottage.' },
  { id: 'grave_shovel', name: 'Grave-Iron Casting', npc: 'mordecai', items: [['ancient_coin', 2]], blurb: 'Armitage melts down two ancient coins for the casting.' },
  { id: 'void_axe', name: 'Void-Edge Forging', npc: 'malakor', teeth: COSTS.bpVoidAxe, manorReq: 1, blurb: 'A blade that cuts what you were about to see.' },
];
export const hasBlueprint = (s: Pick<SaveState, 'blueprints'>, id: string): boolean => s.blueprints.includes(id);

const R = (id: string, resultId: string, name: string, ingredients: Array<[string, number]>, description: string, extra: Partial<RecipeDef> = {}): RecipeDef => ({
  id, category: 'tools', resultId, name, ingredients: ingredients.map(([itemId, qty]) => ({ itemId, qty })), devotionReq: 0, manorReq: 0, description, ...extra,
});
export const TOOL_RECIPES: RecipeDef[] = [
  R('craft_vaulting_pole', 'vaulting_pole', 'Vaulting Pole', [['driftwood', 3], ['whalebone', 2], ['sea_glass', 1]], 'Vault rivers 1-3 tiles wide onto a bank of the same height (Area 3 <-> Area 4, the West River, the east branch).', { blueprint: 'vaulting_pole' }),
  R('craft_ladder', 'ladder', 'Portable Ladder', [['hardwood', 4], ['whalebone', 1]], 'Climb one tier at a bracketed cliff: Area 1 <-> Mid-Ledge <-> Area 5 <-> Summit, and the 2 ht Pond.', { blueprint: 'ladder' }),
  R('craft_fixed_ladder', 'fixed_ladder', 'Fixed Ladder Kit', [['hardwood', 6], ['brass_scrap', 2], ['timber', 2]], 'Install at a bracketed cliff (E) for a permanent ladder: climb there without carrying the Portable Ladder.', { blueprint: 'fixed_ladder', manorReq: 1 }),
  R('craft_salt_brass_net', 'salt_brass_net', NET_TIERS[1].name, [['timber', 2], ['brass_scrap', 2], ['shell_chitin', 2]], 'Net tier II: reach 2.8, two critters per swing.', { devotionReq: 6 }),
  R('craft_whisper_net', 'whisper_net', NET_TIERS[2].name, [['ocular_lens', 1], ['hagfish_slime', 2], ['blight_sap', 2], ['brass_scrap', 2]], 'Net tier III: reach 3.5, three critters per swing.', { blueprint: 'whisper_net', manorReq: 1 }),
  R('craft_driftwood_shovel', 'driftwood_shovel', SHOVEL_NAMES[0], [['driftwood', 2], ['sea_glass', 1]], 'Dig shore mounds (X). Tier I.'),
  R('craft_brass_shovel', 'brass_tooth_shovel', SHOVEL_NAMES[1], [['brass_scrap', 3], ['timber', 2], ['driftwood', 1]], 'Dig relic mounds. Tier II.', { devotionReq: 4 }),
  R('craft_grave_shovel', 'grave_iron_shovel', SHOVEL_NAMES[2], [['brass_scrap', 3], ['rusted_relic', 2], ['whalebone', 1], ['ancient_coin', 2]], 'Dig abyssal seeps. Tier III.', { blueprint: 'grave_shovel', devotionReq: 10 }),
  R('craft_driftwood_axe', 'driftwood_axe', AXE_NAMES[0], [['driftwood', 2], ['whalebone', 1]], 'Fell pines for timber. Tier I.'),
  R('craft_whalebone_axe', 'whalebone_axe', AXE_NAMES[1], [['whalebone', 2], ['brass_scrap', 2], ['timber', 2]], 'Faster chopping, clears blighted brush. Tier II.', { devotionReq: 4 }),
  R('craft_void_axe', 'void_edge_axe', AXE_NAMES[2], [['ocular_lens', 1], ['whalebone', 2], ['blight_sap', 2], ['brass_scrap', 2]], 'Two-swing chopping. Tier III.', { blueprint: 'void_axe', manorReq: 1, devotionReq: 10 }),
];

// ---------------------------------------------------------------- tiers from inventory
export function toolTier(state: Pick<SaveState, 'inventory'>, family: ToolFamily): number {
  let best = family === 'net' ? 0 : -1;
  for (const [id, n] of Object.entries(state.inventory)) {
    if (n <= 0) continue;
    const d = TOOL_ITEMS[id];
    if (d && d.toolKind === family && (d.toolTier ?? 0) > best) best = d.toolTier ?? 0;
  }
  return best;
}
export const ownsTool = (state: Pick<SaveState, 'inventory'>, id: 'vaulting_pole' | 'ladder'): boolean => (state.inventory[id] ?? 0) > 0;

// ---------------------------------------------------------------- gathering loot
export type DigDepth = 0 | 1 | 2;
export const DIG_NEED_TIER: Record<DigDepth, number> = { 0: 0, 1: 1, 2: 2 };
const DIG_TABLES: Record<DigDepth, Array<[string, number]>> = {
  0: [['clam', 0.4], ['driftwood', 0.22], ['sea_glass', 0.16], ['brass_scrap', 0.12], ['shell_chitin', 0.1]],
  1: [['rusted_relic', 0.28], ['ancient_coin', 0.24], ['pearl_oyster', 0.2], ['brass_scrap', 0.16], ['whalebone', 0.12]],
  2: [['ocular_lens', 0.3], ['ancient_coin', 0.3], ['pearl_oyster', 0.2], ['whalebone', 0.1], ['rusted_relic', 0.1]],
};
export function rollDig(depth: DigDepth, tier: number, rnd: () => number = Math.random): string[] {
  const roll = (): string => { let r = rnd(); for (const [id, w] of DIG_TABLES[depth]) { if ((r -= w) <= 0) return id; } return DIG_TABLES[depth][0][0]; };
  const out = [roll()];
  if (tier >= depth + 1 && rnd() < 0.35) out.push(roll()); // a better shovel finds a second piece
  return out;
}
export function rollChop(tier: number, rnd: () => number = Math.random, hard = false): Array<[string, number]> {
  if (hard) return [['hardwood', 2 + tier + (rnd() < 0.4 ? 1 : 0)], ...(rnd() < 0.5 ? [['timber', 1] as [string, number]] : [])];
  const out: Array<[string, number]> = [['timber', 2 + tier + (rnd() < 0.4 ? 1 : 0)]];
  if (rnd() < 0.25) out.push(['driftwood', 1]);
  return out;
}
export function rollBrush(tier: number, rnd: () => number = Math.random): Array<[string, number]> {
  const out: Array<[string, number]> = [['blight_sap', 1 + (rnd() < 0.5 ? 1 : 0)]];
  if (tier >= 2 && rnd() < 0.4) out.push(['timber', 1]);
  return out;
}
