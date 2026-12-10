/**
 * Day bookkeeping for the food log.
 *
 * `reconcileLogDays` is the function that stopped the log from insisting
 * yesterday was today, which is what made a meal logged the next morning land
 * on the wrong day — or nowhere at all, because `addFoodToToday` only wrote to
 * a day already flagged. The tests that matter most here are the ones that
 * prove it never drops an entry.
 */

import {
  LOG_DAY_WINDOW,
  describeDay,
  emptyDay,
  findToday,
  monthLabel,
  parseDayId,
  reconcileLogDays,
  todayId,
} from '@/store/calendar';
import type { FoodLogEntry, LogDay } from '@/store/types';

/** Midday, to keep a timezone offset from shifting the date under the test. */
const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12, 0, 0);

const entry = (id: string): FoodLogEntry => ({
  id,
  name: 'Grilled chicken',
  meta: '12:30 PM',
  kcal: 260,
  p: 48,
  f: 6,
  c: 0,
  price: 3.75,
  accent: 'p',
});

const day = (id: string, items: FoodLogEntry[] = []): LogDay => ({
  ...describeDay(id, at(2026, 12, 9)),
  items,
});

describe('todayId', () => {
  it('uses the local date, not UTC', () => {
    expect(todayId(at(2026, 12, 9))).toBe('2026-12-09');
    // A late evening in a negative-offset zone is the classic UTC off-by-one.
    expect(todayId(new Date(2026, 11, 9, 23, 30, 0))).toBe('2026-12-09');
  });

  it('pads single digits', () => {
    expect(todayId(at(2026, 1, 5))).toBe('2026-01-05');
  });

  it('round trips through parseDayId', () => {
    expect(todayId(parseDayId('2026-03-07'))).toBe('2026-03-07');
  });
});

describe('describeDay', () => {
  it('derives the weekday and day number from the id', () => {
    expect(describeDay('2026-12-09', at(2026, 12, 9))).toEqual({
      id: '2026-12-09',
      dayNum: '9',
      dow: 'Wed',
      today: true,
    });
  });

  it('does not call yesterday today', () => {
    expect(describeDay('2026-12-08', at(2026, 12, 9)).today).toBe(false);
  });
});

describe('reconcileLogDays', () => {
  const now = at(2026, 12, 9);

  it('adds a row for today when the cache predates it', () => {
    const out = reconcileLogDays([day('2026-12-08')], now);
    expect(out).toHaveLength(2);
    expect(out.filter((d) => d.today)).toHaveLength(1);
    expect(out.find((d) => d.today)?.id).toBe('2026-12-09');
  });

  it('clears a stale today flag without losing that day entries', () => {
    const stale: LogDay = {
      id: '2025-11-25',
      dayNum: '25',
      dow: 'Tue',
      today: true,
      items: [entry('e1')],
    };
    const out = reconcileLogDays([stale], now);
    const found = out.find((d) => d.id === '2025-11-25');
    expect(found?.today).toBe(false);
    expect(found?.items).toHaveLength(1);
  });

  it('re-derives labels that were cached under a different month', () => {
    const wrong: LogDay = { id: '2026-12-08', dayNum: '99', dow: 'Xxx', today: false, items: [] };
    const out = reconcileLogDays([wrong], now);
    expect(out.find((d) => d.id === '2026-12-08')).toMatchObject({ dayNum: '8', dow: 'Tue' });
  });

  it('sorts newest first', () => {
    const out = reconcileLogDays([day('2026-12-01'), day('2026-12-09'), day('2026-12-05')], now);
    expect(out.map((d) => d.id)).toEqual(['2026-12-09', '2026-12-05', '2026-12-01']);
  });

  it('keeps the richer of two rows for the same date', () => {
    const out = reconcileLogDays(
      [day('2026-12-09'), day('2026-12-09', [entry('a'), entry('b')])],
      now
    );
    expect(out).toHaveLength(1);
    expect(out[0].items).toHaveLength(2);
  });

  it('trims to the cache window', () => {
    const many = Array.from({ length: 60 }, (_, i) =>
      day(`2026-10-${String((i % 28) + 1).padStart(2, '0')}`)
    );
    expect(reconcileLogDays(many, now).length).toBeLessThanOrEqual(LOG_DAY_WINDOW);
  });

  it('survives junk in a cache written by an older build', () => {
    const junk = [null, {}, { id: '2026-12-09' }] as unknown as LogDay[];
    const out = reconcileLogDays(junk, now);
    expect(out).toHaveLength(1);
    expect(out[0].items).toEqual([]);
  });

  it('is idempotent', () => {
    const once = reconcileLogDays([day('2026-12-08', [entry('a')])], now);
    expect(reconcileLogDays(once, now)).toEqual(once);
  });
});

describe('helpers', () => {
  it('emptyDay produces a described day with no entries', () => {
    expect(emptyDay('2026-12-09', at(2026, 12, 9))).toEqual({
      id: '2026-12-09',
      dayNum: '9',
      dow: 'Wed',
      today: true,
      items: [],
    });
  });

  it('findToday falls back to the newest day when none is flagged', () => {
    expect(findToday([day('2026-12-08')])?.id).toBe('2026-12-08');
    expect(findToday([])).toBeUndefined();
  });

  it('monthLabel reads the newest day on screen', () => {
    expect(monthLabel([day('2026-12-09')], at(2026, 12, 9))).toContain('2026');
    expect(monthLabel([], at(2026, 12, 9))).toContain('2026');
  });
});
