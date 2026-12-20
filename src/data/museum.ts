import { ITEMS } from './catalog';
import { FISH_BY_ID } from './fishCatalog';
import { BUG_FORM, SEA_DEEP_IDS, isSea } from './contentFauna';

/**
 * Reliquary exhibits (Pass 5, expanded in Pass A). Donated specimens are sorted into five wings:
 *
 *   Grand Coastal Tank        ordinary fish, schooling and patrolling                    cap 16
 *   Tidewater Pelagic Tank    sea creatures: jellies, rays, horses, shore critters       cap 12
 *   Abyssal Tank              horrors, deep-pool fish and deep/eldritch sea creatures   cap 14
 *   Butterfly & Critter Atrium moths and butterflies in the glass house + jars of
 *                              beetles and shore bugs                                    cap 24
 *   Relic Gallery             sunken relics on pedestals under glass                     cap 4
 *
 * Display space is intentionally below the catalogue size: 16 + 14 + 12 + 24 + 4 = 70 of the current 193 entries
 * (coastal 70, abyss 40, gallery 83 before the split). Donations past a wing's cap stay preserved in storage and MUST
 * be labelled "In storage", never "On display". `exhibitDonations` / `exhibitShown` / `exhibitStored` are the single
 * source of truth shared by the renderer (what is physically placed) and the UI (what each plaque says).
 */
export type ExhibitId = 'coastal' | 'abyss' | 'pelagic' | 'atrium' | 'gallery';
export type ExhibitWing = 'tanks' | 'atrium' | 'gallery';
export interface Exhibit {
  id: ExhibitId;
  name: string;
  blurb: string;
  wings: Array<'ichthyology' | 'entomology' | 'lithic'>;
  /** Which museum-UI wing summary this exhibit counts under. */
  wing: ExhibitWing;
  /** Where to stand to read the plaque, and how close you must be. */
  stand: { x: number; y: number };
  radius: number;
  /** How many specimens this exhibit has physical room for; donations beyond it stay catalogued in storage. */
  cap: number;
}

export const EXHIBITS: Exhibit[] = [
  { id: 'coastal', name: 'Grand Coastal Tank', blurb: 'Fog-banks of ordinary fish, schooling and patrolling. For now, ordinary.', wings: ['ichthyology'], wing: 'tanks', stand: { x: 4.7, y: 5.5 }, radius: 2.3, cap: 16 },
  { id: 'pelagic', name: 'Tidewater Pelagic Tank', blurb: 'Jelly bells, drifting rays and shore sea-creatures cruising the current past swaying kelp.', wings: ['ichthyology'], wing: 'tanks', stand: { x: 7, y: 8.4 }, radius: 2.0, cap: 12 },
  { id: 'abyss', name: 'Abyssal Tank', blurb: 'Horrors and deep-pool species. The glass is thicker on this side for a reason.', wings: ['ichthyology'], wing: 'tanks', stand: { x: 9.3, y: 5.5 }, radius: 2.3, cap: 14 },
  { id: 'atrium', name: 'Butterfly & Critter Atrium', blurb: 'Moths and butterflies flutter the length of the glass house; beetles and shore bugs sit in corked jars below.', wings: ['entomology'], wing: 'atrium', stand: { x: 7.6, y: 4.2 }, radius: 1.8, cap: 24 },
  { id: 'gallery', name: 'Relic Gallery', blurb: 'Sunken relics on pedestals under glass. The north wall watches them.', wings: ['lithic'], wing: 'gallery', stand: { x: 5.6, y: 4.3 }, radius: 1.5, cap: 4 },
];
export const EXHIBIT_BY_ID: Record<ExhibitId, Exhibit> = Object.fromEntries(EXHIBITS.map((e) => [e.id, e])) as Record<ExhibitId, Exhibit>;
export const EXHIBIT_IDS: ExhibitId[] = EXHIBITS.map((e) => e.id);
/** Total specimens that can be shown at once: 16 + 14 + 12 + 24 + 4 = 70. */
export const EXHIBIT_DISPLAY_CAP = EXHIBITS.reduce((total, e) => total + e.cap, 0);
/** Display capacity per museum-UI wing. */
export const WING_CAP: Record<ExhibitWing, number> = EXHIBITS.reduce(
  (acc, e) => ({ ...acc, [e.wing]: acc[e.wing] + e.cap }),
  { tanks: 0, atrium: 0, gallery: 0 } as Record<ExhibitWing, number>
);

/** Tank interiors (tile space). Walk-blocking tiles are derived from these in gameState. */
export const TANK_RECT = {
  coastal: { x0: 1.12, x1: 3.88, z0: 3.1, z1: 7.9 },
  abyss: { x0: 10.12, x1: 12.88, z0: 3.1, z1: 7.9 },
  pelagic: { x0: 5.2, x1: 8.8, z0: 5.1, z1: 7.7 },
} as const;
/** Butterfly & Critter Atrium glass house: wall-mounted along the north wall (tile space, y is its base height). */
export const ATRIUM_RECT = { x0: 4.2, x1: 9.8, y: 1.15, h: 1.1, z0: 2.04, z1: 2.84 } as const;
export const PEDESTAL_X = [5.5, 6.5, 7.5, 8.5];
export const PEDESTAL_Z = 3.5;

/** Which exhibit a donated item is displayed in. */
export function exhibitOf(itemId: string): ExhibitId {
  const it = ITEMS[itemId];
  if (!it || it.museumWing !== 'ichthyology') return it?.museumWing === 'entomology' ? 'atrium' : 'gallery';
  const def = FISH_BY_ID[itemId];
  if (isSea(itemId)) return it.rarity === 'eldritch' || SEA_DEEP_IDS.includes(itemId) ? 'abyss' : 'pelagic';
  return it.rarity === 'eldritch' || def?.horror || def?.zones.includes('abyss') ? 'abyss' : 'coastal';
}

/** Butterflies, moths and dragonfly-like critters flutter inside the atrium; everything else sits in a jar. */
export function isFlutteringCritter(itemId: string): boolean {
  const form = BUG_FORM[itemId];
  return form === 'moth' || form === 'dragon' || itemId === 'grave_moth';
}

/**
 * Donations that belong to one exhibit, in donation order, unique and with known item ids.
 * The first `cap` are physically on display; everything after is in storage.
 */
export function exhibitDonations(donations: readonly string[], id: ExhibitId): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const itemId of donations) {
    if (seen.has(itemId) || !ITEMS[itemId]?.museumWing || exhibitOf(itemId) !== id) continue;
    seen.add(itemId);
    out.push(itemId);
  }
  return out;
}

/** Specimens physically placed in the exhibit (the first `cap` donations). */
export function exhibitShown(donations: readonly string[], id: ExhibitId): string[] {
  return exhibitDonations(donations, id).slice(0, EXHIBIT_BY_ID[id].cap);
}

/** Specimens kept in storage because the exhibit is full. Never "On display". */
export function exhibitStored(donations: readonly string[], id: ExhibitId): string[] {
  return exhibitDonations(donations, id).slice(EXHIBIT_BY_ID[id].cap);
}

export interface ExhibitPopulation {
  donated: Record<ExhibitId, string[]>;
  shown: Record<ExhibitId, string[]>;
  stored: Record<ExhibitId, string[]>;
}

/** Full exhibit population for a donation list: what is displayed and what is held in storage. */
export function exhibitPopulation(donations: readonly string[]): ExhibitPopulation {
  const donated = {} as Record<ExhibitId, string[]>;
  const shown = {} as Record<ExhibitId, string[]>;
  const stored = {} as Record<ExhibitId, string[]>;
  for (const id of EXHIBIT_IDS) {
    donated[id] = exhibitDonations(donations, id);
    shown[id] = donated[id].slice(0, EXHIBIT_BY_ID[id].cap);
    stored[id] = donated[id].slice(EXHIBIT_BY_ID[id].cap);
  }
  return { donated, shown, stored };
}

/** Plaque label for a donated specimen at index `donatedIndex` in its exhibit's donation order. */
export function exhibitDisplayStatus(exhibit: Pick<Exhibit, 'cap'>, donatedIndex: number): 'In storage' | 'On display' {
  return donatedIndex >= exhibit.cap ? 'In storage' : 'On display';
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
