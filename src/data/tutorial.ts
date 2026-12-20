import type { SaveState, TutorialSave } from '../types';

/**
 * First-Tide onboarding arc (Pass 22): a short, skippable four-beat questline that starts after the
 * Arrival Passport creator. It is tracked in the existing v13 `tutorial` save block, so no save
 * version bump is needed; missing blocks and pre-First-Tide (Pass 20) blocks normalize to the hidden,
 * completed legacy state so old v13 saves and their raw backups stay untouched.
 */
export const FIRST_TIDE_ARC = 'first-tide';
export const FIRST_TIDE_STEPS = 4;
export const FORAGE_GOAL = 2;

export const defaultTutorial = (): TutorialSave => ({
  arc: FIRST_TIDE_ARC,
  introSeen: false,
  skipped: false,
  step: 0,
  met: false,
  gear: false,
  foraged: 0,
  earned: false,
  wheel: false,
  caught: false,
});

/** Existing v13 saves, completed saves and debug staging: intro seen and the guide hidden. */
export const legacyTutorial = (): TutorialSave => ({
  arc: FIRST_TIDE_ARC,
  introSeen: true,
  skipped: true,
  step: FIRST_TIDE_STEPS,
  met: true,
  gear: true,
  foraged: FORAGE_GOAL,
  earned: true,
  wheel: true,
  caught: true,
});

/** Sanitize the `tutorial` save block. Missing, malformed or old Shoreline Guide blocks become the hidden legacy state. */
export function normalizeTutorial(raw: unknown): TutorialSave {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return legacyTutorial();
  const r = raw as Partial<TutorialSave>;
  if (r.arc !== FIRST_TIDE_ARC) return legacyTutorial();
  const int = (v: unknown, lo: number, hi: number, d: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : d;
  return {
    arc: FIRST_TIDE_ARC,
    introSeen: typeof r.introSeen === 'boolean' ? r.introSeen : true,
    skipped: typeof r.skipped === 'boolean' ? r.skipped : false,
    step: int(r.step, 0, FIRST_TIDE_STEPS, 0),
    met: r.met === true,
    gear: r.gear === true,
    foraged: int(r.foraged, 0, FORAGE_GOAL, 0),
    earned: r.earned === true,
    wheel: r.wheel === true,
    caught: r.caught === true,
  };
}

export const tutorialVisible = (t: Pick<TutorialSave, 'introSeen' | 'skipped' | 'step'>): boolean =>
  t.introSeen && !t.skipped && t.step < FIRST_TIDE_STEPS;

/** Advance through any beats whose conditions are already met. Returns true when the step moved. */
export function settleTutorial(t: TutorialSave): boolean {
  let moved = false;
  while (t.step < FIRST_TIDE_STEPS) {
    const ready =
      t.step === 0 ? t.met :
      t.step === 1 ? t.gear :
      t.step === 2 ? t.foraged >= FORAGE_GOAL && t.earned :
      t.wheel && t.caught;
    if (!ready) break;
    t.step += 1;
    moved = true;
  }
  return moved;
}

const open = (t: TutorialSave): boolean => t.introSeen && !t.skipped && t.step < FIRST_TIDE_STEPS;

/** Talked to Obediah Marsh at his post. */
export function tutorialNoteMeetObediah(t: TutorialSave): boolean {
  if (!open(t) || t.met) return false;
  t.met = true;
  settleTutorial(t);
  return true;
}

/** Placed or stowed starter gear, or opened the Sanctum Storage chest (E / ACT flow). */
export function tutorialNoteGear(t: TutorialSave): boolean {
  if (!open(t) || t.gear) return false;
  t.gear = true;
  settleTutorial(t);
  return true;
}

/** Picked or harvested forage / fruit (n units). */
export function tutorialNoteForage(t: TutorialSave, n = 1): boolean {
  if (!open(t) || t.foraged >= FORAGE_GOAL) return false;
  t.foraged = Math.min(FORAGE_GOAL, t.foraged + Math.max(1, Math.floor(n)));
  settleTutorial(t);
  return true;
}

/** Earned the first Teeth from a sale or tithe. Donations pay Pearls, not Teeth, so they do not count here. */
export function tutorialNoteEarned(t: TutorialSave): boolean {
  if (!open(t) || t.earned) return false;
  t.earned = true;
  settleTutorial(t);
  return true;
}

/** Opened the radial tool wheel (Q / Tab / tool chip). */
export function tutorialNoteWheel(t: TutorialSave): boolean {
  if (!open(t) || t.wheel) return false;
  t.wheel = true;
  settleTutorial(t);
  return true;
}

/** Landed a catch with the rod or net. */
export function tutorialNoteCatch(t: TutorialSave): boolean {
  if (!open(t) || t.caught) return false;
  t.caught = true;
  settleTutorial(t);
  return true;
}

/** Skip / Dismiss the guide. The intro stays replayable from the Ledger. */
export function dismissTutorial(t: TutorialSave): void {
  t.skipped = true;
}

/** Restart the First-Tide arc from beat one (Ledger action). */
export function restartTutorial(t: TutorialSave): void {
  t.arc = FIRST_TIDE_ARC;
  t.introSeen = true;
  t.skipped = false;
  t.step = 0;
  t.met = false;
  t.gear = false;
  t.foraged = 0;
  t.earned = false;
  t.wheel = false;
  t.caught = false;
}

/** Obediah Marsh's opening speech while First-Tide is active (paginated by the dialogue box). Null once hidden or done. */
export function firstTideObediahGreeting(st: Pick<SaveState, 'tutorial'>): string | null {
  const t = st.tutorial;
  if (!tutorialVisible(t)) return null;
  if (t.step === 0) return 'Ah, Groundskeeper! Obediah Marsh, broker of leases. Welcome to Drowned Hollow. Your lease is brief. Mostly blank. Settle in, gather a little, and show me a catch.';
  if (t.step === 1) return 'Now make the place yours. Place your Sunken Lantern or a sapling from the Satchel (I), or tidy up at the Storage chest in your Sanctum.';
  if (t.step === 2) return 'Good. Pick or harvest two things, then sell them at Wilbur & Whate or tithe them from your Satchel. Every first Teeth counts.';
  return 'One thing left: open the tool wheel (Q), take Rod or Net, and land a catch. Curator Armitage will want to see it at the Reliquary.';
}

export interface TutorialCheck {
  label: string;
  done: boolean;
}
export interface TutorialView {
  step: number;
  total: number;
  kicker: string;
  title: string;
  goal: string;
  checks: TutorialCheck[];
  actionLabel: string;
}

/** Compact HUD / Ledger view for the active First-Tide beat, or null when hidden, skipped or complete. */
export function tutorialView(st: Pick<SaveState, 'tutorial'>): TutorialView | null {
  const t = st.tutorial;
  if (!tutorialVisible(t)) return null;
  const base = { step: t.step, total: FIRST_TIDE_STEPS, kicker: 'First-Tide', actionLabel: 'Skip' };
  if (t.step === 0) {
    return {
      ...base,
      title: 'Meet Obediah Marsh',
      goal: 'Talk to Obediah Marsh at the plaza overlook (E / ACT). Follow the camera.',
      checks: [{ label: 'Met Obediah Marsh', done: t.met }],
    };
  }
  if (t.step === 1) {
    return {
      ...base,
      title: 'Storage & Starter Gear',
      goal: 'Place your Sunken Lantern or a sapling from the Satchel (I), or open the Storage chest in your Sanctum.',
      checks: [{ label: 'Gear placed, stowed or stored', done: t.gear }],
    };
  }
  if (t.step === 2) {
    return {
      ...base,
      title: 'Gather & Sell',
      goal: 'Pick up or harvest 2 forage or fruit, then sell them or tithe from the Satchel for your first Teeth.',
      checks: [
        { label: `Forage or fruit ${Math.min(FORAGE_GOAL, t.foraged)}/${FORAGE_GOAL}`, done: t.foraged >= FORAGE_GOAL },
        { label: 'First Teeth earned', done: t.earned },
      ],
    };
  }
  return {
    ...base,
    title: 'First Specimen',
    goal: 'Open the tool wheel (Q), equip Rod or Net, and land a catch. Curator Armitage awaits at the Reliquary.',
    checks: [
      { label: 'Tool wheel opened', done: t.wheel },
      { label: 'Catch landed', done: t.caught },
    ],
  };
}

export const FIRST_TIDE_DONE_TOAST = 'First-Tide complete. Curator Armitage will want to see that catch at the Reliquary.';
