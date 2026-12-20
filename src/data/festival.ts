/**
 * Pass B: the Drowned Lantern Festival.
 *
 * A pure, deterministic schedule (no save state needed to know when it runs):
 *  - Evening window: 17:30-23:30 local island time.
 *  - High-tide window: any evening whose tide is high enough (`tideHeightAt >= FESTIVAL_TIDE_MIN`).
 *  - Seasonal anchor: the last evening of each 7-day season (season day 7) always hosts one, so the festival
 *    returns every week of real time even if the tide never lines up.
 *  - Calendar anchor: the evening of the 1st and of the last day of each real calendar month always hosts one.
 *
 * The debug hook (`&festival=1|0`, `festivalDebug.force`) is runtime-only: it is never saved, and a forced
 * festival never grants the keepsake or touches `SaveState.festival`.
 *
 * `SaveState.festival` (`FestivalSave`) records the festival nights that already paid out the keepsake. The save
 * stays v13; a missing or malformed block normalizes to `{ claimed: [] }`.
 */
import { gameNowMs } from '../state/clock';
import { tideHeightAt } from './weather';
import { clamp01, dreadLookAt, type Rgb } from './dreadLook';

export const DROWNED_LANTERN_FESTIVAL = 'Drowned Lantern Festival';
/** Evening window in minutes of day: 17:30 until 23:30. */
export const FESTIVAL_EVENING_START = 1050;
export const FESTIVAL_EVENING_END = 1410;
/** Minimum tide height (0..1) that lights the festival on an ordinary evening. */
export const FESTIVAL_TIDE_MIN = 0.62;
/** Last day of each 7-day season (see DAYS_PER_SEASON in fishCatalog.ts). */
export const FESTIVAL_SEASON_DAY = 7;
/** Commemorative keepsake item id (see data/craftCatalog.ts). */
export const FESTIVAL_KEEPSAKE = 'festival_lantern';
/** RecipeDef.event tag for recipes that only work while the festival runs. */
export const FESTIVAL_RECIPE_EVENT = 'drowned-lantern-festival';
/** How many festival nights the save remembers (oldest drop off). */
export const FESTIVAL_CLAIM_MAX = 40;

export type FestivalReason = 'tide' | 'season' | 'calendar' | 'debug';

export interface FestivalInfo {
  active: boolean;
  reason: FestivalReason | null;
  /** Inside the 17:30-23:30 evening window. */
  evening: boolean;
  /** A seasonal or calendar anchor night (always hosts a festival in the evening). */
  anchor: boolean;
  /** Tide height is at or above FESTIVAL_TIDE_MIN right now. */
  tideHigh: boolean;
  /** 1..7 within the current season. */
  seasonDay: number;
  /** Unique key of the active festival night (`d<day>`), or '' when inactive. */
  key: string;
}

export interface FestivalNext {
  day: number;
  minute: number;
  /** Minutes from now until that evening window opens. */
  inMin: number;
  reason: 'tide' | 'season' | 'calendar';
}

/** Pass B save block (stays inside save v13). */
export interface FestivalSave {
  /** Keys (`d<day>`) of festival nights that already granted the keepsake. */
  claimed: string[];
}

/** Runtime-only debug override (`&festival=1|0`): never saved. */
export const festivalDebug: { force: boolean | null } = { force: null };

export const defaultFestival = (): FestivalSave => ({ claimed: [] });

/** Repair an old or malformed festival block: only `d<number>` keys survive, de-duplicated and bounded. */
export function normalizeFestival(raw: unknown): FestivalSave {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Partial<FestivalSave>) : {};
  const claimed = Array.isArray(r.claimed)
    ? r.claimed.filter((x): x is string => typeof x === 'string' && /^d\d+$/.test(x))
    : [];
  return { claimed: [...new Set(claimed)].slice(-FESTIVAL_CLAIM_MAX) };
}

export function isFestivalEvening(minute: number): boolean {
  const m = ((minute % 1440) + 1440) % 1440;
  return m >= FESTIVAL_EVENING_START && m < FESTIVAL_EVENING_END;
}

/** 1-based day within the current 7-day season. */
export function seasonDayOf(day: number): number {
  return ((Math.max(1, Math.floor(day)) - 1) % FESTIVAL_SEASON_DAY) + 1;
}

/** Real-calendar anchor: the 1st or the last day of the local month. */
export function calendarAnchor(ms: number): boolean {
  const d = new Date(ms);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return d.getDate() === 1 || d.getDate() === last;
}

/** Is the Drowned Lantern Festival running right now? Pure apart from the runtime debug override. */
export function festivalAt(day: number, minute: number, ms: number = gameNowMs()): FestivalInfo {
  const m = ((minute % 1440) + 1440) % 1440;
  const evening = isFestivalEvening(m);
  const seasonDay = seasonDayOf(day);
  const tideHigh = tideHeightAt(day, m) >= FESTIVAL_TIDE_MIN;
  const seasonAnchor = seasonDay === FESTIVAL_SEASON_DAY;
  const calAnchor = calendarAnchor(ms);
  const anchor = seasonAnchor || calAnchor;
  const base = { evening, anchor, tideHigh, seasonDay };
  if (festivalDebug.force === true) return { ...base, active: true, reason: 'debug', key: `d${Math.floor(day)}` };
  if (festivalDebug.force === false) return { ...base, active: false, reason: null, key: '' };
  if (!evening) return { ...base, active: false, reason: null, key: '' };
  const reason: FestivalReason | null = seasonAnchor ? 'season' : calAnchor ? 'calendar' : tideHigh ? 'tide' : null;
  return { ...base, active: reason !== null, reason, key: reason ? `d${Math.floor(day)}` : '' };
}

/** The next evening window that will host the festival (within the next 10 days; the seasonal anchor guarantees one). */
export function nextFestival(day: number, minute: number, ms: number = gameNowMs()): FestivalNext {
  const d0 = Math.max(1, Math.floor(day));
  const nowAbs = d0 * 1440 + minute;
  for (let off = 0; off <= 10; off++) {
    const d = d0 + off;
    const dayMs = ms + off * 86_400_000;
    const seasonAnchor = seasonDayOf(d) === FESTIVAL_SEASON_DAY;
    const calAnchor = calendarAnchor(dayMs);
    for (let m = FESTIVAL_EVENING_START; m < FESTIVAL_EVENING_END; m += 10) {
      const abs = d * 1440 + m;
      if (abs <= nowAbs) continue;
      const tide = tideHeightAt(d, m) >= FESTIVAL_TIDE_MIN;
      if (seasonAnchor || calAnchor || tide) {
        return { day: d, minute: m, inMin: Math.round(abs - nowAbs), reason: seasonAnchor ? 'season' : calAnchor ? 'calendar' : 'tide' };
      }
    }
  }
  return { day: d0 + FESTIVAL_SEASON_DAY, minute: FESTIVAL_EVENING_START, inMin: FESTIVAL_SEASON_DAY * 1440, reason: 'season' };
}

/**
 * Grant the commemorative keepsake once per festival night. Returns true when this call claimed it.
 * Never claims while the festival is inactive, while it is only running because of the debug hook, or when
 * `opts.debug` is set — so verification runs cannot change a normal save.
 */
export function claimFestivalKeepsake(
  save: { festival: FestivalSave; day: number },
  info: FestivalInfo,
  opts: { debug?: boolean } = {},
): boolean {
  if (!info.active || info.reason === null || info.reason === 'debug' || opts.debug || festivalDebug.force !== null) return false;
  const key = info.key || `d${Math.floor(save.day)}`;
  if (save.festival.claimed.includes(key)) return false;
  save.festival.claimed.push(key);
  if (save.festival.claimed.length > FESTIVAL_CLAIM_MAX) save.festival.claimed.splice(0, save.festival.claimed.length - FESTIVAL_CLAIM_MAX);
  return true;
}

/** Lock line for a festival-only recipe (empty when it may be crafted now). */
export function festivalRecipeLock(event: string | undefined, active: boolean): string {
  if (event !== FESTIVAL_RECIPE_EVENT || active) return '';
  return `Craftable only during the ${DROWNED_LANTERN_FESTIVAL} (evening high tides, the last night of each season and the first of each month)`;
}

// ---------------------------------------------------------------- lantern colours (Pass A Dread pairing)

export type LanternKind = 'amber' | 'crimson';

/** Warm amber and lantern-lit crimson paper colours (linear-ish RGB, Three Color.setRGB space). */
export const FESTIVAL_LANTERN_BASE: Record<LanternKind, Rgb> = {
  amber: [1.0, 0.78, 0.40],
  crimson: [1.0, 0.42, 0.34],
};

/**
 * Lantern paper / glow colour at a Dread level. Amber and crimson keep their identity and are pulled toward
 * Pass A's lantern hue ramp (warm amber at Dread 0, tarnished copper at 50, lantern-lit crimson at 100), so
 * festival light stays readable and never washes out.
 */
export function festivalLanternTint(kind: LanternKind, dread01: number): Rgb {
  const base = FESTIVAL_LANTERN_BASE[kind];
  const dl = dreadLookAt(dread01).lantern;
  const k = 0.18 + 0.5 * clamp01(dread01);
  return [base[0] + (dl[0] - base[0]) * k, base[1] + (dl[1] - base[1]) * k, base[2] + (dl[2] - base[2]) * k];
}

// ---------------------------------------------------------------- toasts, barks and greetings

export function festivalEntryToast(info: FestivalInfo, keepsake = false): string {
  const why = info.reason === 'season' ? 'The season\'s last night is here' : info.reason === 'calendar' ? 'The calendar turns' : info.reason === 'debug' ? 'The lanterns are lit' : 'The evening tide is high';
  return `${why}: the ${DROWNED_LANTERN_FESTIVAL} begins! Lanterns drift on the tide.${keepsake ? ' Keepsake: Drowned Lantern Keepsake.' : ''}`;
}

export function festivalExitToast(): string {
  return `The ${DROWNED_LANTERN_FESTIVAL} has ended. The lanterns drift out with the tide.`;
}

export function festivalNextLabel(next: FestivalNext): string {
  const h = Math.floor(next.minute / 60), m = next.minute % 60;
  const when = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const why = next.reason === 'season' ? 'the season\'s last night' : next.reason === 'calendar' ? 'the calendar anchor' : 'the evening high tide';
  const mins = Math.max(0, Math.round(next.inMin));
  const dur = mins >= 1440 ? `${Math.floor(mins / 1440)}d ${Math.floor((mins % 1440) / 60)}h` : mins >= 60 ? `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m` : `${mins}m`;
  return `in ${dur} (Day ${next.day} at ${when}, ${why})`;
}

type Arch = 'laidback' | 'refined' | 'theatrical' | 'earnest' | 'gruff' | 'stoic' | 'protective';

const FESTIVAL_BARKS: Record<Arch, string[]> = {
  laidback: [
    'Lanterns on the water. Pretty. I could watch them drift all night. I might.',
    'Somebody lit the whole shore. I am going to lie here and let it happen.',
  ],
  refined: [
    'Paper lanterns on the tide. Restrained. Almost tasteful. I am as surprised as you are.',
    'Amber and crimson on the water: the one evening the sea agrees to dress for dinner.',
  ],
  theatrical: [
    'The lanterns are LIT! The tide is our stage and the whole bay is the audience!',
    'Look at them drift! A chorus line of little flames! I shall take a bow on their behalf!',
  ],
  earnest: [
    'I helped set out the lanterns. I checked every wick twice. Three times. They are all lit!',
    'Oh, the festival! I made a list of everything to see, and then I forgot it looking at the water.',
  ],
  gruff: [
    'Lanterns are lit. Mind the wet boards on the dock and keep clear of the strings.',
    'High tide and paper lanterns. Keep an eye on the little ones near the water, will you?',
  ],
  stoic: [
    'The lanterns go out with the tide. The sea carries them gently. Tonight, at least.',
    'Every flame on the water is a name the tide has not taken yet.',
  ],
  protective: [
    'The lanterns are lit along the dock and the plaza. Stay inside the ring of light tonight.',
    'I walked every string myself. If one goes dark, come and find me.',
  ],
};

/** Festival idle line in the speaker's archetype voice; `n` is a rolling counter so lines vary. */
export function festivalBark(archetype: string | undefined, n: number): string {
  const a = archetype && archetype in FESTIVAL_BARKS ? (archetype as Arch) : 'stoic';
  const list = FESTIVAL_BARKS[a];
  return list[((n % list.length) + list.length) % list.length];
}

const CAST_FESTIVAL: Record<string, string> = {
  malakor: 'The Drowned Lantern Festival! Every flame on the water is a tithe paid in light. Enjoy it, Groundskeeper: the tide collects its own before dawn.',
  mordecai: 'The lanterns drift past the Reliquary steps. I shall catalogue the ones that come back, and the ones that do not.',
  barnaby: 'I keep the lighthouse beam turning through the festival. The little lanterns can mind the shallows tonight.',
  vespera: 'Paper and candle on the tide. I have pinned worse things to a board, but none half so pretty.',
  gideon: 'The lanterns are my footlights! Sing with the tide tonight, Groundskeeper, the whole bay is listening!',
  lamplighter: 'Every lantern on the water is one of mine, borrowed back for the evening. Walk safe inside their light.',
  quillon: 'Festival curios! Genuine tide-lanterns, only slightly haunted, and only slightly priced!',
  marrow: 'The sea gave these lanterns back to the shore. It does that, some nights. It is why I still watch.',
  pip_pym: 'Wilbur: Festival lanterns! Whate: ...lanterns! Wilbur: Ours are the ones on the dock, with the ribbons!',
  maren_selene: 'Asenath: Lantern-light suits crimson silk! Waite: ...it suits everything.',
  salt_draper: 'A lantern-lit room wants crimson and amber. I have the cloth; you bring the flame.',
  vex: 'The moths are mad for the lanterns tonight. I could fill a jar with just the glow.',
  orin: 'The fish rise to the lantern light. Good night for a cast, Groundskeeper.',
  wisp: 'Little flames on the water... I remember those. I followed one home once.',
};

const ARCH_FESTIVAL_GREET: Record<Arch, string> = {
  laidback: 'Lanterns are out on the tide. Nice night to do nothing at all.',
  refined: 'The festival lanterns are drifting. One almost forgets to be wary.',
  theatrical: 'The Drowned Lantern Festival! The bay itself is performing tonight!',
  earnest: 'Oh, the festival! I hope every lantern makes it back to shore.',
  gruff: 'Festival tonight. Keep to the lantern strings and off the wet boards.',
  stoic: 'The lanterns drift with the tide. Let them pass.',
  protective: 'Stay near the lanterns tonight. That is what they are for.',
};

/** Festival greeting line for a villager or visitor (cast-specific when known, else by archetype). */
export function festivalGreeting(npcId: string, archetype?: string): string {
  return CAST_FESTIVAL[npcId] ?? ARCH_FESTIVAL_GREET[archetype && archetype in ARCH_FESTIVAL_GREET ? (archetype as Arch) : 'stoic'];
}
