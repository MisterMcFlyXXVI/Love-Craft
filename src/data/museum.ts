import { ITEMS } from './catalog';
import { FISH_BY_ID } from './fishCatalog';
import { SEA_DEEP_IDS, isSea } from './contentFauna';

/**
 * Pass 5: Reliquary exhibits. Donated specimens are sorted into three structured displays, each with a plaque:
 * the Grand Coastal Tank (ordinary fish), the Abyssal Tank (horrors and everything from the deep pool) and the
 * North Gallery (critter cases on the wall, relics on pedestals). Pure data, shared by the renderer and the UI.
 *
 * Display space is capped below the catalogue size: 16 + 14 + 10 = 40 of the current 193 entries
 * (coastal 70, abyss 40, gallery 83) can be shown at once. Donations past a cap stay preserved in storage
 * and must be labelled "In storage", never "On display".
 */
export type ExhibitId = 'coastal' | 'abyss' | 'gallery';
export interface Exhibit {
  id: ExhibitId;
  name: string;
  blurb: string;
  wings: Array<'ichthyology' | 'entomology' | 'lithic'>;
  /** Where to stand to read the plaque, and how close you must be. */
  stand: { x: number; y: number };
  radius: number;
  /** How many specimens this exhibit has physical room for (16, 14 and 10; donations beyond it stay catalogued in storage). */
  cap: number;
}

export const EXHIBITS: Exhibit[] = [
  { id: 'coastal', name: 'Grand Coastal Tank', blurb: 'Fog-banks of ordinary fish, patrolling and schooling. For now, ordinary.', wings: ['ichthyology'], stand: { x: 4.7, y: 5.5 }, radius: 2.3, cap: 16 },
  { id: 'abyss', name: 'Abyssal Tank', blurb: 'Horrors and deep-pool species. The glass is thicker on this side for a reason.', wings: ['ichthyology'], stand: { x: 9.3, y: 5.5 }, radius: 2.3, cap: 14 },
  { id: 'gallery', name: 'North Gallery', blurb: 'Pinned critters in wall cases; relics on pedestals under glass.', wings: ['entomology', 'lithic'], stand: { x: 7, y: 4.5 }, radius: 2.6, cap: 10 },
];
export const EXHIBIT_BY_ID: Record<ExhibitId, Exhibit> = Object.fromEntries(EXHIBITS.map((e) => [e.id, e])) as Record<ExhibitId, Exhibit>;
/** Total specimens that can be shown at once: 16 + 14 + 10 = 40 (of 193 in the current catalogue). */
export const EXHIBIT_DISPLAY_CAP = EXHIBITS.reduce((total, e) => total + e.cap, 0);

/** Tank interiors (tile space). Walk-blocking tiles are derived from these in gameState. */
export const TANK_RECT = {
  coastal: { x0: 1.12, x1: 3.88, z0: 3.1, z1: 7.9 },
  abyss: { x0: 10.12, x1: 12.88, z0: 3.1, z1: 7.9 },
} as const;
export const PEDESTAL_X = [5.5, 6.5, 7.5, 8.5];
export const CASE_X = [4.5, 5.5, 6.5, 7.5, 8.5, 9.5];

/** Which exhibit a donated item is displayed in. */
export function exhibitOf(itemId: string): ExhibitId {
  const it = ITEMS[itemId];
  if (!it || it.museumWing !== 'ichthyology') return 'gallery';
  const def = FISH_BY_ID[itemId];
  if (isSea(itemId)) return it.rarity === 'eldritch' || SEA_DEEP_IDS.includes(itemId) ? 'abyss' : 'coastal';
  return it.rarity === 'eldritch' || def?.horror || def?.zones.includes('abyss') ? 'abyss' : 'coastal';
}

export interface Plaque { id: string; title: string; lines: string[]; rarity: 'common' | 'uncommon' | 'eldritch' }
export function plaqueFor(itemId: string, rec?: { count: number; best: number }): Plaque {
  const it = ITEMS[itemId];
  const def = FISH_BY_ID[itemId];
  const lines = [it.description];
  if (def) lines.push(`Recorded length ${rec ? `${rec.best.toFixed(1)} cm` : `${def.cm[0]}-${def.cm[1]} cm`}. ${def.zones.includes('abyss') ? 'Hooked in the Abyssal Grotto.' : 'Hooked off the Hollow.'}`);
  else if (isSea(itemId)) lines.push(SEA_DEEP_IDS.includes(itemId) ? 'Lifted from the Abyssal Grotto, still faintly warm.' : 'Wash-up from the Hollow tidepools. Kept wet, as is only decent.');
  else if (it.museumWing === 'entomology') lines.push('Netted along the Hollow. Pinned with care and without apology.');
  else lines.push('Recovered from a mound, a wreck or the drowned dark.');
  return { id: itemId, title: it.name, lines, rarity: it.rarity };
}
