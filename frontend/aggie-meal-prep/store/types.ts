export type GoalMode = 'lose' | 'maintain' | 'build';
export type FoodSource = 'Dining halls' | 'Restaurants' | 'My Foods';
export type MacroAccent = 'k' | 'p' | 'f' | 'c' | 'brand';
export type UnitSystem = 'imperial' | 'metric';
export type Sex = 'male' | 'female' | 'other';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active';
export type WeightRange = '7D' | '14D' | '30D';

export interface FoodItem {
  id: string;
  name: string;
  source: FoodSource;
  location: string;
  section: string;
  sectionMeta: string;
  baseUnit: string;
  altUnit: string;
  altFactor: number;
  kcal: number;
  p: number;
  f: number;
  c: number;
  price: number; // USD per baseUnit
  dominant: MacroAccent;
}

export interface FoodLogEntry {
  id: string;
  name: string;
  meta: string;
  kcal: number;
  p: number;
  f: number;
  c: number;
  price: number; // USD
  accent: MacroAccent;
}

export interface LogDay {
  id: string;
  dayNum: string;
  dow: string;
  today: boolean;
  items: FoodLogEntry[];
}

export interface WeightPoint {
  label: string;
  w: number;
}

export interface UserProfile {
  fullName: string;
  username: string;
  email: string;
  sex: Sex;
  age: number;
  heightInches: number;
  startWeightLb: number;
  currentWeightLb: number;
  goalWeightLb: number;
  activityLevel: ActivityLevel;
  dietaryTags: string[];
  allergies: string[];
  units: UnitSystem;
  mealReminders: boolean;
}

export interface StrategyConfig {
  goal: GoalMode;
  rate: number; // lb/week, negative for lose, 0 for maintain, positive for build
  expenditure: number; // kcal/day
}

export interface StrategyPlan {
  delta: number;
  target: number;
  protein: number;
  fat: number;
  carbs: number;
  goalChip: string;
  op: '−' | '+';
  opLabel: 'Deficit' | 'Adjustment' | 'Surplus';
  pH: number;
  fH: number;
}

export interface PersistedAppState {
  isAuthenticated: boolean;
  hasCompletedOnboarding: boolean;
  profile: UserProfile;
  strategy: StrategyConfig;
  logDays: LogDay[];
  customFoods: FoodItem[];
  weightSeries: Record<WeightRange, WeightPoint[]>;
}
