/**
 * Real-time clock (Animal Crossing: New Horizons style). The game's calendar day and time of day are the player's
 * real local date and time. `SaveState.day` / `minuteOfDay` stay as plain fields (everything else reads them) and are
 * refreshed from here every frame.
 *
 * Continuity guarantees:
 *  - `day` is `anchorDay + (local date index - anchorDate)`, so an old save (day 12, say) simply continues from 12 on
 *    the date it is loaded and then follows the calendar.
 *  - Coming back after a long break advances the day counter by at most MAX_CATCHUP_DAYS (a full 4-season year), so
 *    regrow timers, visitors and seasons never run away; the rest of the gap is forgiven.
 *  - If the system clock moves backwards, `day` never goes backwards: the anchor slides so the day holds.
 *  - Debug hooks (`&day=`, `&minute=`, `&freeze=1`) only offset/pin the *runtime* clock; they are never persisted.
 */
import type { ClockSave } from '../types';

const DAY_MS = 86_400_000;
export const MAX_CATCHUP_DAYS = 28;
/** A backwards jump smaller than this is treated as noise (NTP nudges, DST edge), not tampering. */
const ROLLBACK_SLACK_MS = 5 * 60_000;

/** Runtime-only time travel for tests and screenshots. */
export const clockDebug: { offsetMs: number; frozenMs: number | null } = { offsetMs: 0, frozenMs: null };

/** "Now" as the game sees it (real time plus any debug offset, or pinned). */
export function gameNowMs(realNow: number = Date.now()): number {
  return clockDebug.frozenMs ?? realNow + clockDebug.offsetMs;
}

/** Local calendar date index of a timestamp (days since 1970-01-01 in the player's time zone). */
export function dateIndexOf(ms: number): number {
  const d = new Date(ms);
  return Math.floor((ms - d.getTimezoneOffset() * 60_000) / DAY_MS);
}

/** Local minutes since midnight with seconds as a fraction: 0..1440. */
export function minuteOf(ms: number): number {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60 + d.getMilliseconds() / 60_000;
}

/** Local midnight (as a UTC-ms value for `new Date`) of a date index. */
const dateIndexToMs = (idx: number): number => {
  // a date index is the local calendar date read as if it were UTC, so decode it with the UTC getters
  const p = new Date(idx * DAY_MS);
  return new Date(p.getUTCFullYear(), p.getUTCMonth(), p.getUTCDate()).getTime();
};

export function defaultClock(day = 1, realNow: number = Date.now()): ClockSave {
  return { anchorDay: day, anchorDate: dateIndexOf(realNow), lastSeenAt: realNow, lastSeenDay: day, restDay: 0 };
}

/** Fill in / repair a clock block from an old or malformed save. `day` is the save's own day counter. */
export function normalizeClock(raw: unknown, day: number, realNow: number = Date.now()): ClockSave {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<ClockSave>;
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (!num(r.anchorDay) || !num(r.anchorDate) || !num(r.lastSeenAt)) return defaultClock(Math.max(1, day), realNow); // v1-v7 saves: continue from their day today
  return {
    anchorDay: Math.max(1, Math.floor(r.anchorDay)),
    anchorDate: Math.floor(r.anchorDate),
    lastSeenAt: r.lastSeenAt,
    lastSeenDay: num(r.lastSeenDay) ? Math.max(1, Math.floor(r.lastSeenDay)) : Math.max(1, day),
    restDay: num(r.restDay) ? Math.floor(r.restDay) : 0,
  };
}

export interface ClockReading { day: number; minuteOfDay: number }
export function readClock(clock: ClockSave, ms: number): ClockReading {
  return { day: Math.max(1, clock.anchorDay + dateIndexOf(ms) - clock.anchorDate), minuteOfDay: minuteOf(ms) };
}

export interface ResumeReport {
  kind: 'fresh' | 'same' | 'away' | 'rollback';
  /** Real calendar days between the last visit and now. */
  realDays: number;
  /** Game days actually applied (capped). */
  appliedDays: number;
  /** Real hours since the last visit (never negative). */
  hoursAway: number;
}

/** Called once when a save is loaded. Applies the catch-up cap / rollback guard and returns what happened. */
export function resumeClock(clock: ClockSave, realNow: number = Date.now()): ResumeReport {
  const ms = gameNowMs(realNow);
  const gap = realNow - clock.lastSeenAt;
  if (gap < -ROLLBACK_SLACK_MS) {
    // the system clock is earlier than when the player last left: hold the day where it was
    clock.anchorDate = dateIndexOf(ms) - (clock.lastSeenDay - clock.anchorDay);
    clock.lastSeenAt = realNow;
    return { kind: 'rollback', realDays: 0, appliedDays: 0, hoursAway: 0 };
  }
  const realDays = Math.max(0, dateIndexOf(realNow) - dateIndexOf(clock.lastSeenAt));
  const cur = readClock(clock, ms).day;
  const dayJump = cur - clock.lastSeenDay;
  if (dayJump > MAX_CATCHUP_DAYS) {
    clock.anchorDate += dayJump - MAX_CATCHUP_DAYS; // forgive the surplus
  }
  const applied = Math.max(0, Math.min(MAX_CATCHUP_DAYS, readClock(clock, ms).day - clock.lastSeenDay));
  const hoursAway = Math.max(0, gap / 3_600_000);
  return { kind: realDays <= 0 && hoursAway < 0.25 ? 'same' : 'away', realDays, appliedDays: applied, hoursAway };
}

export interface ClockStep { day: number; minuteOfDay: number; daysAdvanced: number }

/**
 * Per-frame step: derive day/minute from the wall clock. Never lets the day go backwards (clock changed mid-session)
 * and clamps a sudden forward jump (clock set forward, a long-suspended tab) to the catch-up cap.
 */
export function stepClock(clock: ClockSave, currentDay: number, realNow: number = Date.now()): ClockStep {
  const ms = gameNowMs(realNow);
  let r = readClock(clock, ms);
  if (r.day < currentDay) {
    clock.anchorDate = dateIndexOf(ms) - (currentDay - clock.anchorDay); // hold the day
    r = readClock(clock, ms);
  } else if (r.day - currentDay > MAX_CATCHUP_DAYS) {
    clock.anchorDate += r.day - currentDay - MAX_CATCHUP_DAYS;
    r = readClock(clock, ms);
  }
  return { day: r.day, minuteOfDay: r.minuteOfDay, daysAdvanced: Math.max(0, r.day - currentDay) };
}

/** Stamp the save with when/where the player left. Uses real time, never the debug offset. */
export function stampClock(clock: ClockSave, day: number, realNow: number = Date.now()): void {
  clock.lastSeenAt = realNow;
  clock.lastSeenDay = day;
}

/**
 * Debug / test hook: make the game clock read the given day and/or minute (the clock then keeps running in real time
 * from there). Offsets live only in memory. Also re-anchors the save so `day` is exactly what was asked for.
 */
export function setClockTo(clock: ClockSave, opts: { day?: number; minute?: number }, realNow: number = Date.now()): void {
  const now = gameNowMs(realNow);
  const cur = readClock(clock, now);
  const day = Math.max(1, Math.floor(opts.day ?? cur.day));
  const minute = opts.minute ?? cur.minuteOfDay;
  const targetDate = clock.anchorDate + (day - clock.anchorDay);
  const target = dateIndexToMs(targetDate) + minute * 60_000;
  clockDebug.offsetMs += target - now;
  clockDebug.frozenMs = clockDebug.frozenMs === null ? null : target;
}

/** Debug: pin the clock where it is (deterministic screenshots). Pass false to let it run again. */
export function freezeClock(on: boolean, realNow: number = Date.now()): void {
  clockDebug.frozenMs = on ? gameNowMs(realNow) : null;
}

/** A friendly local date: "Thu 17 Dec". */
export function dateLabel(ms: number): string {
  return new Date(ms).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
