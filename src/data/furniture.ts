import type { ItemDef, PropBehavior, RecipeDef } from '../types';

/**
 * Pass 7 furniture: 24 shared low-poly shapes x 6 style sets = 144 placeable pieces, all generated here as `furn_<set>_<shape>`.
 * The renderer (render3d/furnitureModels.ts) builds each shape once per palette. Seats, lights and whispers are derived from
 * the shape and the set, so adding a shape or a set is a single table row. Half are craftable at the Workbench; every piece
 * can turn up on Wilbur & Whate's rotating stall.
 */
export interface FurnPalette { w: string; d: string; c: string; m: string; a: string }
export interface FurnSet { id: string; name: string; adj: string; pal: FurnPalette; light: string; mult: number; manor: 0 | 1; weird: boolean; ing: Array<[string, number]>; blurb: string }

export const FURN_SETS: FurnSet[] = [
  { id: 'coastal', name: 'Driftwood Coast', adj: 'Driftwood', pal: { w: '#a8987a', d: '#6e6248', c: '#cfc6a8', m: '#7a8a8a', a: '#4a9a9a' }, light: '#ffd9a0', mult: 1, manor: 0, weird: false, ing: [['driftwood', 2], ['sea_glass', 1]], blurb: 'Sun-bleached planks, sea-glass and rope. Smells of low tide.' },
  { id: 'cottage', name: 'Cottagecore Hearth', adj: 'Cottage', pal: { w: '#b88a54', d: '#7a5530', c: '#e8d8b8', m: '#a88a5a', a: '#8aa070' }, light: '#ffcf8a', mult: 1.1, manor: 0, weird: false, ing: [['driftwood', 2], ['shell_chitin', 1]], blurb: 'Honey oak, linen and sprigs of sage. Nothing here has ever been frightened.' },
  { id: 'nautical', name: 'Captain\'s Cabin', adj: 'Captain\'s', pal: { w: '#5a4636', d: '#2e3a52', c: '#d8d0b8', m: '#c8a24a', a: '#a83a32' }, light: '#ffe0a0', mult: 1.25, manor: 0, weird: false, ing: [['driftwood', 1], ['brass_scrap', 1], ['whalebone', 1]], blurb: 'Navy and brass and dark teak. Everything is bolted down, in case the room moves.' },
  { id: 'hearth', name: 'Lamplighter\'s Study', adj: 'Lamplit', pal: { w: '#6e4a34', d: '#3a2a22', c: '#7a3a3a', m: '#b89a4a', a: '#d8b45a' }, light: '#ffc86a', mult: 1.3, manor: 0, weird: false, ing: [['driftwood', 1], ['brass_scrap', 1], ['sea_glass', 1]], blurb: 'Oxblood leather, green lamps, a thousand quiet ticking things.' },
  { id: 'gothic', name: 'Cozy Gothic', adj: 'Blackwood', pal: { w: '#2a2428', d: '#18141a', c: '#5a2a5c', m: '#8a8a94', a: '#c8b078' }, light: '#e8c880', mult: 1.5, manor: 1, weird: false, ing: [['driftwood', 2], ['rusted_relic', 1]], blurb: 'Black wood, plum velvet, candlelight. It is cosy. It is also a little bit watching.' },
  { id: 'curio', name: 'Oddities & Curios', adj: 'Curio', pal: { w: '#4a5a4a', d: '#2a3a34', c: '#8a9a7a', m: '#9a8a5a', a: '#b8e870' }, light: '#b0ee80', mult: 1.7, manor: 1, weird: true, ing: [['hagfish_slime', 1], ['sea_glass', 2], ['shell_chitin', 1]], blurb: 'Grown rather than built. The joints are, if anything, slightly warm.' },
];

export type Shape = 'chair' | 'stool' | 'sofa' | 'bench' | 'table' | 'desk' | 'bed' | 'shelf' | 'cabinet' | 'chest' | 'barrel' | 'lamp' | 'lantern' | 'candelabra' | 'fence' | 'gate' | 'planter' | 'clock' | 'mirror' | 'globe' | 'wheel' | 'bust' | 'urn' | 'easel';
// shape, noun, base price, indoor(sanctum)/outdoor, seat, light, big
export const SHAPES: Array<[Shape, string, number, 'in' | 'out', boolean, boolean, boolean]> = [
  ['chair', 'Chair', 24, 'in', true, false, false], ['stool', 'Stool', 14, 'in', true, false, false], ['sofa', 'Settle', 44, 'in', true, false, true], ['bench', 'Bench', 30, 'out', true, false, false],
  ['table', 'Table', 30, 'in', false, false, true], ['desk', 'Writing Desk', 40, 'in', false, false, true], ['bed', 'Bed', 52, 'in', false, false, true], ['shelf', 'Bookcase', 38, 'in', false, false, false],
  ['cabinet', 'Cabinet', 42, 'in', false, false, true], ['chest', 'Chest', 26, 'in', false, false, false], ['barrel', 'Barrel', 16, 'out', false, false, false], ['lamp', 'Standing Lamp', 28, 'in', false, true, false],
  ['lantern', 'Lantern Post', 26, 'out', false, true, false], ['candelabra', 'Candelabra', 30, 'in', false, true, false], ['fence', 'Fence Section', 12, 'out', false, false, false], ['gate', 'Garden Gate', 24, 'out', false, false, false],
  ['planter', 'Planter', 18, 'out', false, false, false], ['clock', 'Long-Case Clock', 46, 'in', false, false, true], ['mirror', 'Standing Mirror', 36, 'in', false, false, false], ['globe', 'Globe', 32, 'in', false, false, false],
  ['wheel', 'Wheel', 34, 'in', false, false, false], ['bust', 'Bust', 34, 'in', false, false, false], ['urn', 'Urn', 22, 'in', false, false, false], ['easel', 'Easel', 20, 'in', false, false, false],
];

const WHISPERS = ['...it was here before the room...', '...it has been rearranged. Not by you...', '...the wood remembers being a tree. It misses it...', '...sit, sit, it is only a chair...'];

function behavior(set: FurnSet, shape: Shape, seat: boolean, light: boolean): PropBehavior | undefined {
  const b: PropBehavior = {};
  if (seat) b.seat = true;
  if (light) b.light = { i: set.weird ? 0.7 : shape === 'lantern' ? 0.95 : 0.8, radius: shape === 'lantern' ? 2.6 : 2.0, color: set.light, flicker: set.weird ? 0.2 : shape === 'candelabra' ? 0.16 : 0.08 };
  if (set.weird && ['mirror', 'bust', 'clock', 'urn', 'chair'].includes(shape)) b.whisper = { range: 1.7, dread: 0.4, lines: WHISPERS };
  if (set.id === 'gothic' && ['mirror', 'bust', 'clock'].includes(shape)) b.whisper = { range: 1.5, dread: 0.25, lines: WHISPERS.slice(0, 3) };
  return Object.keys(b).length ? b : undefined;
}

export const FURN_ITEMS: Record<string, ItemDef> = {};
export const FURN_RECIPES: RecipeDef[] = [];
export const FURN_IDS: string[] = [];
export const furnId = (setId: string, shape: string): string => `furn_${setId}_${shape}`;
FURN_SETS.forEach((set, si) => {
  SHAPES.forEach(([shape, noun, base, place, seat, light, big], hi) => {
    const id = furnId(set.id, shape);
    const price = Math.round(base * set.mult);
    FURN_ITEMS[id] = {
      id, name: `${set.adj} ${noun}`, category: 'crafted', rarity: set.weird ? 'eldritch' : set.mult >= 1.25 ? 'uncommon' : 'common', placeable: true,
      devotionBonus: Math.round((set.weird ? 5 : set.id === 'gothic' ? 3 : 1) + (big ? 1 : 0)), description: `${set.blurb} (${set.name} set.)`,
      prop: behavior(set, shape, seat, light), valueTeeth: Math.round(price * 0.45), valuePearls: 0, color: set.pal.w,
      furn: { set: set.id, shape, place },
    };
    FURN_IDS.push(id);
    if ((si + hi) % 2 === 0) {
      FURN_RECIPES.push({
        id: `craft_${id}`, category: place === 'out' ? 'outdoor' : 'sanctum', resultId: id, name: FURN_ITEMS[id].name,
        ingredients: set.ing.map(([itemId, qty]) => ({ itemId, qty: big ? qty * 2 : qty })), devotionReq: set.manor ? 6 : 0, manorReq: set.manor, description: `${noun} from the ${set.name} set.`,
      });
    }
  });
});
