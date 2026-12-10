/**
 * Typed client for every `/api/me/…` endpoint.
 *
 * This module exists so no screen ever has to know the wire format. The API
 * speaks its own dialect — a day carries `totals` the UI does not render, an
 * entry carries the curated food it came from, a weigh-in carries a date as
 * well as a label — and every function here narrows that down to the exact
 * shapes in `store/types.ts`. Anything the UI does not have a type for is
 * returned alongside, never mixed in, so `LogDay` stays `LogDay` and the
 * screens need no adapters.
 *
 * No React in here: plain async functions, so `lib/sync.ts` can call them from
 * a background flush and the tests can call them from anywhere.
 *
 * Units: the server stores metric and the API speaks pounds and inches, which
 * is what `UserProfile` already uses. There is no conversion in this file on
 * purpose — one factor in one place (`tracker/models.py`) is the only way the
 * two ends stay in agreement.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, api, Page } from '@/lib/api';
import {
  FoodItem,
  FoodLogEntry,
  GoalMode,
  LogDay,
  MacroAccent,
  PersistedAppState,
  StrategyConfig,
  StrategyPlan,
  UnitSystem,
  UserProfile,
  WeightPoint,
  WeightRange,
} from './types';

// --------------------------------------------------------------------------
// Wire shapes
// --------------------------------------------------------------------------

/** What `GET /api/me/profile/` returns: `UserProfile` plus two server fields. */
interface WireProfile extends UserProfile {
  timezone: string;
  hasCompletedOnboarding: boolean;
}

interface WireEntry extends FoodLogEntry {
  sourceFoodId: string;
  quantity: number;
  unit: string;
  clientId: string;
  loggedAt: string;
  /** Soft complaints from the server, e.g. macros that do not match the kcal. */
  warnings: string[];
}

interface WireDayTotals {
  kcal: number;
  p: number;
  f: number;
  c: number;
  spend: number;
  items: number;
}

interface WireDay {
  id: string;
  date: string;
  dayNum: string;
  dow: string;
  today: boolean;
  note: string;
  items: WireEntry[];
  totals: WireDayTotals;
}

interface WireFood extends FoodItem {
  clientId: string;
  warnings: string[];
}

interface WireWeighIn {
  date: string;
  weightLb: number;
  label: string;
  note: string;
}

// --------------------------------------------------------------------------
// Public shapes
// --------------------------------------------------------------------------

export interface RemoteProfile {
  profile: UserProfile;
  timezone: string;
  hasCompletedOnboarding: boolean;
}

/** A logged day plus the server-computed totals the dashboard can reuse. */
export interface RemoteDay {
  day: LogDay;
  date: string;
  note: string;
  totals: WireDayTotals;
}

export interface WeighInRecord {
  date: string;
  weightLb: number;
  label: string;
  note: string;
}

export interface MacroProgressPart {
  eaten: number;
  target: number;
  remaining: number;
  /** Uncapped: over 100 means over target, which is the point. */
  pct: number;
}

export interface DashboardSummary {
  date: string;
  isToday: boolean;
  timezone: string;
  totals: WireDayTotals;
  progress: {
    kcal: MacroProgressPart;
    protein: MacroProgressPart;
    fat: MacroProgressPart;
    carbs: MacroProgressPart;
  };
  spend: { day: number; week: { total: number; per_day: number } };
  strategy: StrategyConfig;
  plan: StrategyPlan;
  streak: number;
  day: LogDay | null;
  weightTrend: {
    days: number;
    first: number | null;
    last: number | null;
    change: number | null;
    count: number;
  };
  weightSeries: Record<WeightRange, WeightPoint[]>;
  profile: UserProfile;
}

export interface AdaptationOutcome {
  applied: boolean;
  /** `''` when applied; otherwise `thin_data`, `too_soon` or `no_change`. */
  reason: string;
  note: string;
  previousExpenditure: number;
  newExpenditure: number;
  observedExpenditure: number;
  trendLbPerWeek: number;
  meanIntake: number;
  weighInCount: number;
  intakeDayCount: number;
  windowStart: string;
  windowEnd: string;
  strategy: StrategyConfig;
  plan: StrategyPlan;
}

export interface StrategyAdjustmentRecord {
  id: number;
  createdAt: string;
  windowStart: string;
  windowEnd: string;
  weighInCount: number;
  intakeDayCount: number;
  meanIntake: number;
  trendLbPerWeek: number;
  observedExpenditure: number;
  previousExpenditure: number;
  newExpenditure: number;
  applied: boolean;
  reason: string;
  note: string;
}

/** What a screen supplies to log a meal. Ids and dates come from the caller. */
export interface EntryInput {
  name: string;
  meta?: string;
  kcal: number;
  p: number;
  f: number;
  c: number;
  price: number;
  accent: MacroAccent;
  sourceFoodId?: string;
  quantity?: number;
  unit?: string;
  /** Idempotency key. Pass the offline queue's id so a replay lands once. */
  clientId?: string;
  loggedAt?: string;
}

export type FoodInput = Omit<FoodItem, 'id' | 'source'> & { clientId?: string };

export interface BootstrapPayload {
  profile?: Partial<UserProfile> & { timezone?: string };
  strategy?: Partial<StrategyConfig>;
  completeOnboarding?: boolean;
}

// --------------------------------------------------------------------------
// Mappers
// --------------------------------------------------------------------------

function toEntry(wire: WireEntry): FoodLogEntry {
  // Rebuilt field by field rather than spread: an extra key from a newer
  // server would otherwise ride into the UI's state and get persisted there.
  return {
    id: wire.id,
    name: wire.name,
    meta: wire.meta,
    kcal: wire.kcal,
    p: wire.p,
    f: wire.f,
    c: wire.c,
    price: wire.price,
    accent: wire.accent,
  };
}

function toLogDay(wire: WireDay): LogDay {
  return {
    id: wire.id,
    dayNum: wire.dayNum,
    dow: wire.dow,
    today: wire.today,
    items: wire.items.map(toEntry),
  };
}

function toRemoteDay(wire: WireDay): RemoteDay {
  return { day: toLogDay(wire), date: wire.date, note: wire.note, totals: wire.totals };
}

function toFoodItem(wire: WireFood): FoodItem {
  return {
    id: wire.id,
    name: wire.name,
    source: wire.source,
    location: wire.location,
    section: wire.section,
    sectionMeta: wire.sectionMeta,
    baseUnit: wire.baseUnit,
    altUnit: wire.altUnit,
    altFactor: wire.altFactor,
    kcal: wire.kcal,
    p: wire.p,
    f: wire.f,
    c: wire.c,
    price: wire.price,
    dominant: wire.dominant,
  };
}

function toProfile(wire: WireProfile): RemoteProfile {
  return {
    profile: {
      fullName: wire.fullName,
      username: wire.username,
      email: wire.email,
      sex: wire.sex,
      age: wire.age,
      heightInches: wire.heightInches,
      startWeightLb: wire.startWeightLb,
      currentWeightLb: wire.currentWeightLb,
      goalWeightLb: wire.goalWeightLb,
      activityLevel: wire.activityLevel,
      dietaryTags: wire.dietaryTags,
      allergies: wire.allergies,
      units: wire.units,
      mealReminders: wire.mealReminders,
    },
    timezone: wire.timezone,
    hasCompletedOnboarding: wire.hasCompletedOnboarding,
  };
}

/** `WeightPoint[]` for a chart, from the records a weigh-in list returns. */
export function weightPointsFrom(records: WeighInRecord[]): WeightPoint[] {
  return records.map((record) => ({ label: record.label, w: record.weightLb }));
}

/**
 * The profile fields the API accepts. `email` is Firebase's and read-only, so
 * it is dropped here rather than sent and silently ignored.
 */
function profilePatchBody(patch: Partial<UserProfile> & { timezone?: string }): Record<string, unknown> {
  const { email: _email, ...rest } = patch;
  return rest as Record<string, unknown>;
}

// --------------------------------------------------------------------------
// Profile and strategy
// --------------------------------------------------------------------------

export async function fetchProfile(): Promise<RemoteProfile> {
  return toProfile(await api.get<WireProfile>('/api/me/profile/'));
}

export async function updateProfile(
  patch: Partial<UserProfile> & { timezone?: string; hasCompletedOnboarding?: boolean }
): Promise<RemoteProfile> {
  return toProfile(await api.patch<WireProfile>('/api/me/profile/', profilePatchBody(patch)));
}

export async function fetchStrategy(): Promise<StrategyConfig> {
  return api.get<StrategyConfig>('/api/me/strategy/');
}

export async function putStrategy(config: StrategyConfig): Promise<StrategyConfig> {
  return api.put<StrategyConfig>('/api/me/strategy/', config);
}

export async function fetchStrategyPlan(): Promise<{ strategy: StrategyConfig; plan: StrategyPlan }> {
  const wire = await api.get<{ config: StrategyConfig; plan: StrategyPlan }>(
    '/api/me/strategy/plan/'
  );
  return { strategy: wire.config, plan: wire.plan };
}

/**
 * Ask the server to re-fit expenditure from logged weight and logged intake.
 *
 * Resolves even when it declines — `applied: false` with a `reason` is a normal
 * answer, not an error, and the Strategy screen shows it as one.
 */
export async function adaptStrategy(force = false): Promise<AdaptationOutcome> {
  const wire = await api.post<
    Omit<AdaptationOutcome, 'strategy'> & { config: StrategyConfig }
  >('/api/me/strategy/adapt/', { force });
  const { config, ...rest } = wire;
  return { ...rest, strategy: config };
}

export async function fetchStrategyAdjustments(options: { limit?: number; offset?: number } = {}) {
  return api.get<Page<StrategyAdjustmentRecord>>('/api/me/strategy/adjustments/', {
    query: { limit: options.limit, offset: options.offset },
  });
}

// --------------------------------------------------------------------------
// Food log
// --------------------------------------------------------------------------

/** Days in `[from, to]`, newest first. The server caps the range at 120 days. */
export async function fetchDays(range: { from?: string; to?: string } = {}): Promise<RemoteDay[]> {
  const wire = await api.get<{ from: string; to: string; days: WireDay[] }>('/api/me/days/', {
    query: { from: range.from, to: range.to },
  });
  return wire.days.map(toRemoteDay);
}

export async function fetchLogDays(range: { from?: string; to?: string } = {}): Promise<LogDay[]> {
  return (await fetchDays(range)).map((entry) => entry.day);
}

/** One day, or `null` when nothing was logged on it — a 404 is not an error here. */
export async function fetchDay(date: string): Promise<RemoteDay | null> {
  try {
    return toRemoteDay(await api.get<WireDay>(`/api/me/days/${date}/`));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function updateDay(date: string, patch: { note?: string }): Promise<RemoteDay> {
  return toRemoteDay(await api.patch<WireDay>(`/api/me/days/${date}/`, patch));
}

export async function deleteDay(date: string): Promise<void> {
  await api.delete<void>(`/api/me/days/${date}/`);
}

export async function fetchEntries(date: string): Promise<FoodLogEntry[]> {
  return (await api.get<WireEntry[]>(`/api/me/days/${date}/entries/`)).map(toEntry);
}

/**
 * Log a meal on `date`, creating the day if it does not exist yet.
 *
 * Returns the warnings alongside the entry rather than inside it: the UI's
 * `FoodLogEntry` has no room for them, and a caller that wants to show "those
 * macros only add up to 180 kcal" can reach for them without casting.
 */
export async function createEntry(
  date: string,
  input: EntryInput
): Promise<{ entry: FoodLogEntry; warnings: string[] }> {
  const wire = await api.post<WireEntry>(`/api/me/days/${date}/entries/`, input);
  return { entry: toEntry(wire), warnings: wire.warnings ?? [] };
}

export async function updateEntry(
  id: string,
  patch: Partial<EntryInput>
): Promise<FoodLogEntry> {
  return toEntry(await api.patch<WireEntry>(`/api/me/entries/${id}/`, patch));
}

export async function deleteEntry(id: string): Promise<void> {
  await api.delete<void>(`/api/me/entries/${id}/`);
}

// --------------------------------------------------------------------------
// Custom foods
// --------------------------------------------------------------------------

export async function fetchFoods(
  options: { q?: string; limit?: number; offset?: number } = {}
): Promise<Page<FoodItem>> {
  const page = await api.get<Page<WireFood>>('/api/me/foods/', {
    query: { q: options.q, limit: options.limit, offset: options.offset },
  });
  return { ...page, results: page.results.map(toFoodItem) };
}

/** Every saved food, following pagination. The list is a user's own, so small. */
export async function fetchAllFoods(): Promise<FoodItem[]> {
  const foods: FoodItem[] = [];
  let offset = 0;
  for (;;) {
    const page = await fetchFoods({ limit: 100, offset });
    foods.push(...page.results);
    offset += page.results.length;
    if (!page.next || page.results.length === 0) return foods;
  }
}

export async function createFood(input: FoodInput): Promise<FoodItem> {
  return toFoodItem(await api.post<WireFood>('/api/me/foods/', input));
}

export async function updateFood(id: string, patch: Partial<FoodInput>): Promise<FoodItem> {
  return toFoodItem(await api.patch<WireFood>(`/api/me/foods/${id}/`, patch));
}

export async function deleteFood(id: string): Promise<void> {
  await api.delete<void>(`/api/me/foods/${id}/`);
}

// --------------------------------------------------------------------------
// Weigh-ins
// --------------------------------------------------------------------------

export async function fetchWeighIns(
  range: { from?: string; to?: string } = {}
): Promise<WeighInRecord[]> {
  return api.get<WireWeighIn[]>('/api/me/weigh-ins/', {
    query: { from: range.from, to: range.to },
  });
}

/** Upsert: a second reading on the same date corrects the first. */
export async function createWeighIn(input: {
  date: string;
  weightLb: number;
  note?: string;
}): Promise<WeighInRecord> {
  return api.post<WireWeighIn>('/api/me/weigh-ins/', input);
}

export async function deleteWeighIn(date: string): Promise<void> {
  await api.delete<void>(`/api/me/weigh-ins/${date}/`);
}

// --------------------------------------------------------------------------
// Dashboard and onboarding
// --------------------------------------------------------------------------

export async function fetchSummary(date?: string): Promise<DashboardSummary> {
  const wire = await api.get<
    Omit<DashboardSummary, 'strategy' | 'day'> & { config: StrategyConfig; day: WireDay | null }
  >('/api/me/summary/', { query: { date } });
  const { config, day, ...rest } = wire;
  return { ...rest, strategy: config, day: day ? toLogDay(day) : null };
}

export async function bootstrap(payload: BootstrapPayload): Promise<{
  profile: RemoteProfile;
  strategy: StrategyConfig;
  plan: StrategyPlan;
}> {
  const body: Record<string, unknown> = {};
  if (payload.profile) body.profile = profilePatchBody(payload.profile);
  if (payload.strategy) body.strategy = payload.strategy;
  if (payload.completeOnboarding !== undefined) {
    body.completeOnboarding = payload.completeOnboarding;
  }
  const wire = await api.post<{
    profile: WireProfile;
    config: StrategyConfig;
    plan: StrategyPlan;
  }>('/api/me/bootstrap/', body);
  return { profile: toProfile(wire.profile), strategy: wire.config, plan: wire.plan };
}

// --------------------------------------------------------------------------
// Whole-state read
// --------------------------------------------------------------------------

/** Everything AppContext holds, assembled from the API in four calls. */
export interface RemoteSnapshot {
  profile: UserProfile;
  timezone: string;
  hasCompletedOnboarding: boolean;
  strategy: StrategyConfig;
  plan: StrategyPlan;
  logDays: LogDay[];
  customFoods: FoodItem[];
  weightSeries: Record<WeightRange, WeightPoint[]>;
}

/**
 * Read the server's view of this account.
 *
 * The four requests are issued together because they are independent, and the
 * dashboard summary doubles as the source of the weight series — asking for it
 * separately would be three more round trips for the same rows.
 */
export async function fetchSnapshot(): Promise<RemoteSnapshot> {
  const [summary, days, foods] = await Promise.all([
    fetchSummary(),
    fetchLogDays({ from: isoDaysAgo(29) }),
    fetchAllFoods(),
  ]);
  const profile = await fetchProfile();
  return {
    profile: profile.profile,
    timezone: profile.timezone,
    hasCompletedOnboarding: profile.hasCompletedOnboarding,
    strategy: summary.strategy,
    plan: summary.plan,
    logDays: days,
    customFoods: foods,
    weightSeries: summary.weightSeries,
  };
}

function isoDate(value: Date): string {
  // Local calendar date, not `toISOString()`: at 9pm in College Station the
  // UTC date is already tomorrow, and asking the server for tomorrow's log
  // would quietly drop today's.
  const year = value.getFullYear();
  const month = `${value.getMonth() + 1}`.padStart(2, '0');
  const day = `${value.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayIso(): string {
  return isoDate(new Date());
}

function isoDaysAgo(days: number): string {
  const when = new Date();
  when.setDate(when.getDate() - days);
  return isoDate(when);
}

// --------------------------------------------------------------------------
// First-run import of the pre-API AsyncStorage cache  (C7)
// --------------------------------------------------------------------------

/** The cache AppContext has always written. Read, never modified, by us. */
const LOCAL_STATE_PREFIX = '@aggiemealprep/state_v1';

/** Versioned marker so a shipped fix to the importer can re-run deliberately. */
const IMPORT_MARKER_PREFIX = '@aggiemealprep/imported_v1';

export interface ImportResult {
  ran: boolean;
  /** Why it did not run, when `ran` is false. */
  reason?: 'already-imported' | 'no-local-state' | 'unreadable';
  entries: number;
  foods: number;
  weighIns: number;
  failures: string[];
}

/**
 * Push a device's pre-API cache into the account, once.
 *
 * Everyone who used the app before there was a server has their whole history
 * in one AsyncStorage blob. This walks it into the API so signing in on a
 * second phone shows the same data.
 *
 * Three properties matter:
 *
 * - **Idempotent.** A marker key is written on success, and every row is sent
 *   with a `clientId` derived from its local id, so even a re-run after the
 *   marker is cleared updates rather than duplicates.
 * - **The local blob is left exactly as it was.** It goes on being the offline
 *   cache; destroying the only copy of someone's food log to tidy up would be
 *   an unforced error.
 * - **Partial failure is survivable.** One rejected entry is collected in
 *   `failures` and the rest still land. The marker is only written if nothing
 *   failed, so the next launch retries the stragglers.
 */
export async function importLocalState(uid: string): Promise<ImportResult> {
  const blank: ImportResult = { ran: false, entries: 0, foods: 0, weighIns: 0, failures: [] };
  const markerKey = `${IMPORT_MARKER_PREFIX}/${uid}`;

  if (await AsyncStorage.getItem(markerKey)) {
    return { ...blank, reason: 'already-imported' };
  }

  const raw = await AsyncStorage.getItem(`${LOCAL_STATE_PREFIX}/${uid}`);
  if (!raw) return { ...blank, reason: 'no-local-state' };

  let local: Partial<PersistedAppState>;
  try {
    local = JSON.parse(raw) as Partial<PersistedAppState>;
  } catch {
    return { ...blank, reason: 'unreadable' };
  }

  const failures: string[] = [];
  const result: ImportResult = { ...blank, ran: true, failures };

  await bootstrap({
    profile: local.profile,
    strategy: local.strategy,
    completeOnboarding: local.hasCompletedOnboarding ?? false,
  });

  for (const food of local.customFoods ?? []) {
    try {
      const { id, source: _source, ...rest } = food;
      await createFood({ ...rest, clientId: `import:${id}` });
      result.foods += 1;
    } catch (error) {
      failures.push(`food ${food.id}: ${describe(error)}`);
    }
  }

  for (const day of local.logDays ?? []) {
    // The local `LogDay.id` has always been the ISO date; anything else is a
    // hand-edited cache and is skipped rather than guessed at.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day.id)) {
      failures.push(`day ${day.id}: not a date`);
      continue;
    }
    for (const item of day.items) {
      try {
        await createEntry(day.id, {
          name: item.name,
          meta: item.meta,
          kcal: item.kcal,
          p: item.p,
          f: item.f,
          c: item.c,
          price: item.price ?? 0,
          accent: item.accent,
          clientId: `import:${day.id}:${item.id}`,
        });
        result.entries += 1;
      } catch (error) {
        failures.push(`entry ${day.id}/${item.id}: ${describe(error)}`);
      }
    }
  }

  // The weight series is three overlapping windows of the same readings with
  // display labels instead of dates, so only the longest is imported and only
  // the points whose label parses as a real date. "Today" and the seed labels
  // are dropped: inventing a date for them would corrupt the trend fit that
  // the adaptation depends on.
  for (const point of local.weightSeries?.['30D'] ?? []) {
    const date = parseWeightLabel(point.label);
    if (!date) continue;
    try {
      await createWeighIn({ date, weightLb: point.w, note: 'Imported from this device' });
      result.weighIns += 1;
    } catch (error) {
      failures.push(`weigh-in ${point.label}: ${describe(error)}`);
    }
  }

  if (failures.length === 0) {
    await AsyncStorage.setItem(markerKey, new Date().toISOString());
  }
  return result;
}

/** True when this account's cache has already been pushed to the API. */
export async function hasImportedLocalState(uid: string): Promise<boolean> {
  return (await AsyncStorage.getItem(`${IMPORT_MARKER_PREFIX}/${uid}`)) !== null;
}

const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

/**
 * `"Nov 25"` to an ISO date, or null for anything else.
 *
 * The year is the one that puts the date in the past: a `Dec 30` label read on
 * 2 January is last year's weigh-in, not a reading from eleven months ahead
 * that the server would reject anyway.
 */
export function parseWeightLabel(label: string, now = new Date()): string | null {
  const match = /^([A-Za-z]{3})\s+(\d{1,2})$/.exec(label.trim());
  if (!match) return null;
  const month = MONTHS.indexOf(match[1].toLowerCase());
  const day = Number(match[2]);
  if (month < 0 || day < 1 || day > 31) return null;

  let year = now.getFullYear();
  if (new Date(year, month, day).getTime() > now.getTime()) year -= 1;
  const candidate = new Date(year, month, day);
  if (candidate.getMonth() !== month || candidate.getDate() !== day) return null;
  return isoDate(candidate);
}

function describe(error: unknown): string {
  if (error instanceof ApiError) return `${error.code}: ${error.message}`;
  return error instanceof Error ? error.message : String(error);
}

export type { GoalMode, UnitSystem };
