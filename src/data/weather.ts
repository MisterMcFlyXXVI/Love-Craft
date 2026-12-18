/**
 * Tide + weather state machine. Pure functions of the (real-time) calendar day and minute of day, so every system
 * (HUD, fishing, wash-ups, NPC lines, renderer, audio) agrees without any extra save state.
 *
 * - Tide: a ~12h25m semidiurnal cycle over the continuous clock `day * 1440 + minute`: Low -> Rising -> High -> Falling.
 * - Weather: 6-hour blocks; every other block repeats its neighbour so fronts last half a day. Season weights bias the
 *   roll; Dread upgrades rain to a Storm Tide (and, very high, fog too). The renderer eases between states.
 */
import { Season, TideLevel, WeatherKind } from '../types';

// ---------------------------------------------------------------- tide

export const TIDE_PERIOD_MIN = 744; // 12h 24m
const TIDE_NAMES: Record<TideLevel, string> = { low: 'Low', rising: 'Rising', high: 'High', falling: 'Falling' };
export const tideName = (t: TideLevel): string => TIDE_NAMES[t];
/** Player-facing effect of each tide state (HUD tooltip, Ledger, dialogue and the fishing/outing rules). */
export const TIDE_HINTS: Record<TideLevel, string> = {
  low: 'Tidepools bared; the strand gives up its wash-ups.',
  rising: 'The water climbs; surf fish move in and the strand shrinks.',
  high: 'The strand is under water; no wash-ups and few tidepool fish.',
  falling: 'The ebb exposes the wrack line; most wash-ups return.',
};

export interface TideInfo {
  level: TideLevel;
  /** 0 (dead low) .. 1 (full high). */
  height: number;
  /** True while the water is coming in. */
  incoming: boolean;
  /** Minutes until the level label next changes. */
  minsToChange: number;
  /** The label it changes into. */
  next: TideLevel;
  /** Short readable hint for the current state. */
  hint: string;
  /** 0..1 progress through the current state (label). */
  phase01: number;
}

const LOW_BELOW = 0.2;
const HIGH_ABOVE = 0.8;
/** Runtime-only dev overrides (`&weather=`, `&tide=`): never saved. */
export const wxDebug: { weather: WeatherKind | null; tideShiftMin: number } = { weather: null, tideShiftMin: 0 };
const tideAbs = (day: number, minute: number): number => Math.max(0, day) * 1440 + minute + wxDebug.tideShiftMin;
/** Dev: shift the tide cycle so it reads `level` right now. */
export function forceTide(level: TideLevel, day: number, minute: number): void {
  const target = { low: 0, rising: 0.25, high: 0.5, falling: 0.75 }[level] * TIDE_PERIOD_MIN;
  wxDebug.tideShiftMin = 0;
  const cur = ((tideAbs(day, minute) % TIDE_PERIOD_MIN) + TIDE_PERIOD_MIN) % TIDE_PERIOD_MIN;
  wxDebug.tideShiftMin = target - cur;
}
const tideHeight = (abs: number): number => 0.5 - 0.5 * Math.cos((abs / TIDE_PERIOD_MIN) * Math.PI * 2);
function levelOf(abs: number): TideLevel {
  const h = tideHeight(abs);
  if (h < LOW_BELOW) return 'low';
  if (h > HIGH_ABOVE) return 'high';
  return tideHeight(abs + 1) > h ? 'rising' : 'falling';
}

export function tideInfo(day: number, minute: number): TideInfo {
  const abs = tideAbs(day, minute);
  const level = levelOf(abs);
  const height = tideHeight(abs);
  let next: TideLevel = level, mins = 0;
  for (let m = 1; m <= TIDE_PERIOD_MIN; m++) {
    const l = levelOf(abs + m);
    if (l !== level) { next = l; mins = m; break; }
  }
  let since = 0;
  for (let m = 1; m <= TIDE_PERIOD_MIN; m++) {
    if (levelOf(abs - m) !== level) { since = m - 1; break; }
  }
  const span = Math.max(1, since + mins);
  return { level, height, incoming: tideHeight(abs + 1) > height, minsToChange: mins, next, hint: TIDE_HINTS[level], phase01: since / span };
}

/** The 4-state tide label (replaces the old 3-state function; same signature). */
export function getTideLevel(day: number, minute: number): TideLevel {
  return levelOf(tideAbs(day, minute));
}
export function tideHeightAt(day: number, minute: number): number {
  return tideHeight(tideAbs(day, minute));
}

/**
 * Catalog data was authored with three tide words. `rising` there has always meant "the middle of the tide", so the
 * new Falling label counts as Rising for those tables.
 */
export function tideIn(list: readonly TideLevel[] | undefined, tide: TideLevel): boolean {
  if (!list) return true;
  return list.includes(tide) || (tide === 'falling' && list.includes('rising'));
}

/** What a tide state exposes or covers. Shared by fishing weights, shore wash-ups and villager outings. */
export interface TideEffect {
  /** Tidepools are bared enough to fish and peer into. */
  tidepools: boolean;
  /** The strand gives back (most) wash-ups. */
  washups: boolean;
}
export function tideEffect(tide: TideLevel): TideEffect {
  return { tidepools: tide === 'low' || tide === 'falling', washups: tide !== 'high' };
}
/** Sea-creature wash-up keep rule: low shows everything, falling most, rising some, high nothing. */
export function shoreWashupKeep(tide: TideLevel, idx: number): boolean {
  return tide === 'low' ? true : tide === 'falling' ? idx % 3 !== 2 : tide === 'rising' ? idx % 2 === 0 : false;
}

/** Upcoming turns of the tide as clock times, for the Ledger tide table. */
export function tideTable(day: number, minute: number, count = 4): Array<{ level: TideLevel; inMin: number }> {
  const abs = tideAbs(day, minute);
  const out: Array<{ level: TideLevel; inMin: number }> = [];
  let cur = levelOf(abs);
  for (let m = 1; m < 1440 * 2 && out.length < count; m++) {
    const l = levelOf(abs + m);
    if (l !== cur) { if (l === 'low' || l === 'high') out.push({ level: l, inMin: m }); cur = l; }
  }
  return out;
}

// ---------------------------------------------------------------- weather

export const WEATHER_KINDS: WeatherKind[] = ['clear', 'fog', 'rain', 'storm'];
const BASE_NAME: Record<WeatherKind, string> = { clear: 'Clear & Crisp', fog: 'Sea Fog', rain: 'Coastal Rain', storm: 'Storm Tide' };
export function weatherName(kind: WeatherKind, dread = 0): string {
  return kind === 'storm' && dread >= 60 ? 'Blood Tide Squall' : BASE_NAME[kind];
}

/** Season weights: clear, fog, rain, storm. */
const WEIGHTS: Record<Season, [number, number, number, number]> = {
  spring: [0.4, 0.24, 0.31, 0.05],
  summer: [0.55, 0.2, 0.17, 0.08],
  autumn: [0.3, 0.3, 0.28, 0.12],
  winter: [0.38, 0.32, 0.18, 0.12],
};

function hash01(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

export const WEATHER_BLOCK_MIN = 360;
/** A new front eases in over the first 24 minutes of its 6-hour block. */
export const WEATHER_BLEND_MIN = 24;
const blockOf = (day: number, minute: number): number => Math.max(0, day) * 4 + Math.floor(minute / WEATHER_BLOCK_MIN);

function rollBlock(block: number, season: Season): WeatherKind {
  // pairs of blocks share a roll 55% of the time: a front lasts about half a day
  const src = hash01(block * 7 + 3) < 0.55 ? block - (block & 1) : block;
  const r = hash01(src * 131 + 17);
  const w = WEIGHTS[season];
  let acc = 0;
  for (let i = 0; i < 4; i++) { acc += w[i]; if (r < acc) return WEATHER_KINDS[i]; }
  return 'clear';
}

/** Dread turns the sea: rain becomes a Storm Tide above 55, fog does too above 85. */
export function dreadUpgrade(kind: WeatherKind, dread: number): WeatherKind {
  if (kind === 'rain' && dread >= 55) return 'storm';
  if (kind === 'fog' && dread >= 85) return 'storm';
  return kind;
}

export interface WeatherInfo {
  kind: WeatherKind;
  name: string;
  /** 0.55..1: how hard this particular front blows. */
  strength: number;
  /** Minutes until the next block (a new roll). */
  minsToShift: number;
  next: WeatherKind;
  /** The previous block's weather (what this front is transitioning away from). */
  prev: WeatherKind;
  /** 0..1 progress through the current 6-hour block. */
  progress: number;
  /** 0..1 eased transition from the previous front into this one. */
  transition: number;
}

export function weatherAt(day: number, minute: number, season: Season, dread: number): WeatherInfo {
  const b = blockOf(day, minute);
  const kind = wxDebug.weather ?? dreadUpgrade(rollBlock(b, season), dread);
  const prev = wxDebug.weather ?? dreadUpgrade(rollBlock(b - 1, season), dread);
  const next = wxDebug.weather ?? dreadUpgrade(rollBlock(b + 1, season), dread);
  const into = minute % WEATHER_BLOCK_MIN;
  const t = Math.min(1, into / WEATHER_BLEND_MIN);
  return {
    kind,
    name: weatherName(kind, dread),
    strength: 0.55 + hash01(b * 977 + 5) * 0.45,
    minsToShift: WEATHER_BLOCK_MIN - into,
    next,
    prev,
    progress: into / WEATHER_BLOCK_MIN,
    transition: t * t * (3 - 2 * t),
  };
}

/** Block-by-block outlook for the Ledger: [{ in how long, kind }]. Seasons turn at midnight, so the day is passed in. */
export function weatherOutlook(day: number, minute: number, seasonOf: (day: number) => Season, dread: number, blocks = 4): Array<{ inMin: number; kind: WeatherKind; name: string }> {
  const out: Array<{ inMin: number; kind: WeatherKind; name: string }> = [];
  const b0 = blockOf(day, minute);
  const toNext = WEATHER_BLOCK_MIN - (minute % WEATHER_BLOCK_MIN);
  for (let i = 1; i <= blocks; i++) {
    const b = b0 + i;
    const d = Math.floor(b / 4);
    const kind = wxDebug.weather ?? dreadUpgrade(rollBlock(b, seasonOf(d)), dread);
    out.push({ inMin: toNext + (i - 1) * WEATHER_BLOCK_MIN, kind, name: weatherName(kind, dread) });
  }
  return out;
}

// ---------------------------------------------------------------- effects

export interface WeatherLook {
  /** Fog distance multiplier (<1 = thicker). */
  fogMul: number;
  /** Sun + hemisphere light multiplier. */
  lightMul: number;
  /** Fog colour is pulled toward this by `grey`. */
  grey: number;
  rain: number;
  /** Water surface chop 0..1 (wave amplitude + foam). */
  chop: number;
  wind: number;
  /** Storm flashes per second. */
  flashRate: number;
}

export const WEATHER_LOOK: Record<WeatherKind, WeatherLook> = {
  clear: { fogMul: 1.12, lightMul: 1.04, grey: 0, rain: 0, chop: 0.1, wind: 0.15, flashRate: 0 },
  fog: { fogMul: 0.42, lightMul: 0.82, grey: 0.5, rain: 0, chop: 0.05, wind: 0.08, flashRate: 0 },
  rain: { fogMul: 0.68, lightMul: 0.68, grey: 0.38, rain: 0.7, chop: 0.55, wind: 0.5, flashRate: 0 },
  storm: { fogMul: 0.58, lightMul: 0.56, grey: 0.55, rain: 1, chop: 1, wind: 1, flashRate: 0.045 },
};
/**
 * The look the sky/fog/chop/wind should be easing toward right now. Inside the first WEATHER_BLEND_MIN minutes of a
 * new weather block this blends from the previous front's look, so a Clear -> Storm change rolls in instead of popping
 * (the renderer still adds its own short smoothing on top). Forced debug weather snaps straight to its look.
 */
export function weatherLookAt(day: number, minute: number, season: Season, dread: number): WeatherLook {
  const b = blockOf(day, minute);
  const cur = wxDebug.weather ?? dreadUpgrade(rollBlock(b, season), dread);
  const prev = wxDebug.weather ?? dreadUpgrade(rollBlock(b - 1, season), dread);
  const z = WEATHER_LOOK[cur];
  if (cur === prev || wxDebug.weather !== null) return z;
  const a = WEATHER_LOOK[prev];
  const t = Math.min(1, (minute % WEATHER_BLOCK_MIN) / WEATHER_BLEND_MIN);
  const k = t * t * (3 - 2 * t);
  if (k <= 0) return a;
  if (k >= 1) return z;
  const mix = (x: number, y: number): number => x + (y - x) * k;
  return {
    fogMul: mix(a.fogMul, z.fogMul), lightMul: mix(a.lightMul, z.lightMul), grey: mix(a.grey, z.grey),
    rain: mix(a.rain, z.rain), chop: mix(a.chop, z.chop), wind: mix(a.wind, z.wind), flashRate: mix(a.flashRate, z.flashRate),
  };
}

/** Short fishing outlook line for the HUD tooltip and the Ledger. */
export function fishingMood(kind: WeatherKind, tide: TideLevel): string {
  const wx = kind === 'storm' ? 'Storm surf: big shadows, fast bites' : kind === 'rain' ? 'Rain: small fish and shore critters stir' : kind === 'fog' ? 'Sea fog: mid-size shadows and horrors' : 'Clear water: steady bites';
  const td = tide === 'low' ? 'tidepools bared' : tide === 'falling' ? 'ebb brings wash-ups' : tide === 'rising' ? 'surf waking' : 'high water';
  return `${wx} · ${td}`;
}

/** Multiplier on the chance a fish with this definition is the one that shows up. */
export function fishWeatherWeight(def: { horror?: boolean; shadow: string }, kind: WeatherKind, zone: string, tide: TideLevel): number {
  let w = 1;
  if (def.horror) w *= kind === 'storm' ? 2.2 : kind === 'fog' ? 1.6 : kind === 'clear' ? 0.8 : 1.2;
  else if (kind === 'rain') w *= def.shadow === 'tiny' || def.shadow === 'small' ? 1.4 : 1.1;
  else if (kind === 'storm') w *= def.shadow === 'huge' || def.shadow === 'large' ? 1.4 : 0.8;
  else if (kind === 'fog' && (def.shadow === 'medium' || def.shadow === 'large')) w *= 1.15;
  if (zone === 'tidepool') w *= tide === 'low' ? 1.35 : tide === 'falling' ? 1.15 : tide === 'rising' ? 0.95 : 0.5;
  else if (zone === 'surf') w *= tide === 'rising' ? 1.15 : tide === 'high' ? 1.05 : tide === 'low' ? 0.9 : 1;
  else if (zone === 'dock') w *= tide === 'high' ? 1.1 : tide === 'rising' ? 1.05 : 0.95;
  return w;
}

/** How fast fish take the bait (multiplier on nibble wait: <1 = bites sooner). */
export function biteWaitMul(kind: WeatherKind, tide: TideLevel): number {
  const w = kind === 'rain' ? 0.8 : kind === 'storm' ? 0.65 : kind === 'fog' ? 0.92 : 1;
  const t = tide === 'rising' ? 0.9 : tide === 'falling' ? 0.95 : 1;
  return w * t;
}

/** Dread / sanity drift per second outdoors from the weather alone. */
export function weatherDrift(kind: WeatherKind, dread: number, daylight: boolean): { dread: number; sanity: number } {
  switch (kind) {
    case 'storm': return { dread: dread < 70 ? 0.22 : 0.06, sanity: 0.07 };
    case 'rain': return { dread: dread < 35 ? 0.05 : 0, sanity: 0.01 };
    case 'fog': return { dread: dread > 25 && dread < 55 ? 0.07 : 0, sanity: 0.02 };
    default: return daylight ? { dread: dread > 14 ? -0.05 : 0, sanity: -0.03 } : { dread: 0, sanity: 0 };
  }
}

// ---------------------------------------------------------------- talk

type Mood = 'laidback' | 'refined' | 'theatrical' | 'earnest' | 'gruff' | 'stoic' | 'protective' | 'other';
const WEATHER_LINES: Record<Mood, Record<WeatherKind, string>> = {
  laidback: { clear: 'Look at that sky. Nothing wrong with it. Suspicious, honestly.', fog: 'Fog\'s in. Perfect. I can\'t see the things I\'m not worried about.', rain: 'Rain. Ah. The roof does the talking today.', storm: 'Storm tide. I\'m lying down on purpose. Wake me when it\'s polite again.' },
  refined: { clear: 'A crisp morning, and not a single omen. One almost misses them.', fog: 'This fog is entirely the wrong shade. It has been trying to be grey and failing.', rain: 'Rain on the slate: the only applause this island offers.', storm: 'The sea has opinions today, and it is not being discreet about them.' },
  theatrical: { clear: 'The heavens are CLEAR! The stage is set! Where is my audience?!', fog: 'A fog! The curtain of the world itself! I shall make an entrance and no one will see it!', rain: 'Rain! Applause from above! I shall hold my pose until it stops!', storm: 'THE STORM TIDE! The finale! Stand back, I shall sing it down!' },
  earnest: { clear: 'Such a clear day. I should be doing something with it. Is it working? Am I doing it?', fog: 'The fog is thick today. I tied a rope to myself in case. Just in case!', rain: 'Rain\'s good for the garden. Well. For what grows now. We should check what grows now.', storm: 'Stay indoors if you can! I have nailed down everything I own, and a few things I do not.' },
  gruff: { clear: 'Clear. Don\'t trust it. Weather like this only means the sea is thinking.', fog: 'Fog. Keep to the lamps. Count your steps. Count them again.', rain: 'Rain. Wear something waxed. Nobody warns you about the wet.', storm: 'Storm tide. Doors shut, lamps lit, nobody on the strand. That\'s all of the plan.' },
  stoic: { clear: 'The air is thin and clean. The water listens better on days like this.', fog: 'Fog is only the sea breathing out. Let it.', rain: 'The rain is counting something. I have not found out what.', storm: 'The tide is angry, or hungry. It makes little difference to us.' },
  protective: { clear: 'Clear night or day, I keep the lamps lit. You will thank me when it is not clear.', fog: 'Keep a lantern close. The fog is deep and not everything in it is you.', rain: 'Mind the slick boards. I will not carry you home. I will, but I will complain.', storm: 'Come inside the ring of lamps. The Storm Tide is not for walking in.' },
  other: { clear: 'A clear sky. Enjoy it while it lasts.', fog: 'The fog is thick. Take care out there.', rain: 'Rain again. The island drinks it all.', storm: 'A Storm Tide. Take shelter if you can.' },
};
const TIDE_LINES: Record<TideLevel, string> = {
  low: 'The tide is out; the tidepools are showing their teeth.',
  rising: 'The tide is coming in. The strand is shrinking.',
  high: 'High tide. The sea has the whole strand tonight.',
  falling: 'The tide is draining out; the strand is giving things back.',
};
export function weatherRemark(archetype: string | undefined, kind: WeatherKind): string {
  const m = (archetype && archetype in WEATHER_LINES ? archetype : archetype === 'warden' ? 'gruff' : 'other') as Mood;
  return WEATHER_LINES[m][kind];
}
export function tideRemark(tide: TideLevel): string { return TIDE_LINES[tide]; }

// ---------------------------------------------------------------- display

export function fmtDuration(mins: number): string {
  const m = Math.max(0, Math.round(mins));
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
}
export function fmtClock(minuteOfDay: number): string {
  const m = ((Math.floor(minuteOfDay) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
