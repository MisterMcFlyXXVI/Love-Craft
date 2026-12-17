import type { ItemDef } from '../types';

/**
 * Pass 11: Teeth are scaled to feel like Animal Crossing Bells. The data tables elsewhere in the repo were written in the
 * old, tiny units (a driftwood was 4 Teeth); this module converts them in ONE place so nothing is retuned by hand twice:
 *
 *  - `rescaleItemValues()` re-prices every catalogue item by category / rarity into ACNH-like bands (see BANDS).
 *  - `shopPrice(old)` converts a legacy shop price / reward / cost (x24, rounded to a "nice" number).
 *  - Milestone costs (Cottage, Manor, Incline, Grotto seal, blueprints) are set directly in `COSTS`.
 *  - Saves older than v10 have their Teeth balance multiplied by `TEETH_MIGRATION_X` on load (see gameState.loadState).
 */
export const START_TEETH = 500;
/** Legacy shop prices / rewards / crafted-goods values were multiplied by this. */
export const SHOP_X = 24;
/**
 * v9 -> v10: a migrating save's Teeth balance is multiplied by this. 100x puts an old 30-Teeth wallet at 3,000 (6x a fresh
 * start) and a mid-game 500-Teeth wallet at 50,000, i.e. about half a Cottage, so earned progress carries over without
 * handing out the new big-ticket milestones for free.
 */
export const TEETH_MIGRATION_X = 100;

export const COSTS = {
  cottage: 98_000,
  manor: 248_000,
  incline: 48_000,
  grottoSeal: 150_000,
  bpVault: 2_500,
  bpWhisperNet: 5_500,
  bpVoidAxe: 8_000,
  tithe: 2_000,
  gramophone: 2_400,
  plantSapling: 400,
} as const;

/** Thousands separators everywhere Teeth are shown. */
export const fmtT = (n: number): string => Math.round(n).toLocaleString('en-US');

/** Round to a friendly number: nearest 10 below 1,000, 50 below 10,000, 100 above. */
export function nice(n: number): number {
  if (n < 100) return Math.max(0, Math.round(n / 5) * 5);
  if (n < 1000) return Math.round(n / 10) * 10;
  if (n < 10000) return Math.round(n / 50) * 50;
  return Math.round(n / 100) * 100;
}
/** Legacy (pre-Pass-11) price or reward -> new Teeth. */
export const shopPrice = (old: number): number => (old <= 0 ? 0 : nice(old * SHOP_X));

type Band = [number, number];
const BANDS: Record<string, Band> = {
  'forage/*': [50, 150],
  'material/common': [50, 150], 'material/uncommon': [150, 400], 'material/eldritch': [400, 1200],
  'bug/common': [150, 400], 'bug/uncommon': [600, 1800], 'bug/eldritch': [2500, 15000],
  'fish/common': [150, 400], 'fish/uncommon': [600, 1800], 'fish/eldritch': [2500, 15000],
  'relic/uncommon': [400, 900], 'relic/eldritch': [900, 4000],
};

const groupKey = (it: ItemDef): string => (it.category === 'forage' ? 'forage/*' : `${it.category}/${it.rarity}`);
const isPiece = (it: ItemDef): boolean => it.id.startsWith('piece_');

let done = false;
/**
 * Pass 1 (before trophies are generated, which price themselves from species values): base goods by band.
 * Items inside a band are placed by where their old value sat between the band's old min and max.
 */
export function rescaleBaseValues(items: Record<string, ItemDef>): void {
  if (done) return;
  const groups: Record<string, ItemDef[]> = {};
  for (const it of Object.values(items)) {
    if (isPiece(it) || it.category === 'crafted' || it.category === 'tool') continue;
    (groups[groupKey(it)] ??= []).push(it);
  }
  for (const [key, list] of Object.entries(groups)) {
    const band = BANDS[key];
    if (!band) { for (const it of list) it.valueTeeth = shopPrice(it.valueTeeth); continue; }
    const lo = Math.min(...list.map((i) => i.valueTeeth)), hi = Math.max(...list.map((i) => i.valueTeeth));
    for (const it of list) {
      const t = hi > lo ? (it.valueTeeth - lo) / (hi - lo) : 0;
      it.valueTeeth = nice(band[0] + t * (band[1] - band[0]));
    }
  }
}
/** Pass 2: crafted goods, tools (rods), art pieces. Generated trophies already price from the new species values and are skipped. */
export function rescaleCraftedValues(items: Record<string, ItemDef>): void {
  if (done) return;
  done = true;
  for (const it of Object.values(items)) {
    if (it.trophyOf) continue;
    if (it.category === 'crafted' || it.category === 'tool' || isPiece(it)) it.valueTeeth = shopPrice(it.valueTeeth);
  }
}

/** Pass 11: total items the Sanctum Storage chest holds (any mix of kinds). */
export const STORAGE_CAP = 3_000;
