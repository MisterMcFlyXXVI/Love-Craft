import { NPCS } from './catalog';
import type { NpcDef, SaveState } from '../types';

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
}
export const defaultUnlocks = (legacy = false): UnlockSave => ({ legacy, sold: 0, clothesBought: 0, seen: [] });
export function normalizeUnlocks(raw: unknown, legacyDefault: boolean): UnlockSave {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<UnlockSave>;
  return {
    legacy: typeof r.legacy === 'boolean' ? r.legacy : legacyDefault,
    sold: Number.isFinite(r.sold) ? Math.max(0, Math.floor(r.sold as number)) : 0,
    clothesBought: Number.isFinite(r.clothesBought) ? Math.max(0, Math.floor(r.clothesBought as number)) : 0,
    seen: Array.isArray(r.seen) ? r.seen.filter((x): x is string => typeof x === 'string') : [],
  };
}

/** The slice of the save the gates read (kept narrow so `isVisitorHere` and the renderer can pass partial states). */
export type GateState = Partial<Pick<SaveState, 'unlocks' | 'donations' | 'manorTier' | 'bridgeUnlocked' | 'inclineUnlocked' | 'devotion' | 'records'>>;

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
const catches = (s: GateState): number => Object.keys(s.records ?? {}).length;

export function npcUnlocked(s: GateState, id: string): boolean {
  if (legacy(s)) return true;
  switch (id) {
    case 'gideon': return (s.manorTier ?? 0) >= 1;
    case 'vespera': return !!s.bridgeUnlocked || !!s.inclineUnlocked || (s.devotion ?? 0) >= 30;
    default: return true; // barnaby, mordecai, malakor
  }
}
export function visitorUnlocked(s: GateState, id: string): boolean {
  if (legacy(s)) return true;
  switch (id) {
    case 'pip_pym': case 'maren_selene': return true;
    case 'quillon': return pipFull(s);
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
  gideon: 'Moves in once you raise the Sanctum to the Salt-Timber Cottage.',
  vespera: 'Arrives when your Devotion reaches 30, or once you cross the bridge or incline.',
  quillon: "Visits once Wilbur & Whate's full shop is open.",
  marrow: 'Washes ashore after you open the bridge.',
  lamplighter: 'Walks the shore once your Devotion reaches 25 or the Sanctum is a Cottage.',
  vex: 'Pitches a tent after you have logged 4 catches.',
  orin: 'Rows in after you have logged 6 catches.',
  salt_draper: 'Sets up loom once the Sanctum is a Cottage.',
  wisp: 'Drifts in once the Sanctum is a Gothic Manor.',
};

/** Where Armitage stands while the Reliquary is still a tent, and where the Atelier plot is. */
export const TENT_SPOT = { x: 22.5, z: 11.9 };
export const ATELIER_POS = { tx: 9, ty: 15 };
export const ATELIER_SPOT = { x: 9.5, z: 16.7 };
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
  mark('pip', "Wilbur & Whate's full shop is open: furniture, finishes and saplings.", pipFull(st));
  mark('atelier', "The Stitch-Sisters have built their Atelier by the plaza. They keep shop here every day now.", atelierBuilt(st));
  for (const n of NPCS) if (n.id === 'gideon' || n.id === 'vespera') mark(`npc:${n.id}`, `${n.name} has moved into the Hollow.`, npcUnlocked(st, n.id));
  return out;
}
