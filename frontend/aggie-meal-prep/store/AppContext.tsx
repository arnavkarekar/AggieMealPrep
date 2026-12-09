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
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { auth } from '@/lib/firebase';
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
 * or an existing account on a second phone. Onboarding runs, because until the
 * Firestore sync lands there is nowhere else for their profile to come from.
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
  /** Re-read persisted state from storage; backs pull-to-refresh. */
  refresh: () => Promise<void>;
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
  const localWrites = useRef(0);
  /** uid whose cache the in-memory state belongs to; null when signed out. */
  const ownerUid = useRef<string | null>(null);

  /**
   * Read persisted state back out of AsyncStorage and merge it over the
   * current state. Used both for first-mount hydration and for pull-to-refresh.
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

  // No mount-time hydrate: which cache to read is not known until Firebase
  // reports who is signed in, so hydration happens in the auth effect below.

  /** Re-read persisted state. Rejects on failure so callers can surface it. */
  const refresh = useCallback(async () => {
    const uid = ownerUid.current;
    if (!uid) return;
    await hydrateFromStorage(uid);
  }, [hydrateFromStorage]);

  useEffect(() => {
    return onAuthStateChanged(auth, (user) => {
      const previousUid = ownerUid.current;
      ownerUid.current = user?.uid ?? null;

      if (!user) {
        // Signing out drops the account from memory entirely. The cache stays
        // on disk under that uid's own key, so returning restores their data
        // while no other account can read it.
        setState(SIGNED_OUT_STATE);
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
      hydrateFromStorage(uid)
        .catch(() => {})
        .finally(() => {
          setHydrated(true);
          setAuthReady(true);
        });
    });
  }, [hydrateFromStorage]);

  const persist = (updater: (prev: PersistedAppState) => PersistedAppState) => {
    localWrites.current += 1;
    setState((prev) => {
      const next = updater(prev);
      const uid = ownerUid.current;
      // Signed out there is no owner to file this under, so it is not written.
      if (uid) {
        AsyncStorage.setItem(storageKeyFor(uid), JSON.stringify(next)).catch(() => {});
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
    persist((prev) => ({
      ...prev,
      isAuthenticated: true,
      hasCompletedOnboarding: true,
      profile: { ...prev.profile, ...(updates.profile || {}) },
      strategy: { ...prev.strategy, ...(updates.strategy || {}) },
    }));
  };

  const updateProfile = (updates: Partial<UserProfile>) => {
    persist((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...updates },
    }));
  };

  const updateStrategy = (updates: Partial<StrategyConfig>) => {
    persist((prev) => ({
      ...prev,
      strategy: { ...prev.strategy, ...updates },
    }));
  };

  const addFoodToToday = (entry: Omit<FoodLogEntry, 'id'>) => {
    const id = `entry_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    persist((prev) => {
      // reconcileLogDays guarantees a row for the real today exists, so a meal
      // logged just after midnight lands on the new day rather than vanishing
      // because no day was flagged `today` any more.
      const days = reconcileLogDays(prev.logDays);
      const today = todayId();
      return {
        ...prev,
        logDays: days.map((day) =>
          day.id === today ? { ...day, items: [...day.items, { ...entry, id }] } : day
        ),
      };
    });
  };

  const updateFoodEntryPrice = (dayId: string, entryId: string, price: number) => {
    const clean = Number.isFinite(price) && price >= 0 ? Math.round(price * 100) / 100 : 0;
    persist((prev) => ({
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
    }));
  };

  const removeFoodEntry = (dayId: string, entryId: string) => {
    persist((prev) => ({
      ...prev,
      logDays: prev.logDays.map((day) =>
        day.id === dayId
          ? { ...day, items: day.items.filter((item) => item.id !== entryId) }
          : day
      ),
    }));
  };

  const addCustomFood = (food: Omit<FoodItem, 'id'>): FoodItem => {
    const newFood: FoodItem = {
      ...food,
      id: `custom_${Date.now()}`,
    };
    persist((prev) => ({
      ...prev,
      customFoods: [newFood, ...prev.customFoods],
    }));
    return newFood;
  };

  const logWeighIn = (weightLb: number) => {
    const rounded = Math.round(weightLb * 10) / 10;
    const todayLabel = 'Today';
    persist((prev) => {
      /**
       * Append today's reading, or replace it if there is already one.
       *
       * The previous version dropped the oldest point on every weigh-in to keep
       * the array a fixed length, which meant a new account — whose series
       * starts empty — could never accumulate a trend at all, and a user who
       * weighed twice in one day lost a day of history. Each range keeps its own
       * cap and simply fills up.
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
          // The first weigh-in of a brand-new account is also the baseline the
          // goal-progress card measures from.
          startWeightLb: prev.profile.startWeightLb || rounded,
        },
        weightSeries: {
          '7D': updateList(prev.weightSeries['7D'], 7),
          '14D': updateList(prev.weightSeries['14D'], 14),
          '30D': updateList(prev.weightSeries['30D'], 30),
        },
      };
    });
  };

  const resetAllData = () => {
    // Unlike signing out, this is meant to destroy the data: delete the
    // account's cache outright rather than overwriting it with a blank state,
    // so signing back in does not resurrect it.
    const uid = ownerUid.current;
    if (uid) {
      AsyncStorage.removeItem(storageKeyFor(uid)).catch(() => {});
    }
    setState(SIGNED_OUT_STATE);
    firebaseSignOut(auth).catch(() => {});
  };

  return (
    <AppContext.Provider
      value={{
        hydrated,
        authReady,
        pendingOnboarding,
        refresh,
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
