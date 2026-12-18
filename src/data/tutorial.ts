import { COSTS, fmtT } from './economy';
import type { SaveState, TutorialSave } from '../types';

/**
 * Arrival Intro & Guided Tutorial pass: a light, skippable onboarding questline persisted in the v13 save.
 * The intro is shown once on a new game; the four-step Shoreline Guide tracks the first fetch, first tool craft/dig-or-chop,
 * first catch + exchange (tithe / sale / donation), then points at the next horizons without locking free exploration.
 * No save version bump: existing v13 saves have no `tutorial` block and normalize to the hidden, completed state.
 */
export const FETCH_GOAL = 3;
export const STARTER_WASHUPS: readonly string[] = ['driftwood', 'sea_glass', 'whalebone'];
export const STARTER_TOOLS: readonly string[] = ['driftwood_shovel', 'driftwood_axe'];

export const defaultTutorial = (): TutorialSave => ({
  introSeen: false,
  skipped: false,
  step: 0,
  fetched: 0,
  satchel: false,
  crafted: false,
  toolUsed: false,
  caught: false,
  exchanged: false,
});

/** Existing v13 saves (and debug staging) start with the intro seen and the guide dismissed. */
export const legacyTutorial = (): TutorialSave => ({
  introSeen: true,
  skipped: true,
  step: 3,
  fetched: FETCH_GOAL,
  satchel: true,
  crafted: true,
  toolUsed: true,
  caught: true,
  exchanged: true,
});

/** Sanitize the `tutorial` save block. Missing or malformed data falls back to the hidden legacy state. */
export function normalizeTutorial(raw: unknown): TutorialSave {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return legacyTutorial();
  const r = raw as Partial<TutorialSave>;
  const int = (v: unknown, lo: number, hi: number, d: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : d;
  return {
    introSeen: typeof r.introSeen === 'boolean' ? r.introSeen : true,
    skipped: typeof r.skipped === 'boolean' ? r.skipped : false,
    step: int(r.step, 0, 3, 0),
    fetched: int(r.fetched, 0, FETCH_GOAL, 0),
    satchel: r.satchel === true,
    crafted: r.crafted === true,
    toolUsed: r.toolUsed === true,
    caught: r.caught === true,
    exchanged: r.exchanged === true,
  };
}

export const tutorialVisible = (t: Pick<TutorialSave, 'introSeen' | 'skipped'>): boolean => t.introSeen && !t.skipped;

/** Advance through any steps whose conditions are already met. Returns true when the step moved. */
export function settleTutorial(t: TutorialSave): boolean {
  let moved = false;
  while (t.step <= 2) {
    const ready =
      t.step === 0 ? t.fetched >= FETCH_GOAL && t.satchel :
      t.step === 1 ? t.crafted && t.toolUsed :
      t.caught && t.exchanged;
    if (!ready) break;
    t.step += 1;
    moved = true;
  }
  return moved;
}

const open = (t: TutorialSave): boolean => t.introSeen && !t.skipped;

/** Hand-picked shore wash-up of driftwood / sea glass / whalebone. */
export function tutorialNotePickup(t: TutorialSave, itemId: string): boolean {
  if (!open(t) || t.step !== 0 || t.fetched >= FETCH_GOAL || !STARTER_WASHUPS.includes(itemId)) return false;
  t.fetched += 1;
  settleTutorial(t);
  return true;
}

/** Opened the Satchel (inventory modal). */
export function tutorialNoteSatchel(t: TutorialSave): boolean {
  if (!open(t) || t.step !== 0 || t.satchel) return false;
  t.satchel = true;
  settleTutorial(t);
  return true;
}

/** Crafted the starter Driftwood Spade or Driftwood Hatchet (zero-Devotion recipes) at the Workbench. */
export function tutorialNoteCraft(t: TutorialSave, resultId: string): boolean {
  if (!open(t) || t.step > 1 || t.crafted || !STARTER_TOOLS.includes(resultId)) return false;
  t.crafted = true;
  settleTutorial(t);
  return true;
}

/** Performed a dig or chop action (a completed dig node, or a felled pine). */
export function tutorialNoteToolUse(t: TutorialSave, kind: 'dig' | 'chop'): boolean {
  if (!open(t) || t.step > 1 || t.toolUsed) return false;
  if (kind !== 'dig' && kind !== 'chop') return false;
  t.toolUsed = true;
  settleTutorial(t);
  return true;
}

/** Landed a catch with the rod or net. */
export function tutorialNoteCatch(t: TutorialSave): boolean {
  if (!open(t) || t.step > 2 || t.caught) return false;
  t.caught = true;
  settleTutorial(t);
  return true;
}

/** Earned Teeth/Pearls from a tithe or sale, or donated to the Reliquary. */
export function tutorialNoteExchange(t: TutorialSave): boolean {
  if (!open(t) || t.step > 2 || t.exchanged) return false;
  t.exchanged = true;
  settleTutorial(t);
  return true;
}

/** Skip / Dismiss the guide. The intro hook stays in the Ledger. */
export function dismissTutorial(t: TutorialSave): void {
  t.skipped = true;
}

/** Put the guide back to step one (the Ledger action for a dismissed guide). */
export function restartTutorial(t: TutorialSave): void {
  t.introSeen = true;
  t.skipped = false;
  t.step = 0;
  t.fetched = 0;
  t.satchel = false;
  t.crafted = false;
  t.toolUsed = false;
  t.caught = false;
  t.exchanged = false;
}

export interface TutorialCheck {
  label: string;
  done: boolean;
}
export interface TutorialHorizon {
  title: string;
  text: string;
}
export interface TutorialView {
  step: number;
  total: number;
  kicker: string;
  title: string;
  goal: string;
  checks: TutorialCheck[];
  horizon: TutorialHorizon[];
  actionLabel: string;
}

/** Everything the HUD plume needs for the current step, or null when the guide is hidden. */
export function tutorialView(st: Pick<SaveState, 'tutorial'>): TutorialView | null {
  const t = st.tutorial;
  if (!tutorialVisible(t)) return null;
  const base = { step: Math.min(3, t.step), total: 4, kicker: 'Shoreline Guide', horizon: [] as TutorialHorizon[] };
  if (t.step === 0) {
    return {
      ...base,
      title: 'Shore Fetch',
      goal: 'Gather driftwood, sea glass or whalebone from tide-line wash-ups with Hand, then open your Satchel (I).',
      checks: [
        { label: `Wash-ups gathered ${Math.min(FETCH_GOAL, t.fetched)}/${FETCH_GOAL}`, done: t.fetched >= FETCH_GOAL },
        { label: 'Satchel opened', done: t.satchel },
      ],
      actionLabel: 'Skip',
    };
  }
  if (t.step === 1) {
    return {
      ...base,
      title: 'First Tool Craft',
      goal: 'Craft a Driftwood Spade or Hatchet at the Workbench (C) — no Devotion needed — then dig a mound or chop a pine.',
      checks: [
        { label: 'Starter tool crafted', done: t.crafted },
        { label: 'One dig or chop done', done: t.toolUsed },
      ],
      actionLabel: 'Skip',
    };
  }
  if (t.step === 2) {
    return {
      ...base,
      title: 'First Catch & Exchange',
      goal: 'Land a catch with Rod I or Net I, then tithe from the Satchel, sell at Wilbur & Whate, or donate to the Reliquary.',
      checks: [
        { label: 'Catch landed', done: t.caught },
        { label: 'Tithe, sale or donation', done: t.exchanged },
      ],
      actionLabel: 'Skip',
    };
  }
  return {
    ...base,
    title: 'Next Horizons',
    goal: 'The shore is yours. Follow these threads at your own pace.',
    checks: [],
    horizon: [
      { title: 'Broken Bridge → Area 2', text: 'Repair it for 2 Pearls through Broker Obediah Marsh, then cross.' },
      { title: 'First Manor milestone', text: `Salt-Timber Cottage: ${fmtT(COSTS.cottage)} Teeth to Obediah opens Study & Kitchen.` },
      { title: 'Daily errands', text: 'Village Ledger (L): requests, visitors, projects and tide.' },
    ],
    actionLabel: 'Dismiss',
  };
}
