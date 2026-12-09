/**
 * Day bookkeeping for the food log.
 *
 * The UI's `LogDay` carries presentation fields — `dayNum`, `dow`, `today` —
 * alongside its `id`. Only the id (a `YYYY-MM-DD` date) is real; the rest is
 * derived from it. These helpers are what keeps them in step, and what makes a
 * log that was last opened yesterday roll over instead of still insisting that
 * yesterday is today.
 */

import type { LogDay } from './types';

/** How many days of log the client keeps cached. The API holds the rest. */
export const LOG_DAY_WINDOW = 30;

/** Today as `YYYY-MM-DD` in the device's own timezone, not UTC. */
export function todayId(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parse a `YYYY-MM-DD` id as a local date, which `new Date(id)` does not do. */
export function parseDayId(id: string): Date {
  const [year, month, day] = id.split('-').map((part) => parseInt(part, 10));
  return new Date(year, (month || 1) - 1, day || 1);
}

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** Fill in the presentation fields for a day from its id. */
export function describeDay(id: string, now: Date = new Date()): Omit<LogDay, 'items'> {
  const date = parseDayId(id);
  return {
    id,
    dayNum: String(date.getDate()),
    dow: DOW[date.getDay()],
    today: id === todayId(now),
  };
}

export function emptyDay(id: string, now: Date = new Date()): LogDay {
  return { ...describeDay(id, now), items: [] };
}

/**
 * Bring a cached list of days up to date.
 *
 * Ensures exactly one day is flagged `today` and that it is the real today,
 * adding it if the app has not been opened yet today; re-derives every day's
 * weekday and number, so a day cached under last month's labels is corrected;
 * sorts newest first, which is the order the Food Log renders; and trims to the
 * cache window so a year of logging does not sit in AsyncStorage.
 */
export function reconcileLogDays(days: LogDay[], now: Date = new Date()): LogDay[] {
  const today = todayId(now);
  const byId = new Map<string, LogDay>();

  for (const day of days) {
    if (!day?.id) continue;
    const existing = byId.get(day.id);
    // A duplicated id can only come from a merge gone wrong; keep the one with
    // entries rather than silently dropping someone's logged meals.
    if (!existing || (existing.items?.length ?? 0) < (day.items?.length ?? 0)) {
      byId.set(day.id, day);
    }
  }

  if (!byId.has(today)) byId.set(today, emptyDay(today, now));

  return [...byId.values()]
    .map((day) => ({ ...describeDay(day.id, now), items: day.items ?? [] }))
    .sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
    .slice(0, LOG_DAY_WINDOW);
}

/** The day flagged `today`, or the newest one if somehow none is. */
export function findToday(days: LogDay[]): LogDay | undefined {
  return days.find((day) => day.today) ?? days[0];
}

/** A month-and-year label for the Food Log header, from the days on screen. */
export function monthLabel(days: LogDay[], now: Date = new Date()): string {
  const first = days[0]?.id;
  const date = first ? parseDayId(first) : now;
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}
