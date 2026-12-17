import { NPCS } from './catalog';
import type { NpcDef, SaveState } from '../types';
import { LAYOUT, OVERLOOK, PLOT_SITES, PlotId } from './worldMap';

/**
 * Pass 12: ACNH-style staggered unlocks. A new game starts quiet: Zadok, Armitage's field table and Obediah Marsh. Everyone else
 * moves in as you grow. Pure functions of the save; saves from before v11 are grandfathered (`legacy`) so nothing they
 * already had is taken away.
 */
export interface UnlockSave {
  /** Pre-v11 saves: every gate is open and every building stands. */
  legacy: boolean;
  /** Teeth earned at Wilbur & Whate's counter (opens the full shop). */
  sold: number;
  /** Garments bought from the Stitch-Sisters (with Sanctum tier I, builds the Atelier). */
  clothesBought: number;
  /** Milestones already announced (so each toast fires once). */
  seen: string[];
  /** v12: the wild orchard groves have been planted (once). */
  groves: boolean;
}
export const defaultUnlocks = (legacy = false): UnlockSave => ({ legacy, sold: 0, clothesBought: 0, seen: [], groves: false });
export function normalizeUnlocks(raw: unknown, legacyDefault: boolean): UnlockSave {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<UnlockSave>;
  return {
    legacy: typeof r.legacy === 'boolean' ? r.legacy : legacyDefault,
    sold: Number.isFinite(r.sold) ? Math.max(0, Math.floor(r.sold as number)) : 0,
    clothesBought: Number.isFinite(r.clothesBought) ? Math.max(0, Math.floor(r.clothesBought as number)) : 0,
    groves: r.groves === true,
    seen: Array.isArray(r.seen) ? r.seen.filter((x): x is string => typeof x === 'string') : [],
  };
}

/** The slice of the save the gates read (kept narrow so `isVisitorHere` and the renderer can pass partial states). */
export type GateState = Partial<Pick<SaveState, 'unlocks' | 'donations' | 'manorTier' | 'bridgeUnlocked' | 'inclineUnlocked' | 'devotion' | 'records' | 'nodeDay'>>;

export const RELIQUARY_FIELD_AT = 5;    // unique donations that establish the field post
export const RELIQUARY_BUILDING_AT = 15; // total donations that raise the building
export const PIP_FULL_SOLD = 2_500;
export const ATELIER_CLOTHES = 5;

const legacy = (s: GateState): boolean => !!s.unlocks?.legacy;
export const donated = (s: GateState): number => new Set(s.donations ?? []).size;
/** 0 = small tent and field table, 1 = established field post, 2 = the permanent Reliquary. */
export function reliquaryStage(s: GateState): 0 | 1 | 2 {
  if (legacy(s)) return 2;
  const n = donated(s);
  return n >= RELIQUARY_BUILDING_AT ? 2 : n >= RELIQUARY_FIELD_AT ? 1 : 0;
}
export const pipFull = (s: GateState): boolean => legacy(s) || (s.unlocks?.sold ?? 0) >= PIP_FULL_SOLD || (s.manorTier ?? 0) >= 1;
/** True only once the Atelier plot is actually built (grandfathered saves keep the old visiting stall). */
export const atelierBuilt = (s: GateState): boolean => !legacy(s) && (s.manorTier ?? 0) >= 1 && (s.unlocks?.clothesBought ?? 0) >= ATELIER_CLOTHES;
/** Pass 14: patches of overgrowth (weeds, branch piles, boulders) cleared by hand. Each is permanent, so this only ever grows. */
export const clearedCount = (s: GateState): number => { let n = 0; for (const k in s.nodeDay ?? {}) if (k.startsWith('weed_') || k.startsWith('branch_') || k.startsWith('boulder_')) n++; return n; };
export const PLOT_CLEARED: Record<PlotId, number> = { town_hall: 6, home_zadok: 8, store: 12, home_keziah: 16, home_lavinia: 20 };
export const ARMITAGE_CLEARED = 4, MAREN_CLEARED = 10;
/** Fresh games start as overgrown ruins; clearing land (plus a few story gates) restores each plot. Old saves have them all. */
export function plotBuilt(s: GateState, id: PlotId): boolean {
  if (legacy(s)) return true;
  const c = clearedCount(s);
  if (c < PLOT_CLEARED[id]) return false;
  switch (id) {
    case 'home_keziah': return !!s.bridgeUnlocked || !!s.inclineUnlocked || (s.devotion ?? 0) >= 30;
    case 'home_lavinia': return (s.manorTier ?? 0) >= 1;
    default: return true;
  }
}
/** Home tile an NPC is posted at on the island (null = keep the catalogue tile). Obediah always holds the overlook. */
export function homeTile(s: GateState, id: string): { tx: number; ty: number } | null {
  if (id === 'malakor') return { tx: Math.floor(OVERLOOK.x), ty: Math.floor(OVERLOOK.z) };
  if (legacy(s)) return null;
  const plot = id === 'barnaby' ? 'home_zadok' : id === 'vespera' ? 'home_keziah' : id === 'gideon' ? 'home_lavinia' : null;
  const site = plot ? PLOT_SITES.find((p) => p.id === plot) : null;
  return site ? { tx: Math.floor(site.post.x), ty: Math.floor(site.post.z) } : null;
}
const catches = (s: GateState): number => Object.keys(s.records ?? {}).length;

export function npcUnlocked(s: GateState, id: string): boolean {
  if (legacy(s)) return true;
  switch (id) {
    case 'gideon': return plotBuilt(s, 'home_lavinia');
    case 'vespera': return plotBuilt(s, 'home_keziah');
    case 'barnaby': return plotBuilt(s, 'home_zadok');
    case 'mordecai': return clearedCount(s) >= ARMITAGE_CLEARED;
    default: return true; // malakor: the town head is the one soul here at the start
  }
}
export function visitorUnlocked(s: GateState, id: string): boolean {
  if (legacy(s)) return true;
  switch (id) {
    case 'pip_pym': return plotBuilt(s, 'store');
    case 'maren_selene': return clearedCount(s) >= MAREN_CLEARED;
    case 'quillon': return pipFull(s) && plotBuilt(s, 'store');
    case 'marrow': return !!s.bridgeUnlocked;
    case 'lamplighter': return (s.devotion ?? 0) >= 25 || (s.manorTier ?? 0) >= 1;
    case 'vex': return catches(s) >= 4;
    case 'orin': return catches(s) >= 6;
    case 'salt_draper': return (s.manorTier ?? 0) >= 1;
    case 'wisp': return (s.manorTier ?? 0) >= 2;
    default: return true;
  }
}
/** Short, player-facing text for each gate (Ledger + toasts). */
export const GATE_HINT: Record<string, string> = {
  gideon: "Moves into the restored Lodging once the Sanctum is a Cottage and 20 patches are cleared.",
  vespera: 'Takes the Lookout once 16 patches are cleared and your Devotion reaches 30 (or you cross the bridge or incline).',
  barnaby: "Moves into the restored Cottage once you have cleared 8 patches of overgrowth.",
  mordecai: 'Pitches a field table once you have cleared 4 patches of overgrowth.',
  pip_pym: "Open the store: clear 12 patches of overgrowth so Wilbur & Whate can unpack.",
  maren_selene: 'Row ashore once 10 patches of overgrowth are cleared.',
  quillon: "Visits once Wilbur & Whate's full shop is open.",
  marrow: 'Washes ashore after you open the bridge.',
  lamplighter: 'Walks the shore once your Devotion reaches 25 or the Sanctum is a Cottage.',
  vex: 'Pitches a tent after you have logged 4 catches.',
  orin: 'Rows in after you have logged 6 catches.',
  salt_draper: 'Sets up loom once the Sanctum is a Cottage.',
  wisp: 'Drifts in once the Sanctum is a Gothic Manor.',
};

/** Where Armitage stands while the Reliquary is still a tent, and where the Atelier plot is. */
export const TENT_SPOT = { x: LAYOUT.reliquary.tx + 1.5, z: LAYOUT.reliquary.ty - 0.1 };
export const ATELIER_POS = { tx: LAYOUT.atelier.tx, ty: LAYOUT.atelier.ty };
export const ATELIER_SPOT = { x: LAYOUT.atelier.tx + 0.5, z: LAYOUT.atelier.ty + 1.7 };
/** Armitage works out of the field table until the Reliquary building stands. */
export const npcHome = (s: GateState, def: NpcDef): NpcDef['homeLocation'] => (def.id === 'mordecai' && reliquaryStage(s) < 2 ? 'peninsula' : def.homeLocation);
export const villagersActive = (s: GateState): NpcDef[] => NPCS.filter((n) => npcUnlocked(s, n.id));

/** Milestones newly reached since the last check: returns toast lines and records them in `unlocks.seen`. */
export function newMilestones(st: SaveState): string[] {
  const out: string[] = [];
  const mark = (key: string, line: string, on: boolean): void => {
    if (!on || st.unlocks.seen.includes(key)) return;
    st.unlocks.seen.push(key);
    if (!st.unlocks.legacy) out.push(line);
  };
  const rs = reliquaryStage(st);
  mark('reli1', "Armitage pitches a proper field post: striped canvas, lanterns and a banner. Keep donating: 15 specimens raise the Reliquary itself.", rs >= 1);
  mark('reli2', 'The Reliquary is raised! Armitage moves into the new building.', rs >= 2);
  const plotLines: Array<[PlotId, string]> = [
    ['town_hall', 'The Town Hall is restored! Obediah has a roof over the ledger again.'], ['home_zadok', "Zadok's Cottage is swept out and lived in again."],
    ['store', "The store is open: Wilbur & Whate have unpacked their wares."], ['home_keziah', "Keziah has taken the Lookout under the Mid-Ledge."], ['home_lavinia', 'Lavinia has moved into her Lodging by the road.'],
  ];
  for (const [pid, line] of plotLines) mark(`plot:${pid}`, line, plotBuilt(st, pid));
  const cl = clearedCount(st);
  mark('clear1', 'You clear your first patch of overgrowth. The island exhales.', cl >= 1);
  mark('armitage', 'A field table appears near the plaza: Curator Armitage has come to catalogue what you find.', cl >= ARMITAGE_CLEARED);
  mark('maren', 'A rowboat noses in: Asenath & Waite are open for business.', cl >= MAREN_CLEARED);
  mark('pip', "Wilbur & Whate's full shop is open: furniture, finishes and saplings.", pipFull(st));
  mark('atelier', "The Stitch-Sisters have built their Atelier by the plaza. They keep shop here every day now.", atelierBuilt(st));
  return out;
}
