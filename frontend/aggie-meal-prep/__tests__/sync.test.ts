/**
 * The offline write queue.
 *
 * This is the part of the app where a bug costs the user their data rather
 * than their patience. Everything below is a claim about the queue's two
 * promises:
 *
 * 1. A logged meal is never dropped. Not by compaction, not by the length cap,
 *    not by a 500 from the server. Losing an edit to a price is annoying;
 *    losing the fact that someone ate is the one thing a food tracker cannot
 *    do.
 * 2. A failure that will never succeed is not retried forever. A 400 means the
 *    payload is wrong, and a thousand more attempts will not fix it, so it is
 *    surfaced instead of churning the battery.
 *
 * These exercise the real `lib/sync`, not a copy, so a change to the module
 * that breaks either promise fails here.
 */

import { ApiError } from '@/lib/api';
import {
  MAX_QUEUE_LENGTH,
  backoffMs,
  compact,
  isPermanent,
  isPrecious,
  makeRoom,
  newClientId,
  targetOf,
  type Mutation,
  type QueuedMutation,
} from '@/lib/sync';

const q = (at: number, mutation: Mutation): QueuedMutation => ({
  id: `i${at}`,
  at,
  attempts: 0,
  nextAttemptAt: 0,
  mutation,
});

const mealAt = (at: number, name: string): QueuedMutation =>
  q(at, {
    kind: 'entry.create',
    date: '2026-12-09',
    input: { name, kcal: 300, p: 10, f: 10, c: 10, price: 2, accent: 'k' },
  });

describe('backoffMs', () => {
  it('grows exponentially from two seconds', () => {
    expect(backoffMs(1)).toBe(2000);
    expect(backoffMs(2)).toBe(4000);
    expect(backoffMs(3)).toBe(8000);
  });

  it('caps so a long outage does not schedule a retry next year', () => {
    expect(backoffMs(40)).toBe(300000);
    expect(backoffMs(400)).toBe(300000);
  });

  it('never returns a negative or zero delay', () => {
    expect(backoffMs(0)).toBeGreaterThan(0);
    expect(backoffMs(-5)).toBeGreaterThan(0);
  });
});

describe('isPermanent', () => {
  it('treats a rejected payload as permanent — retrying cannot fix it', () => {
    expect(isPermanent(new ApiError(400, 'invalid', 'bad'))).toBe(true);
    expect(isPermanent(new ApiError(404, 'not_found', 'gone'))).toBe(true);
    expect(isPermanent(new ApiError(422, 'invalid', 'bad'))).toBe(true);
  });

  it('treats an expired token as transient — the next flush refreshes it', () => {
    expect(isPermanent(new ApiError(401, 'unauthenticated', 'x'))).toBe(false);
  });

  it('treats throttling and server faults as transient', () => {
    expect(isPermanent(new ApiError(429, 'rate_limited', 'x'))).toBe(false);
    expect(isPermanent(new ApiError(500, 'server_error', 'x'))).toBe(false);
    expect(isPermanent(new ApiError(503, 'unavailable', 'x'))).toBe(false);
  });

  it('treats a dead network and an unknown error as transient', () => {
    expect(isPermanent(new ApiError(0, 'network', 'x'))).toBe(false);
    expect(isPermanent(new Error('boom'))).toBe(false);
    expect(isPermanent('something odd')).toBe(false);
  });
});

describe('compact', () => {
  it('merges two edits to one entry, last write winning per field', () => {
    const out = compact([
      q(1, { kind: 'entry.update', entryId: '7', patch: { price: 3 } }),
      q(2, { kind: 'entry.update', entryId: '7', patch: { name: 'Renamed' } }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].mutation).toMatchObject({ patch: { price: 3, name: 'Renamed' } });
  });

  it('lets the later value win on the same field', () => {
    const out = compact([
      q(1, { kind: 'entry.update', entryId: '7', patch: { price: 3 } }),
      q(2, { kind: 'entry.update', entryId: '7', patch: { price: 9 } }),
    ]);
    expect(out[0].mutation).toMatchObject({ patch: { price: 9 } });
  });

  it('does not merge edits to different entries', () => {
    const out = compact([
      q(1, { kind: 'entry.update', entryId: '7', patch: { price: 3 } }),
      q(2, { kind: 'entry.update', entryId: '8', patch: { price: 4 } }),
    ]);
    expect(out).toHaveLength(2);
  });

  it('never collapses two logged meals into one', () => {
    // The bug this guards: two creates looked identical enough to merge, and
    // one of the two meals simply never reached the server.
    const out = compact([mealAt(1, 'Chicken'), mealAt(2, 'Rice')]);
    expect(out).toHaveLength(2);
    expect(out.map((item) => (item.mutation as { input: { name: string } }).input.name)).toEqual([
      'Chicken',
      'Rice',
    ]);
  });

  it('keeps even two creates with the same name — a second helping is real', () => {
    expect(compact([mealAt(1, 'Chicken'), mealAt(2, 'Chicken')])).toHaveLength(2);
  });

  it('drops an update to an entry that is deleted later in the queue', () => {
    const out = compact([
      q(1, { kind: 'entry.update', entryId: '7', patch: { price: 3 } }),
      q(2, { kind: 'entry.delete', entryId: '7' }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].mutation.kind).toBe('entry.delete');
  });

  it('preserves the order of what remains', () => {
    const out = compact([
      mealAt(1, 'First'),
      q(2, { kind: 'entry.update', entryId: '7', patch: { price: 1 } }),
      mealAt(3, 'Second'),
    ]);
    expect(out.map((item) => item.at)).toEqual([1, 2, 3]);
  });

  it('is a no-op on an empty queue', () => {
    expect(compact([])).toEqual([]);
  });
});

describe('isPrecious', () => {
  it('protects a logged meal and a weigh-in', () => {
    expect(isPrecious(mealAt(1, 'Chicken').mutation)).toBe(true);
    expect(
      isPrecious({ kind: 'weighin.create', date: '2026-12-09', weightLb: 170 })
    ).toBe(true);
  });

  it('does not protect a settings write, which can be re-derived', () => {
    expect(isPrecious({ kind: 'profile.update', patch: { units: 'metric' } })).toBe(false);
  });
});

describe('makeRoom', () => {
  it('leaves a queue under the cap alone', () => {
    const queue = [mealAt(1, 'a'), mealAt(2, 'b')];
    expect(makeRoom(queue)).toHaveLength(2);
  });

  it('sheds a droppable write rather than a logged meal', () => {
    const queue: QueuedMutation[] = [
      ...Array.from({ length: 5 }, (_, i) =>
        q(i, { kind: 'profile.update', patch: { units: 'metric' } })
      ),
      mealAt(99, 'Chicken'),
    ];
    const out = makeRoom(queue, 3);
    expect(out.length).toBeLessThanOrEqual(3);
    expect(out.some((item) => item.mutation.kind === 'entry.create')).toBe(true);
  });

  it('keeps meals over the cap rather than discarding them', () => {
    // Overflowing with nothing but precious writes is the one case where going
    // over the cap is the right answer: the alternative is deleting someone's
    // food log to save memory.
    const queue = Array.from({ length: 10 }, (_, i) => mealAt(i, `meal ${i}`));
    const out = makeRoom(queue, 3);
    expect(out).toHaveLength(10);
  });

  it('has a cap large enough for a realistic offline stretch', () => {
    expect(MAX_QUEUE_LENGTH).toBeGreaterThanOrEqual(100);
  });
});

describe('targetOf', () => {
  it('gives one entry two different keys for create and update', () => {
    expect(targetOf({ kind: 'entry.update', entryId: '7', patch: {} })).not.toBe(
      targetOf(mealAt(1, 'x').mutation)
    );
  });

  it('keys settings writes by kind so they collapse', () => {
    expect(targetOf({ kind: 'profile.update', patch: { units: 'metric' } })).toBe(
      targetOf({ kind: 'profile.update', patch: { units: 'imperial' } })
    );
  });
});

describe('newClientId', () => {
  it('is unique across a burst, so two fast taps are two meals', () => {
    const ids = new Set(Array.from({ length: 500 }, () => newClientId()));
    expect(ids.size).toBe(500);
  });

  it('is a non-empty string safe to send as an idempotency key', () => {
    const id = newClientId();
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(8);
    expect(id).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});
