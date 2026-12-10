import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, type AppStateStatus } from 'react-native';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { clearAuthTokenCache } from '@/lib/api';
import * as sync from '@/lib/sync';
import * as remote from '@/store/remote';
import {
  FoodItem,
  FoodLogEntry,
  PersistedAppState,
  StrategyConfig,
  StrategyPlan,
  UserProfile,
  WeightPoint,
} from './types';
import { computeStrategyPlan, FOOD_CATALOG, INITIAL_LOG_DAYS, INITIAL_STATE } from './seedData';
import { emptyDay, findToday, reconcileLogDays, todayId } from './calendar';

/**
 * App state: the server's rows, cached on the device, written through a queue.
 *
 * Three layers, in the order a screen meets them:
 *
 * 1. **This context** holds the state the UI renders. Every mutation applies
 *    to it immediately, so the interface never waits on a network.
 * 2. **AsyncStorage**, per account, is the cache that makes a cold start
 *    instant and an offline launch possible at all.
 * 3. **`lib/sync.ts`** is the durability layer. A mutation is on disk before it
 *    is attempted and retried until the server has it, which is what keeps a
 *    meal logged in a basement dining hall from being a meal lost.
 *
 * The server is the source of truth, so a successful read replaces local state
 * rather than merging into it — but only once the queue is empty, otherwise a
 * refresh would show the user their own un-synced lunch disappearing.
 */

const STORAGE_PREFIX = '@aggiemealprep/state_v1';

/**
 * The cache key from before data was namespaced per account. Whoever signs in
 * first on this device adopts it, after which it is deleted.
 */
const LEGACY_STORAGE_KEY = STORAGE_PREFIX;

/**
 * Each account caches to its own key. Two people sharing a phone therefore
 * cannot read each other's profile, food log, or weigh-ins: signing in as a
 * different uid reads a different key, with no clearing step to forget.
 */
function storageKeyFor(uid: string): string {
  return `${STORAGE_PREFIX}/${uid}`;
}

/** Baseline with no account attached. */
const SIGNED_OUT_STATE: PersistedAppState = {
  ...INITIAL_STATE,
  isAuthenticated: false,
  hasCompletedOnboarding: false,
  logDays: [],
  customFoods: [],
  weightSeries: { '7D': [], '14D': [], '30D': [] },
};

/**
 * Baseline for an account with nothing cached on this device — a new sign-up,
 * or an existing account on a second phone. Onboarding runs until either the
 * cache or the server says it has already been done.
 */
const FRESH_ACCOUNT_STATE: PersistedAppState = {
  ...INITIAL_STATE,
  isAuthenticated: true,
  hasCompletedOnboarding: false,
  // A new account starts empty. The seed log, weight series and demo profile in
  // seedData.ts exist for the design screens and app/dev.tsx; handing them to a
  // real sign-up showed them somebody else's breakfast and a weight trend they
  // never logged, and made onboarding's "current weight" a lie.
  profile: { ...INITIAL_STATE.profile, fullName: '', username: '', email: '' },
  logDays: [emptyDay(todayId())],
  customFoods: [],
  weightSeries: { '7D': [], '14D': [], '30D': [] },
};

const SEED_ENTRY_PRICES: Record<string, number> = Object.fromEntries(
  INITIAL_LOG_DAYS.flatMap((day) => day.items.map((item) => [item.id, item.price]))
);

interface TodayTotals {
  kcal: number;
  p: number;
  c: number;
  f: number;
  spend: number;
}

interface AppContextValue {
  hydrated: boolean;
  authReady: boolean;
  pendingOnboarding: boolean;
  /** Re-read from the server, or the cache when it cannot be reached. */
  refresh: () => Promise<void>;
  /** What the write queue is doing; drives the offline banner. */
  syncState: sync.SyncState;
  /** True while the first server read of this session is in flight. */
  loadingRemote: boolean;
  /** Set when the last server read failed, so the UI can say "showing cached". */
  remoteError: string | null;
  state: PersistedAppState;
  plan: StrategyPlan;
  allFoods: FoodItem[];
  todayTotals: TodayTotals;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  completeOnboarding: (updates: {
    profile?: Partial<UserProfile>;
    strategy?: Partial<StrategyConfig>;
  }) => void;
  updateProfile: (updates: Partial<UserProfile>) => void;
  updateStrategy: (updates: Partial<StrategyConfig>) => void;
  addFoodToToday: (entry: Omit<FoodLogEntry, 'id'>) => void;
  updateFoodEntryPrice: (dayId: string, entryId: string, price: number) => void;
  removeFoodEntry: (dayId: string, entryId: string) => void;
  addCustomFood: (food: Omit<FoodItem, 'id'>) => FoodItem;
  logWeighIn: (weightLb: number) => void;
  resetAllData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedAppState>({
    ...INITIAL_STATE,
    isAuthenticated: false,
  });
  const [hydrated, setHydrated] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [pendingOnboarding, setPendingOnboarding] = useState(false);
  const [syncState, setSyncState] = useState<sync.SyncState>(sync.getState);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const localWrites = useRef(0);
  /** uid whose cache the in-memory state belongs to; null when signed out. */
  const ownerUid = useRef<string | null>(null);

  useEffect(() => sync.subscribe(setSyncState), []);

  /**
   * Read persisted state back out of AsyncStorage and merge it over the
   * current state. Used for the instant first paint and as the fallback
   * whenever the server cannot be reached.
   */
  const hydrateFromStorage = useCallback(async (uid: string) => {
    const writesAtStart = localWrites.current;
    let raw = await AsyncStorage.getItem(storageKeyFor(uid));

    if (!raw) {
      // First run after the per-account split: adopt the old shared cache for
      // whoever signs in first, then remove it so nobody else inherits it.
      const legacy = await AsyncStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy) {
        await AsyncStorage.setItem(storageKeyFor(uid), legacy);
        await AsyncStorage.removeItem(LEGACY_STORAGE_KEY);
        raw = legacy;
      }
    }

    if (!raw) return;

    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    const normalizedLogDays = parsed.logDays
      ? reconcileLogDays(
          parsed.logDays.map((day) => ({
            ...day,
            items: (day.items ?? []).map((item) => ({
              ...item,
              price:
                typeof item.price === 'number' && Number.isFinite(item.price)
                  ? item.price
                  : (SEED_ENTRY_PRICES[item.id] ?? 0),
            })),
          }))
        )
      : undefined;
    const normalizedCustomFoods = parsed.customFoods?.map((food) => ({
      ...food,
      price: typeof food.price === 'number' && Number.isFinite(food.price) ? food.price : 0,
    }));
    setState((prev) => {
      const keepSession = localWrites.current !== writesAtStart;
      return {
        ...prev,
        ...parsed,
        isAuthenticated: prev.isAuthenticated,
        hasCompletedOnboarding: keepSession
          ? prev.hasCompletedOnboarding
          : (parsed.hasCompletedOnboarding ?? prev.hasCompletedOnboarding),
        profile: {
          ...prev.profile,
          ...(parsed.profile || {}),
          ...(prev.isAuthenticated && prev.profile.email ? { email: prev.profile.email } : {}),
        },
        strategy: { ...prev.strategy, ...(parsed.strategy || {}) },
        ...(normalizedLogDays ? { logDays: normalizedLogDays } : {}),
        ...(normalizedCustomFoods ? { customFoods: normalizedCustomFoods } : {}),
      };
    });
  }, []);

  /** Write the current state to this account's cache. */
  const writeCache = useCallback((next: PersistedAppState) => {
    const uid = ownerUid.current;
    if (!uid) return;
    AsyncStorage.setItem(storageKeyFor(uid), JSON.stringify(next)).catch(() => {});
  }, []);

  /**
   * Replace local state with the server's.
   *
   * Skipped while the queue still holds anything: the server has not seen those
   * writes yet, so adopting its answer would make the user watch their own
   * un-synced lunch vanish. The flush that empties the queue triggers the next
   * read instead.
   */
  const pullRemote = useCallback(
    async (uid: string, { force = false }: { force?: boolean } = {}) => {
      if (!force && sync.pendingCount() > 0) return;
      setLoadingRemote(true);
      try {
        const snapshot = await remote.fetchSnapshot();
        if (ownerUid.current !== uid) return; // signed out or switched mid-flight
        setState((prev) => {
          const next: PersistedAppState = {
            isAuthenticated: true,
            hasCompletedOnboarding: snapshot.hasCompletedOnboarding,
            // Firebase owns the email, not the API.
            profile: { ...snapshot.profile, email: prev.profile.email || snapshot.profile.email },
            strategy: snapshot.strategy,
            logDays: reconcileLogDays(snapshot.logDays),
            customFoods: snapshot.customFoods,
            weightSeries: snapshot.weightSeries,
          };
          writeCache(next);
          return next;
        });
        setRemoteError(null);

        // Ask the server to re-fit expenditure from logged data. It is the
        // other half of the adaptive targets the app promises, and nothing
        // else would ever trigger it — a user who never opens Strategy would
        // keep the formula estimate forever. Safe to call on every read: the
        // server refuses within six days of the last applied correction, and
        // refuses outright on thin data, so this is a no-op until it is not.
        try {
          const adaptation = await remote.adaptStrategy();
          if (adaptation.applied && ownerUid.current === uid) {
            setState((prev) => {
              const next = { ...prev, strategy: adaptation.strategy };
              writeCache(next);
              return next;
            });
          }
        } catch {
          // Adapting is an improvement, not a requirement. A failure here must
          // not make a successful read look like a failed one.
        }
      } catch (error) {
        // A failed read is not a failure for the user: the cache is already on
        // screen. Record it so the UI can admit the data may be stale.
        setRemoteError(error instanceof Error ? error.message : 'Could not reach the server.');
      } finally {
        setLoadingRemote(false);
      }
    },
    [writeCache]
  );

  /** Re-read: push anything queued first, then take the server's answer. */
  const refresh = useCallback(async () => {
    const uid = ownerUid.current;
    if (!uid) return;
    await sync.flushIfReachable();
    if (sync.pendingCount() > 0) {
      // Still offline, or writes that will not go. Fall back to the cache so a
      // pull-to-refresh at least re-reads what is on disk.
      await hydrateFromStorage(uid);
      return;
    }
    await pullRemote(uid, { force: true });
  }, [hydrateFromStorage, pullRemote]);

  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      const previousUid = ownerUid.current;
      ownerUid.current = user?.uid ?? null;

      if (!user) {
        // Signing out drops the account from memory entirely. The cache and the
        // queue stay on disk under that uid's own key, so returning restores
        // both while no other account can read them.
        sync.setOwner(null).catch(() => {});
        clearAuthTokenCache();
        setState(SIGNED_OUT_STATE);
        setRemoteError(null);
        setHydrated(true);
        setAuthReady(true);
        return;
      }

      const uid = user.uid;

      if (previousUid === uid) {
        // Same account, e.g. a token refresh. Nothing to reload.
        setState((prev) => ({
          ...prev,
          isAuthenticated: true,
          profile: user.email ? { ...prev.profile, email: user.email } : prev.profile,
        }));
        setAuthReady(true);
        return;
      }

      // A different account than the state in memory belongs to. Reset before
      // reading its cache, so nothing from the previous user survives even
      // briefly — this is what stopped the next person on a shared phone from
      // seeing the last person's food log.
      setState({
        ...FRESH_ACCOUNT_STATE,
        profile: { ...FRESH_ACCOUNT_STATE.profile, email: user.email ?? '' },
      });
      setHydrated(false);
      setRemoteError(null);

      (async () => {
        // The queue has to know whose it is before anything can be enqueued.
        await sync.setOwner(uid);
        // Cache first: it paints immediately and works with no signal.
        await hydrateFromStorage(uid).catch(() => {});
        setHydrated(true);
        setAuthReady(true);

        // Then the server. The import moves a pre-API device's log up once;
        // it short-circuits on every later launch.
        try {
          await remote.importLocalState(uid);
        } catch {
          // A failed import must not block the read that follows it.
        }
        await sync.flushIfReachable().catch(() => {});
        await pullRemote(uid, { force: true });
      })().catch(() => {
        setHydrated(true);
        setAuthReady(true);
      });
    });
  }, [hydrateFromStorage, pullRemote]);

  /**
   * Flush when the app comes back to the foreground.
   *
   * This is the moment a phone that was in a pocket all afternoon has signal
   * again, and the cheapest place to notice without polling a radio.
   */
  useEffect(() => {
    const onChange = (status: AppStateStatus) => {
      if (status !== 'active' || !ownerUid.current) return;
      sync
        .flushIfReachable()
        .then((result) => {
          if (result && result.sent > 0 && ownerUid.current) {
            return pullRemote(ownerUid.current);
          }
        })
        .catch(() => {});
    };
    const subscription = AppState.addEventListener('change', onChange);
    return () => subscription.remove();
  }, [pullRemote]);

  /**
   * Apply a change locally, cache it, and queue it for the server.
   *
   * The local write is not optimistic in the usual sense — it is the answer.
   * The queue's job is to make the server agree eventually, and it owns the
   * retrying, so nothing here needs to care whether the network exists.
   */
  const persist = (
    updater: (prev: PersistedAppState) => PersistedAppState,
    /**
     * What to send the server. Given the state the update produced, because
     * some mutations (a PUT of the whole strategy, say) need the merged result
     * rather than the caller's patch, and reading it from a closure would read
     * the render before this one.
     */
    mutationFor?: (next: PersistedAppState) => sync.Mutation | undefined
  ) => {
    localWrites.current += 1;
    setState((prev) => {
      const next = updater(prev);
      writeCache(next);
      // Signed out there is no owner to file this under, so nothing is queued.
      const mutation = mutationFor?.(next);
      if (mutation && ownerUid.current) {
        sync.enqueue(mutation).catch(() => {});
      }
      return next;
    });
  };

  const plan = useMemo(() => computeStrategyPlan(state.strategy), [state.strategy]);

  const allFoods = useMemo(
    () => [...FOOD_CATALOG, ...state.customFoods],
    [state.customFoods]
  );

  const todayTotals = useMemo<TodayTotals>(() => {
    const today = findToday(state.logDays);
    if (!today) return { kcal: 0, p: 0, c: 0, f: 0, spend: 0 };
    const totals = today.items.reduce(
      (acc, item) => ({
        kcal: acc.kcal + item.kcal,
        p: acc.p + item.p,
        c: acc.c + item.c,
        f: acc.f + item.f,
        spend: acc.spend + (item.price ?? 0),
      }),
      { kcal: 0, p: 0, c: 0, f: 0, spend: 0 }
    );
    return { ...totals, spend: Math.round(totals.spend * 100) / 100 };
  }, [state.logDays]);

  const signIn = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const signUp = async (email: string, password: string) => {
    setPendingOnboarding(true);
    try {
      const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      // Claim ownership before persisting: onAuthStateChanged may not have run
      // yet, and without this the write would be dropped for want of a key.
      ownerUid.current = credential.user.uid;
      await sync.setOwner(credential.user.uid);
      persist((prev) => ({
        ...prev,
        isAuthenticated: true,
        hasCompletedOnboarding: false,
        profile: {
          ...prev.profile,
          email: credential.user.email || email.trim(),
        },
      }));
    } catch (error) {
      setPendingOnboarding(false);
      throw error;
    }
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const signOut = async () => {
    // One last attempt to hand over anything queued. It is allowed to fail:
    // the queue is on disk under this uid and will flush when they return.
    await sync.flushIfReachable().catch(() => {});
    await firebaseSignOut(auth);
    // No local clean-up here: onAuthStateChanged fires with a null user and
    // resets the in-memory state. Doing it here as well would write the
    // cleared state over the signed-out user's own cache.
  };

  const completeOnboarding = (updates: {
    profile?: Partial<UserProfile>;
    strategy?: Partial<StrategyConfig>;
  }) => {
    setPendingOnboarding(false);
    persist(
      (prev) => ({
        ...prev,
        isAuthenticated: true,
        hasCompletedOnboarding: true,
        profile: { ...prev.profile, ...(updates.profile || {}) },
        strategy: { ...prev.strategy, ...(updates.strategy || {}) },
      }),
      () => ({
        kind: 'bootstrap',
        payload: {
          profile: updates.profile,
          strategy: updates.strategy,
          completeOnboarding: true,
        },
      })
    );
  };

  const updateProfile = (updates: Partial<UserProfile>) => {
    persist(
      (prev) => ({ ...prev, profile: { ...prev.profile, ...updates } }),
      () => ({ kind: 'profile.update', patch: updates })
    );
  };

  const updateStrategy = (updates: Partial<StrategyConfig>) => {
    persist(
      (prev) => ({ ...prev, strategy: { ...prev.strategy, ...updates } }),
      // The whole config, not the patch: the endpoint is a PUT, so sending a
      // partial body would reset whatever was left out.
      (next) => ({ kind: 'strategy.put', config: next.strategy })
    );
  };

  const addFoodToToday = (entry: Omit<FoodLogEntry, 'id'>) => {
    // The queue's id doubles as the entry's local id and the server's
    // idempotency key, so a replay after a crash lands exactly once.
    const clientId = sync.newClientId();
    const date = todayId();
    persist(
      (prev) => {
        // reconcileLogDays guarantees a row for the real today exists, so a
        // meal logged just after midnight lands on the new day rather than
        // vanishing because no day was flagged `today` any more.
        const days = reconcileLogDays(prev.logDays);
        return {
          ...prev,
          logDays: days.map((day) =>
            day.id === date ? { ...day, items: [...day.items, { ...entry, id: clientId }] } : day
          ),
        };
      },
      () => ({
        kind: 'entry.create',
        date,
        input: {
          name: entry.name,
          meta: entry.meta,
          kcal: entry.kcal,
          p: entry.p,
          f: entry.f,
          c: entry.c,
          price: entry.price,
          accent: entry.accent,
          clientId,
        },
      })
    );
  };

  const updateFoodEntryPrice = (dayId: string, entryId: string, price: number) => {
    const clean = Number.isFinite(price) && price >= 0 ? Math.round(price * 100) / 100 : 0;
    persist(
      (prev) => ({
        ...prev,
        logDays: prev.logDays.map((day) =>
          day.id === dayId
            ? {
                ...day,
                items: day.items.map((item) =>
                  item.id === entryId ? { ...item, price: clean } : item
                ),
              }
            : day
        ),
      }),
      () => ({ kind: 'entry.update', entryId, patch: { price: clean } })
    );
  };

  const removeFoodEntry = (dayId: string, entryId: string) => {
    persist(
      (prev) => ({
        ...prev,
        logDays: prev.logDays.map((day) =>
          day.id === dayId
            ? { ...day, items: day.items.filter((item) => item.id !== entryId) }
            : day
        ),
      }),
      () => ({ kind: 'entry.delete', entryId })
    );
  };

  const addCustomFood = (food: Omit<FoodItem, 'id'>): FoodItem => {
    const clientId = sync.newClientId();
    const newFood: FoodItem = { ...food, id: clientId };
    const { id: _ignored, source: _source, ...rest } = newFood;
    persist(
      (prev) => ({ ...prev, customFoods: [newFood, ...prev.customFoods] }),
      () => ({ kind: 'food.create', input: { ...rest, clientId } })
    );
    return newFood;
  };

  const logWeighIn = (weightLb: number) => {
    const rounded = Math.round(weightLb * 10) / 10;
    const todayLabel = 'Today';
    const date = todayId();
    persist(
      (prev) => {
        /**
         * Append today's reading, or replace it if there is already one.
         *
         * The previous version dropped the oldest point on every weigh-in to
         * keep the array a fixed length, which meant a new account — whose
         * series starts empty — could never accumulate a trend at all, and a
         * user who weighed twice in one day lost a day of history. Each range
         * keeps its own cap and simply fills up.
         */
        const updateList = (list: WeightPoint[], cap: number): WeightPoint[] => {
          const last = list[list.length - 1];
          const next =
            last && last.label === todayLabel
              ? [...list.slice(0, -1), { label: todayLabel, w: rounded }]
              : [...list, { label: todayLabel, w: rounded }];
          return next.slice(-cap);
        };
        return {
          ...prev,
          profile: {
            ...prev.profile,
            currentWeightLb: rounded,
            // The first weigh-in of a brand-new account is also the baseline
            // the goal-progress card measures from.
            startWeightLb: prev.profile.startWeightLb || rounded,
          },
          weightSeries: {
            '7D': updateList(prev.weightSeries['7D'], 7),
            '14D': updateList(prev.weightSeries['14D'], 14),
            '30D': updateList(prev.weightSeries['30D'], 30),
          },
        };
      },
      () => ({ kind: 'weighin.create', date, weightLb: rounded })
    );
  };

  const resetAllData = () => {
    // Unlike signing out, this is meant to destroy the data: delete the
    // account's cache outright rather than overwriting it with a blank state,
    // so signing back in does not resurrect it. The queue goes too — a meal
    // still waiting to be sent would otherwise flush back into the account it
    // was just asked to empty.
    const uid = ownerUid.current;
    if (uid) {
      AsyncStorage.removeItem(storageKeyFor(uid)).catch(() => {});
    }
    sync.reset().catch(() => {});
    setState(SIGNED_OUT_STATE);
    clearAuthTokenCache();
    firebaseSignOut(auth).catch(() => {});
  };

  return (
    <AppContext.Provider
      value={{
        hydrated,
        authReady,
        pendingOnboarding,
        refresh,
        syncState,
        loadingRemote,
        remoteError,
        state,
        plan,
        allFoods,
        todayTotals,
        signIn,
        signUp,
        resetPassword,
        signOut,
        completeOnboarding,
        updateProfile,
        updateStrategy,
        addFoodToToday,
        updateFoodEntryPrice,
        removeFoodEntry,
        addCustomFood,
        logWeighIn,
        resetAllData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppState() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppState must be used within AppStateProvider');
  }
  return ctx;
}
