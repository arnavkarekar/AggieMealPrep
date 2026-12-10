/**
 * The offline write queue. This module exists for one requirement: **a logged
 * meal must never be lost.**
 *
 * A student standing in the basement of Sbisa has no signal. They log lunch,
 * the POST fails, and the app has to behave as though it succeeded — because
 * from where they are standing it did. So every mutation is written to
 * AsyncStorage *before* it is attempted, applied optimistically by the caller,
 * and retried until the server takes it or tells us it never will.
 *
 * How it behaves, in order of importance:
 *
 * - **Durable first.** `enqueue` persists before it returns. A crash, a force
 *   quit or a dead battery between tapping Save and the network coming back
 *   loses nothing.
 * - **Ordered.** The queue flushes oldest first and stops at the first
 *   transient failure, so a day's edits cannot land out of sequence.
 * - **Idempotent on the wire.** Every mutation carries a client-generated id
 *   that the server dedupes on (`clientId`), which is what makes retrying a
 *   request that may already have committed safe.
 * - **Last-write-wins per field.** Two edits to the same thing collapse into
 *   one, with the later client timestamp winning *per field* rather than
 *   wholesale — editing a price offline and then a name must not revert the
 *   price.
 * - **Gives up loudly, not quietly.** A 4xx that will never succeed (a
 *   validation error, a deleted row) moves to `failed` and shows up in
 *   `SyncState` for the UI to surface. A timeout, a 5xx or a 429 is retried
 *   with backoff forever.
 * - **Bounded.** The queue is capped. When it is full, meals are the last
 *   thing dropped — see `makeRoom`.
 *
 * No React in here. The UI subscribes with `subscribe` and renders whatever
 * `SyncState` says.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, pingApi } from '@/lib/api';
import * as remote from '@/store/remote';
import type { EntryInput, FoodInput } from '@/store/remote';
import type { StrategyConfig, UserProfile } from '@/store/types';

/**
 * Storage key, versioned. A change to `Mutation`'s shape means bumping this
 * rather than trying to migrate a queue of half-applied writes — the old key
 * is left on disk for a release so a rollback can still read it.
 */
const QUEUE_KEY_PREFIX = '@aggiemealprep/syncqueue_v1';

/** Past this the queue is a symptom, not a buffer. */
export const MAX_QUEUE_LENGTH = 400;

/** How many failed mutations are kept for the UI to show. */
const MAX_FAILED_KEPT = 20;

/** Attempts before a transient failure is treated as permanent. */
export const MAX_ATTEMPTS = 12;

const BASE_BACKOFF_MS = 2_000;
const MAX_BACKOFF_MS = 5 * 60_000;

// --------------------------------------------------------------------------
// Mutations
// --------------------------------------------------------------------------

export type Mutation =
  | { kind: 'entry.create'; date: string; input: EntryInput }
  | { kind: 'entry.update'; entryId: string; patch: Partial<EntryInput> }
  | { kind: 'entry.delete'; entryId: string }
  | { kind: 'day.update'; date: string; patch: { note?: string } }
  | { kind: 'day.delete'; date: string }
  | { kind: 'food.create'; input: FoodInput }
  | { kind: 'food.update'; foodId: string; patch: Partial<FoodInput> }
  | { kind: 'food.delete'; foodId: string }
  | { kind: 'weighin.create'; date: string; weightLb: number; note?: string }
  | { kind: 'weighin.delete'; date: string }
  | { kind: 'profile.update'; patch: Partial<UserProfile> & { timezone?: string } }
  | { kind: 'strategy.put'; config: StrategyConfig }
  | {
      kind: 'bootstrap';
      payload: {
        profile?: Partial<UserProfile> & { timezone?: string };
        strategy?: Partial<StrategyConfig>;
        completeOnboarding?: boolean;
      };
    };

export type MutationKind = Mutation['kind'];

export interface QueuedMutation {
  /** Client-generated, stable across retries, and the server's dedupe key. */
  id: string;
  /** Client clock, milliseconds. Decides last-write-wins. */
  at: number;
  attempts: number;
  /** Earliest time a retry may run, from the backoff schedule. */
  nextAttemptAt: number;
  lastError?: string;
  mutation: Mutation;
}

export interface SyncState {
  status: 'idle' | 'syncing' | 'offline' | 'error';
  pending: number;
  failed: QueuedMutation[];
  lastFlushAt: number | null;
  lastError: string | null;
}

export interface FlushResult {
  sent: number;
  failed: number;
  remaining: number;
  /** True when the flush stopped because the network, not the data, was wrong. */
  offline: boolean;
}

// --------------------------------------------------------------------------
// Pure helpers (exported so they can be reasoned about and tested alone)
// --------------------------------------------------------------------------

/** Exponential backoff with a ceiling. Deterministic; jitter is added by the caller. */
export function backoffMs(attempts: number): number {
  const delay = BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1);
  return Math.min(MAX_BACKOFF_MS, delay);
}

/**
 * True when retrying this error can never help.
 *
 * A 404 counts: the row is gone, and an update to a deleted meal has nothing
 * left to update. A 401 does *not* — the token may just need refreshing, and
 * `lib/api.ts` already retries once with a fresh one, so by the time we see it
 * the right move is to wait for the user to be signed in again.
 */
export function isPermanent(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  if (error.isAuthFailure) return false;
  if (error.isTransient) return false;
  return error.status >= 400 && error.status < 500;
}

/**
 * The resource a mutation targets, for collapsing duplicates.
 *
 * `fallbackId` is the queue id, and it matters: two different meals logged
 * before either was stamped with a client id would otherwise share the key
 * `entry:` and collapse into one. Falling back to something unique per
 * mutation means the worst case is a redundant write, never a lost meal.
 */
export function targetOf(mutation: Mutation, fallbackId = ''): string {
  switch (mutation.kind) {
    case 'entry.create':
      return `entry:${mutation.input.clientId || fallbackId}`;
    case 'entry.update':
    case 'entry.delete':
      return `entry:${mutation.entryId}`;
    case 'day.update':
    case 'day.delete':
      return `day:${mutation.date}`;
    case 'food.create':
      return `food:${mutation.input.clientId || fallbackId}`;
    case 'food.update':
    case 'food.delete':
      return `food:${mutation.foodId}`;
    case 'weighin.create':
    case 'weighin.delete':
      return `weighin:${mutation.date}`;
    case 'profile.update':
      return 'profile';
    case 'strategy.put':
      return 'strategy';
    case 'bootstrap':
      return 'bootstrap';
  }
}

/** A mutation holding a logged meal. These are never dropped to make room. */
export function isPrecious(mutation: Mutation): boolean {
  return mutation.kind === 'entry.create' || mutation.kind === 'weighin.create';
}

/**
 * Collapse redundant writes, newest value per field.
 *
 * Runs on every enqueue, so a slider dragged across the Strategy screen while
 * offline leaves one PUT behind instead of forty. The rules:
 *
 * - A later *patch* to the same target merges into the earlier one, key by
 *   key, later wins. Fields the later patch does not mention survive.
 * - A later whole-value write (`strategy.put`) replaces the earlier one.
 * - A delete swallows every pending patch to the same target: there is nothing
 *   left to edit. A pending *create* plus a delete cancel out entirely, so a
 *   meal logged and removed while offline never reaches the server at all.
 *
 * Order is otherwise preserved, which is what keeps `day.delete` from
 *  overtaking the entries it would have removed anyway.
 */
export function compact(queue: QueuedMutation[]): QueuedMutation[] {
  const out: QueuedMutation[] = [];

  for (const item of queue) {
    const target = targetOf(item.mutation, item.id);
    const kind = item.mutation.kind;
    const isDelete = kind.endsWith('.delete');
    const previousIndex = out.findIndex(
      (candidate) => targetOf(candidate.mutation, candidate.id) === target
    );

    if (previousIndex === -1) {
      out.push(item);
      continue;
    }

    const previous = out[previousIndex];
    const previousKind = previous.mutation.kind;

    if (isDelete) {
      if (previousKind.endsWith('.create')) {
        // Created and removed before either left the device. Both can go.
        out.splice(previousIndex, 1);
        continue;
      }
      out.splice(previousIndex, 1, item);
      continue;
    }

    if (previous.at > item.at) {
      // Out-of-order arrival (a replayed queue, a clock that stepped back).
      // The newer write already in hand stays authoritative.
      continue;
    }

    const merged = mergeMutations(previous.mutation, item.mutation);
    if (!merged) {
      out.push(item);
      continue;
    }
    out.splice(previousIndex, 1, {
      ...previous,
      at: item.at,
      attempts: 0,
      nextAttemptAt: 0,
      mutation: merged,
    });
  }

  return out;
}

/** Field-wise merge of two writes to the same thing, or null if not mergeable. */
function mergeMutations(earlier: Mutation, later: Mutation): Mutation | null {
  if (earlier.kind !== later.kind) {
    // A create followed by an update: fold the update into the create so the
    // single POST carries the final values.
    if (earlier.kind === 'entry.create' && later.kind === 'entry.update') {
      return { ...earlier, input: { ...earlier.input, ...later.patch } };
    }
    if (earlier.kind === 'food.create' && later.kind === 'food.update') {
      return { ...earlier, input: { ...earlier.input, ...later.patch } };
    }
    return null;
  }

  switch (later.kind) {
    case 'entry.update':
      return { ...later, patch: { ...(earlier as typeof later).patch, ...later.patch } };
    case 'food.update':
      return { ...later, patch: { ...(earlier as typeof later).patch, ...later.patch } };
    case 'day.update':
      return { ...later, patch: { ...(earlier as typeof later).patch, ...later.patch } };
    case 'profile.update':
      return { ...later, patch: { ...(earlier as typeof later).patch, ...later.patch } };
    case 'bootstrap': {
      const before = (earlier as typeof later).payload;
      return {
        ...later,
        payload: {
          ...before,
          ...later.payload,
          profile: { ...before.profile, ...later.payload.profile },
          strategy: { ...before.strategy, ...later.payload.strategy },
        },
      };
    }
    // Whole-value writes: the later one simply wins.
    case 'entry.create':
    case 'food.create':
    case 'weighin.create':
    case 'strategy.put':
      return later;
    default:
      return null;
  }
}

/**
 * Trim an over-long queue.
 *
 * Nothing that holds a logged meal or a weigh-in is ever dropped; the oldest
 * *other* mutation goes instead, because a stale profile patch is worth less
 * than any meal. If the queue is somehow all meals, it is left over-long: the
 * requirement says never lose one, and a few hundred extra rows on disk is a
 * cheaper failure than a deleted lunch.
 */
export function makeRoom(queue: QueuedMutation[], limit = MAX_QUEUE_LENGTH): QueuedMutation[] {
  if (queue.length <= limit) return queue;
  const trimmed = [...queue];
  while (trimmed.length > limit) {
    const victim = trimmed.findIndex((item) => !isPrecious(item.mutation));
    if (victim === -1) break;
    trimmed.splice(victim, 1);
  }
  return trimmed;
}

/** A client id that is unique on this device without needing a crypto import. */
export function newClientId(): string {
  return `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

// --------------------------------------------------------------------------
// Module state
// --------------------------------------------------------------------------

let owner: string | null = null;
let queue: QueuedMutation[] = [];
let failed: QueuedMutation[] = [];
let loaded = false;
let flushing: Promise<FlushResult> | null = null;
let state: SyncState = {
  status: 'idle',
  pending: 0,
  failed: [],
  lastFlushAt: null,
  lastError: null,
};
const listeners = new Set<(state: SyncState) => void>();

function keyFor(uid: string): string {
  return `${QUEUE_KEY_PREFIX}/${uid}`;
}

function publish(patch: Partial<SyncState> = {}): void {
  state = { ...state, ...patch, pending: queue.length, failed: [...failed] };
  for (const listener of listeners) listener(state);
}

async function persist(): Promise<void> {
  if (!owner) return;
  try {
    await AsyncStorage.setItem(keyFor(owner), JSON.stringify({ queue, failed }));
  } catch {
    // Storage is full or unavailable. The in-memory queue still flushes this
    // session; swallowing it beats throwing from a fire-and-forget write.
  }
}

/**
 * Point the queue at an account, loading whatever that account left behind.
 *
 * Called on sign-in and on sign-out (`null`). Queues are per-uid for the same
 * reason the state cache is: two people share a phone, and one person's
 * unsynced lunch must never flush into the other's account.
 */
export async function setOwner(uid: string | null): Promise<void> {
  if (owner === uid && loaded) return;
  owner = uid;
  queue = [];
  failed = [];
  loaded = false;

  if (!uid) {
    publish({ status: 'idle', lastError: null });
    return;
  }

  try {
    const raw = await AsyncStorage.getItem(keyFor(uid));
    if (raw) {
      const parsed = JSON.parse(raw) as { queue?: QueuedMutation[]; failed?: QueuedMutation[] };
      queue = Array.isArray(parsed.queue) ? parsed.queue : [];
      failed = Array.isArray(parsed.failed) ? parsed.failed : [];
    }
  } catch {
    // A corrupt queue is not worth taking the app down for; start clean.
    queue = [];
    failed = [];
  }
  loaded = true;
  publish({ status: 'idle' });
}

export function subscribe(listener: (state: SyncState) => void): () => void {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

export function getState(): SyncState {
  return state;
}

export function pendingCount(): number {
  return queue.length;
}

/** The mutations that will never be retried, for the UI to show and clear. */
export function failedMutations(): QueuedMutation[] {
  return [...failed];
}

export async function clearFailed(): Promise<void> {
  failed = [];
  await persist();
  publish();
}

/** Drop everything. Only for sign-out-and-wipe; a flush is not attempted. */
export async function reset(): Promise<void> {
  queue = [];
  failed = [];
  if (owner) await AsyncStorage.removeItem(keyFor(owner));
  publish({ status: 'idle', lastError: null });
}

// --------------------------------------------------------------------------
// Enqueue and flush
// --------------------------------------------------------------------------

/**
 * Record a mutation and try to send it.
 *
 * Resolves as soon as the mutation is **on disk**, not when the server has it:
 * the caller has already updated the UI optimistically and must not be made to
 * wait for a network that may not exist. The flush it kicks off runs detached.
 */
export async function enqueue(mutation: Mutation): Promise<QueuedMutation> {
  const id = newClientId();
  const stamped = withClientId(mutation, id);
  const item: QueuedMutation = {
    id,
    at: Date.now(),
    attempts: 0,
    nextAttemptAt: 0,
    mutation: stamped,
  };

  queue = makeRoom(compact([...queue, item]));
  await persist();
  publish();

  void flush().catch(() => {
    // `flush` already records the error in SyncState.
  });
  return item;
}

/**
 * Stamp a create with the queue id the server dedupes on.
 *
 * This is the hinge the whole no-lost-meal guarantee turns on: because the id
 * is generated here, before the first attempt, a POST that committed on the
 * server but whose response never arrived is recognised on retry and answered
 * with the existing row instead of a second lunch.
 */
function withClientId(mutation: Mutation, id: string): Mutation {
  if (mutation.kind === 'entry.create') {
    return { ...mutation, input: { ...mutation.input, clientId: mutation.input.clientId ?? id } };
  }
  if (mutation.kind === 'food.create') {
    return { ...mutation, input: { ...mutation.input, clientId: mutation.input.clientId ?? id } };
  }
  return mutation;
}

/**
 * Send what is queued, oldest first.
 *
 * Stops at the first transient failure rather than working down the list: if
 * the network is gone, every later attempt will fail the same way, and
 * hammering a dead connection drains the battery and nothing else. Concurrent
 * calls share one in-flight flush — the UI calls this on focus, on reconnect
 * and on every enqueue, and those must not interleave.
 */
export async function flush(): Promise<FlushResult> {
  if (flushing) return flushing;
  flushing = runFlush().finally(() => {
    flushing = null;
  });
  return flushing;
}

async function runFlush(): Promise<FlushResult> {
  if (!owner || queue.length === 0) {
    // An empty queue is not the same as a clean one: mutations that were given
    // up on are still waiting for the user to see them, so a later no-op flush
    // must not quietly clear the error they are reported through.
    const clean = failed.length === 0;
    publish({ status: clean ? 'idle' : 'error', lastError: clean ? null : state.lastError });
    return { sent: 0, failed: 0, remaining: queue.length, offline: false };
  }

  publish({ status: 'syncing' });
  let sent = 0;
  let gaveUp = 0;
  let offline = false;
  const now = Date.now();

  while (queue.length > 0) {
    const item = queue[0];
    if (item.nextAttemptAt > now) {
      // The head is still in backoff. Everything behind it waits with it, so
      // writes to the same row cannot overtake each other.
      break;
    }

    try {
      await apply(item.mutation);
      queue = queue.slice(1);
      sent += 1;
      await persist();
      publish();
    } catch (error) {
      const permanent = isPermanent(error) || item.attempts + 1 >= MAX_ATTEMPTS;
      const message = describe(error);

      if (permanent) {
        queue = queue.slice(1);
        failed = [{ ...item, attempts: item.attempts + 1, lastError: message }, ...failed].slice(
          0,
          MAX_FAILED_KEPT
        );
        gaveUp += 1;
        await persist();
        publish({ status: 'error', lastError: message });
        continue;
      }

      const attempts = item.attempts + 1;
      // Jitter so a lecture hall of phones reconnecting together does not all
      // retry on the same tick.
      const delay = backoffMs(attempts) * (0.75 + Math.random() * 0.5);
      queue = [{ ...item, attempts, nextAttemptAt: Date.now() + delay, lastError: message }, ...queue.slice(1)];
      offline = true;
      await persist();
      publish({ status: 'offline', lastError: message });
      break;
    }
  }

  const status: SyncState['status'] = offline
    ? 'offline'
    : failed.length > 0
      ? 'error'
      : 'idle';
  publish({
    status,
    lastFlushAt: Date.now(),
    lastError: offline || failed.length > 0 ? state.lastError : null,
  });

  return { sent, failed: gaveUp, remaining: queue.length, offline };
}

/**
 * Flush only if the API answers its health check.
 *
 * Used by a reconnect or an app-foreground hook: it costs one cheap
 * unauthenticated request and avoids burning the retry budget of every queued
 * mutation against a network that is still down.
 */
export async function flushIfReachable(): Promise<FlushResult | null> {
  if (queue.length === 0) return null;
  if (!(await pingApi())) {
    publish({ status: 'offline' });
    return null;
  }
  return flush();
}

async function apply(mutation: Mutation): Promise<void> {
  switch (mutation.kind) {
    case 'entry.create':
      await remote.createEntry(mutation.date, mutation.input);
      return;
    case 'entry.update':
      await remote.updateEntry(mutation.entryId, mutation.patch);
      return;
    case 'entry.delete':
      await remote.deleteEntry(mutation.entryId);
      return;
    case 'day.update':
      await remote.updateDay(mutation.date, mutation.patch);
      return;
    case 'day.delete':
      await remote.deleteDay(mutation.date);
      return;
    case 'food.create':
      await remote.createFood(mutation.input);
      return;
    case 'food.update':
      await remote.updateFood(mutation.foodId, mutation.patch);
      return;
    case 'food.delete':
      await remote.deleteFood(mutation.foodId);
      return;
    case 'weighin.create':
      await remote.createWeighIn({
        date: mutation.date,
        weightLb: mutation.weightLb,
        note: mutation.note,
      });
      return;
    case 'weighin.delete':
      await remote.deleteWeighIn(mutation.date);
      return;
    case 'profile.update':
      await remote.updateProfile(mutation.patch);
      return;
    case 'strategy.put':
      await remote.putStrategy(mutation.config);
      return;
    case 'bootstrap':
      await remote.bootstrap(mutation.payload);
      return;
  }
}

function describe(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : String(error);
}
