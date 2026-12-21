import type { ItemDef, PlacedProp, SaveState } from '../types';

/**
 * Pass 11: coastal fruit and spore trees. A tree is a placed prop (so it reuses placement / stash / persistence) whose
 * item has `prop.tree`. A freshly planted sapling is ready on day planted+3; after a harvest it regrows 3 real days.
 * Wild starters use plantedDay = -99 so they are always mature. Everything here is a pure function of (prop, day).
 */
export const TREE_DAYS = 3;
export const MAX_TREES = 24;
export const WILD_AGE = -99;

export interface TreeSpecies {
  id: string; name: string; fruit: string; fruitName: string; exotic: boolean;
  leaf: string; leaf2: string; fruitColor: string; trunk: string; blurb: string;
  use: { sanity?: number; dread?: number; devotion?: number };
}
export const TREE_SPECIES: TreeSpecies[] = [
  { id: 'brine_plum', name: 'Brine-Plum', fruit: 'fruit_brine_plum', fruitName: 'Brine-Plum', exotic: false, leaf: '#4f7a52', leaf2: '#6b9a62', fruitColor: '#6a3a7a', trunk: '#5a4030',
    blurb: 'A salt-hardy plum tree. The fruit tastes of the sea and faintly of plums.', use: { sanity: 6 } },
  { id: 'pale_fig', name: 'Pale Fig', fruit: 'fruit_pale_fig', fruitName: 'Pale Fig', exotic: false, leaf: '#6f8a5a', leaf2: '#9ab070', fruitColor: '#d8cfa8', trunk: '#6a5a48',
    blurb: 'Bone-coloured figs that ripen in the dark. They are sweet. They are sweet in a way that listens.', use: { sanity: 4, dread: -2 } },
  { id: 'lantern_spore', name: 'Lantern-Spore Tree', fruit: 'fruit_lantern_spore', fruitName: 'Lantern-Spore Pod', exotic: false, leaf: '#3f6a62', leaf2: '#5a9a8a', fruitColor: '#8fe6c8', trunk: '#3a4a46',
    blurb: 'A fungal tree that dangles glowing pods. Warm to hold.', use: { sanity: 3, dread: -4 } },
  { id: 'veil_pomegranate', name: 'Veil-Pomegranate', fruit: 'fruit_veil_pomegranate', fruitName: 'Veil-Pomegranate', exotic: true, leaf: '#4a3a62', leaf2: '#7a5aa0', fruitColor: '#c23a52', trunk: '#2f2438',
    blurb: 'An exotic from somewhere beyond the tide line. Each seed is a tiny red window.', use: { sanity: 10, devotion: 1 } },
];
export const SPECIES_BY_ID: Record<string, TreeSpecies> = Object.fromEntries(TREE_SPECIES.map((s) => [s.id, s]));

export const FRUIT_VALUE = { native: 100, exotic: 500 };
export const SAPLING_PRICE = { native: 400, exotic: 2_400 };

export function buildOrchardItems(): ItemDef[] {
  const out: ItemDef[] = [];
  for (const s of TREE_SPECIES) {
    out.push({
      id: `sapling_${s.id}`, name: `${s.name} Sapling`, category: 'crafted', rarity: s.exotic ? 'eldritch' : 'common',
      description: `${s.blurb} Plant it on the island grass; it bears fruit every ${TREE_DAYS} days.`,
      placeable: true, prop: { tree: s.id }, valueTeeth: s.exotic ? 1_200 : 200, valuePearls: 0, color: s.leaf,
    });
    out.push({
      id: s.fruit, name: s.fruitName, category: 'forage', rarity: s.exotic ? 'eldritch' : 'common',
      description: `${s.blurb} Eat it, gift it, or sell it.`, use: s.use,
      valueTeeth: s.exotic ? FRUIT_VALUE.exotic : FRUIT_VALUE.native, valuePearls: 0, color: s.fruitColor,
    });
  }
  return out;
}

export const treeSpeciesOf = (itemId: string): TreeSpecies | null => {
  const m = /^sapling_(.+)$/.exec(itemId);
  return m ? SPECIES_BY_ID[m[1]] ?? null : null;
};
export const isTreeProp = (p: PlacedProp): boolean => !!treeSpeciesOf(p.itemId);
const readyDay = (p: PlacedProp): number => (p.harvestDay ?? p.plantedDay ?? WILD_AGE) + TREE_DAYS;
export const treeReady = (p: PlacedProp, day: number): boolean => day >= readyDay(p);
export const treeDaysLeft = (p: PlacedProp, day: number): number => Math.max(0, readyDay(p) - day);
/** Never harvested and still young: drawn as a sapling. */
export const treeYoung = (p: PlacedProp, day: number): boolean => p.harvestDay === undefined && (p.plantedDay ?? WILD_AGE) > WILD_AGE && day < readyDay(p);
export function treeYield(p: PlacedProp, day: number): number {
  let h = 0;
  for (const ch of `${p.uid}:${day}`) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 1 + (h % 3);
}
/** Planted trees count toward the cap; the wild ones (starters and groves) do not. */
export const treeCount = (st: SaveState): number => st.placedProps.filter((p) => isTreeProp(p) && p.plantedDay !== WILD_AGE).length;

/** Wild native trees every island gets (and old saves are given once, if their tiles are free). */
export const STARTER_TREES: Array<{ uid: string; sp: string; tx: number; ty: number }> = [
  { uid: 'wild_tree_1', sp: 'brine_plum', tx: 12, ty: 56 },
  { uid: 'wild_tree_2', sp: 'pale_fig', tx: 24, ty: 46 },
  { uid: 'wild_tree_3', sp: 'lantern_spore', tx: 11, ty: 42 },
];
export const starterTreeProps = (): PlacedProp[] =>
  STARTER_TREES.map((t) => ({ uid: t.uid, itemId: `sapling_${t.sp}`, location: 'peninsula', tx: t.tx, ty: t.ty, rotation: 0, plantedDay: WILD_AGE }));
