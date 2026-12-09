import {
  FoodItem,
  LogDay,
  PersistedAppState,
  StrategyConfig,
  StrategyPlan,
  WeightPoint,
  WeightRange,
} from './types';

export const FOOD_CATALOG: FoodItem[] = [
  {
    id: 'sbisa-chicken',
    name: 'Grilled chicken breast',
    source: 'Dining halls',
    location: 'Sbisa · Mongolian Grill',
    section: 'Sbisa · Today',
    sectionMeta: 'Mongolian Grill',
    baseUnit: '6 oz',
    altUnit: '100 g',
    altFactor: 0.588,
    kcal: 260,
    p: 48,
    f: 6,
    c: 0,
    price: 3.75,
    dominant: 'p',
  },
  {
    id: 'sbisa-stirfry',
    name: 'Chicken & broccoli stir-fry',
    source: 'Dining halls',
    location: 'Sbisa · Mongolian Grill',
    section: 'Sbisa · Today',
    sectionMeta: 'Mongolian Grill',
    baseUnit: '1 cup',
    altUnit: '100 g',
    altFactor: 0.48,
    kcal: 240,
    p: 24,
    f: 9,
    c: 14,
    price: 3.25,
    dominant: 'p',
  },
  {
    id: 'sbisa-rice',
    name: 'Chicken fried rice',
    source: 'Dining halls',
    location: 'Sbisa · Mongolian Grill',
    section: 'Sbisa · Today',
    sectionMeta: 'Mongolian Grill',
    baseUnit: '1 cup',
    altUnit: '100 g',
    altFactor: 0.52,
    kcal: 330,
    p: 14,
    f: 11,
    c: 42,
    price: 2.75,
    dominant: 'k',
  },
  {
    id: 'duncan-oats',
    name: 'Steel-cut oats & berries',
    source: 'Dining halls',
    location: 'Duncan · Breakfast Bar',
    section: 'Duncan · Today',
    sectionMeta: 'Breakfast Bar',
    baseUnit: '1 cup',
    altUnit: '100 g',
    altFactor: 0.44,
    kcal: 180,
    p: 6,
    f: 3,
    c: 32,
    price: 2.25,
    dominant: 'k',
  },
  {
    id: 'duncan-salmon',
    name: 'Baked salmon fillet',
    source: 'Dining halls',
    location: 'Duncan · Chef Line',
    section: 'Duncan · Today',
    sectionMeta: 'Chef Line',
    baseUnit: '5 oz',
    altUnit: '100 g',
    altFactor: 0.705,
    kcal: 300,
    p: 32,
    f: 18,
    c: 0,
    price: 5.5,
    dominant: 'p',
  },
  {
    id: 'cfa-sandwich',
    name: 'Grilled chicken sandwich',
    source: 'Restaurants',
    location: 'Chick-fil-A · MSC',
    section: 'Restaurants · Northgate & MSC',
    sectionMeta: 'MSC',
    baseUnit: '1 sandwich',
    altUnit: '100 g',
    altFactor: 0.45,
    kcal: 420,
    p: 43,
    f: 15,
    c: 40,
    price: 6.49,
    dominant: 'p',
  },
  {
    id: 'cfa-nuggets',
    name: 'Grilled nuggets',
    source: 'Restaurants',
    location: 'Chick-fil-A · MSC',
    section: 'Restaurants · Northgate & MSC',
    sectionMeta: 'MSC',
    baseUnit: '8 ct',
    altUnit: '12 ct',
    altFactor: 1.5,
    kcal: 130,
    p: 25,
    f: 3,
    c: 1,
    price: 5.89,
    dominant: 'p',
  },
  {
    id: 'my-alfredo',
    name: "Mom's chicken alfredo",
    source: 'My Foods',
    location: 'My Foods · 350 g bowl',
    section: 'My Foods',
    sectionMeta: 'Saved recipe',
    baseUnit: '1 bowl',
    altUnit: '0.5 bowl',
    altFactor: 0.5,
    kcal: 610,
    p: 34,
    f: 22,
    c: 58,
    price: 3.8,
    dominant: 'k',
  },
  {
    id: 'my-shake',
    name: 'Whey isolate shake',
    source: 'My Foods',
    location: 'My Foods · 1 scoop',
    section: 'My Foods',
    sectionMeta: 'Saved recipe',
    baseUnit: '1 scoop',
    altUnit: '2 scoops',
    altFactor: 2.0,
    kcal: 130,
    p: 27,
    f: 1,
    c: 2,
    price: 1.5,
    dominant: 'p',
  },
];

export const INITIAL_LOG_DAYS: LogDay[] = [
  {
    id: '2025-11-25',
    dayNum: '25',
    dow: 'Tue',
    today: true,
    items: [
      {
        id: 'e1',
        name: 'Egg White & Spinach Scramble',
        meta: '7:42 AM · Duncan',
        kcal: 230,
        p: 28,
        f: 5,
        c: 6,
        price: 2.75,
        accent: 'k',
      },
      {
        id: 'e2',
        name: 'Steel-Cut Oats, 1 cup',
        meta: '7:45 AM · Duncan',
        kcal: 180,
        p: 6,
        f: 3,
        c: 32,
        price: 2.25,
        accent: 'k',
      },
      {
        id: 'e3',
        name: 'Grilled Chicken Burrito Bowl',
        meta: '12:18 PM · Chipotle',
        kcal: 520,
        p: 49,
        f: 24,
        c: 57,
        price: 10.95,
        accent: 'p',
      },
      {
        id: 'e4',
        name: 'Baked Salmon, 5oz',
        meta: '6:30 PM · Duncan',
        kcal: 235,
        p: 32,
        f: 18,
        c: 0,
        price: 5.5,
        accent: 'p',
      },
      {
        id: 'e5',
        name: 'Protein Shake',
        meta: '6:32 PM · My Foods',
        kcal: 130,
        p: 27,
        f: 1,
        c: 2,
        price: 1.5,
        accent: 'f',
      },
    ],
  },
  {
    id: '2025-11-24',
    dayNum: '24',
    dow: 'Mon',
    today: false,
    items: [
      {
        id: 'e6',
        name: 'Overnight Oats',
        meta: '7:30 AM · My Foods',
        kcal: 310,
        p: 18,
        f: 7,
        c: 42,
        price: 1.85,
        accent: 'brand',
      },
      {
        id: 'e7',
        name: 'Chicken Caesar Wrap',
        meta: '12:40 PM · Sbisa',
        kcal: 460,
        p: 36,
        f: 18,
        c: 38,
        price: 4.5,
        accent: 'brand',
      },
      {
        id: 'e8',
        name: 'Roasted Salmon',
        meta: '6:45 PM · Duncan',
        kcal: 340,
        p: 34,
        f: 20,
        c: 4,
        price: 5.5,
        accent: 'brand',
      },
    ],
  },
  {
    id: '2025-11-23',
    dayNum: '23',
    dow: 'Sun',
    today: false,
    items: [
      {
        id: 'e9',
        name: 'Greek Yogurt Bowl',
        meta: '8:10 AM · My Foods',
        kcal: 240,
        p: 22,
        f: 4,
        c: 28,
        price: 2.4,
        accent: 'brand',
      },
      {
        id: 'e10',
        name: 'Turkey Club, Panera',
        meta: '1:05 PM · Restaurant',
        kcal: 480,
        p: 31,
        f: 19,
        c: 44,
        price: 9.49,
        accent: 'brand',
      },
    ],
  },
];

export const INITIAL_WEIGHT_SERIES: Record<WeightRange, WeightPoint[]> = {
  '7D': [
    { label: 'Nov 19', w: 165.4 },
    { label: 'Nov 20', w: 165.1 },
    { label: 'Nov 21', w: 165.3 },
    { label: 'Nov 22', w: 164.8 },
    { label: 'Nov 23', w: 164.5 },
    { label: 'Nov 24', w: 164.9 },
    { label: 'Nov 25', w: 164.2 },
  ],
  '14D': [
    { label: 'Nov 12', w: 166.8 },
    { label: 'Nov 14', w: 166.2 },
    { label: 'Nov 16', w: 166.5 },
    { label: 'Nov 18', w: 165.6 },
    { label: 'Nov 20', w: 165.1 },
    { label: 'Nov 22', w: 164.8 },
    { label: 'Nov 24', w: 164.9 },
    { label: 'Nov 25', w: 164.2 },
  ],
  '30D': [
    { label: 'Oct 27', w: 168.4 },
    { label: 'Nov 01', w: 167.9 },
    { label: 'Nov 05', w: 167.2 },
    { label: 'Nov 09', w: 166.9 },
    { label: 'Nov 13', w: 166.3 },
    { label: 'Nov 17', w: 165.7 },
    { label: 'Nov 21', w: 165.1 },
    { label: 'Nov 25', w: 164.2 },
  ],
};

export const INITIAL_STATE: PersistedAppState = {
  isAuthenticated: true,
  hasCompletedOnboarding: true,
  profile: {
    fullName: 'Jordan Ramirez',
    username: 'jramirez',
    email: 'jramirez@tamu.edu',
    sex: 'male',
    age: 20,
    heightInches: 68, // 5'8"
    startWeightLb: 178,
    currentWeightLb: 164.2,
    goalWeightLb: 150,
    activityLevel: 'moderate',
    dietaryTags: ['Vegetarian'],
    allergies: ['Peanuts'],
    units: 'imperial',
    mealReminders: true,
  },
  strategy: {
    goal: 'lose',
    rate: -1.0,
    expenditure: 2350,
  },
  logDays: INITIAL_LOG_DAYS,
  customFoods: [],
  weightSeries: INITIAL_WEIGHT_SERIES,
};

export function computeStrategyPlan({
  goal = 'lose',
  rate = -1.0,
  expenditure = 2350,
}: StrategyConfig): StrategyPlan {
  const delta = goal === 'maintain' ? 0 : Math.round(rate * 500);
  const target = Math.max(1200, expenditure + delta);
  const protein = goal === 'build' ? 175 : 165;
  const fat = Math.round((target * 0.3) / 9);
  const carbs = Math.max(40, Math.round((target - protein * 4 - fat * 9) / 4));

  const rateText = Math.abs(rate) % 1 === 0 ? Math.abs(rate).toFixed(0) : Math.abs(rate).toFixed(1);
  const goalChip =
    goal === 'maintain'
      ? 'Goal: Maintain weight'
      : goal === 'build'
        ? `Goal: Gain ${rateText} lb / week`
        : `Goal: Lose ${rateText} lb / week`;

  const op: '−' | '+' = delta < 0 ? '−' : '+';
  const opLabel: 'Deficit' | 'Adjustment' | 'Surplus' =
    delta < 0 ? 'Deficit' : delta === 0 ? 'Adjustment' : 'Surplus';
  const pH = Math.max(24, Math.min(54, Math.round((protein / 200) * 54)));
  const fH = Math.max(18, Math.min(40, Math.round((fat / 100) * 40)));

  return { delta, target, protein, fat, carbs, goalChip, op, opLabel, pH, fH };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatWeight(lb: number, units: 'imperial' | 'metric'): string {
  if (units === 'metric') {
    return `${(lb * 0.453592).toFixed(1)} kg`;
  }
  return `${lb.toFixed(1)} lb`;
}

export function formatWeightNumber(lb: number, units: 'imperial' | 'metric'): string {
  if (units === 'metric') {
    return (lb * 0.453592).toFixed(1);
  }
  return lb.toFixed(1);
}

export function formatHeight(inches: number, units: 'imperial' | 'metric'): string {
  if (units === 'metric') {
    return `${Math.round(inches * 2.54)} cm`;
  }
  const ft = Math.floor(inches / 12);
  const rem = Math.round(inches % 12);
  return `${ft}'${rem}"`;
}

export function formatPrice(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  return `$${safe.toFixed(2)}`;
}
