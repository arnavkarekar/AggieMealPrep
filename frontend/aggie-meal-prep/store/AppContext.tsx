import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  FoodItem,
  FoodLogEntry,
  PersistedAppState,
  StrategyConfig,
  StrategyPlan,
  UserProfile,
} from './types';
import { computeStrategyPlan, FOOD_CATALOG, INITIAL_LOG_DAYS, INITIAL_STATE } from './seedData';

const STORAGE_KEY = '@aggiemealprep/state_v1';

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
  /** Re-read persisted state from storage; backs pull-to-refresh. */
  refresh: () => Promise<void>;
  state: PersistedAppState;
  plan: StrategyPlan;
  allFoods: FoodItem[];
  todayTotals: TodayTotals;
  signIn: (identifier?: string) => void;
  signOut: () => void;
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
  const [state, setState] = useState<PersistedAppState>(INITIAL_STATE);
  const [hydrated, setHydrated] = useState(false);

  /**
   * Read persisted state back out of AsyncStorage and merge it over the
   * current state. Used both for first-mount hydration and for pull-to-refresh.
   */
  const hydrateFromStorage = useCallback(async () => {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;

    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    const normalizedLogDays = parsed.logDays?.map((day) => ({
      ...day,
      items: day.items.map((item) => ({
        ...item,
        price:
          typeof item.price === 'number' && Number.isFinite(item.price)
            ? item.price
            : (SEED_ENTRY_PRICES[item.id] ?? 0),
      })),
    }));
    const normalizedCustomFoods = parsed.customFoods?.map((food) => ({
      ...food,
      price: typeof food.price === 'number' && Number.isFinite(food.price) ? food.price : 0,
    }));
    setState((prev) => ({
      ...prev,
      ...parsed,
      profile: { ...prev.profile, ...(parsed.profile || {}) },
      strategy: { ...prev.strategy, ...(parsed.strategy || {}) },
      ...(normalizedLogDays ? { logDays: normalizedLogDays } : {}),
      ...(normalizedCustomFoods ? { customFoods: normalizedCustomFoods } : {}),
    }));
  }, []);

  useEffect(() => {
    hydrateFromStorage()
      .catch(() => {})
      .finally(() => setHydrated(true));
  }, [hydrateFromStorage]);

  /** Re-read persisted state. Rejects on failure so callers can surface it. */
  const refresh = useCallback(async () => {
    await hydrateFromStorage();
  }, [hydrateFromStorage]);

  const persist = (updater: (prev: PersistedAppState) => PersistedAppState) => {
    setState((prev) => {
      const next = updater(prev);
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  };

  const plan = useMemo(() => computeStrategyPlan(state.strategy), [state.strategy]);

  const allFoods = useMemo(
    () => [...FOOD_CATALOG, ...state.customFoods],
    [state.customFoods]
  );

  const todayTotals = useMemo<TodayTotals>(() => {
    const today = state.logDays.find((d) => d.today) || state.logDays[0];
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

  /**
   * Sign in with whatever the user typed. The login form takes a single
   * identifier field, so decide here which profile slot it belongs in rather
   * than making the screen guess: anything with an "@" is an email, anything
   * else is a username.
   */
  const signIn = (identifier?: string) => {
    const trimmed = identifier?.trim();
    persist((prev) => ({
      ...prev,
      isAuthenticated: true,
      profile: trimmed
        ? {
            ...prev.profile,
            ...(trimmed.includes('@') ? { email: trimmed } : { username: trimmed }),
          }
        : prev.profile,
    }));
  };

  const signOut = () => {
    persist((prev) => ({
      ...prev,
      isAuthenticated: false,
    }));
  };

  const completeOnboarding = (updates: {
    profile?: Partial<UserProfile>;
    strategy?: Partial<StrategyConfig>;
  }) => {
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
    persist((prev) => ({
      ...prev,
      logDays: prev.logDays.map((day) =>
        day.today ? { ...day, items: [...day.items, { ...entry, id }] } : day
      ),
    }));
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
      const updateList = (list: { label: string; w: number }[]) => {
        const last = list[list.length - 1];
        if (last && last.label === todayLabel) {
          return [...list.slice(0, -1), { label: todayLabel, w: rounded }];
        }
        return [...list.slice(1), { label: todayLabel, w: rounded }];
      };
      return {
        ...prev,
        profile: { ...prev.profile, currentWeightLb: rounded },
        weightSeries: {
          '7D': updateList(prev.weightSeries['7D']),
          '14D': updateList(prev.weightSeries['14D']),
          '30D': updateList(prev.weightSeries['30D']),
        },
      };
    });
  };

  const resetAllData = () => {
    const resetState: PersistedAppState = {
      ...INITIAL_STATE,
      isAuthenticated: false,
      hasCompletedOnboarding: false,
    };
    setState(resetState);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(resetState)).catch(() => {});
  };

  return (
    <AppContext.Provider
      value={{
        hydrated,
        refresh,
        state,
        plan,
        allFoods,
        todayTotals,
        signIn,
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
