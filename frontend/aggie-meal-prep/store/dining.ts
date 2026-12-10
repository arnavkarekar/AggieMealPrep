/**
 * The campus dining catalogue, as the client sees it.
 *
 * `/api/dining/` serves curated dishes whose first fifteen keys are exactly
 * `FoodItem`, so a search result drops straight into the Add Food list with no
 * translation. The keys after those fifteen are the honesty layer, and this
 * module's job is to keep them attached rather than flatten them away:
 *
 * - **`macrosEstimated`** — most dining-hall dishes publish no nutrition at
 *   all, so their macros were inferred from the dish name and portion. A
 *   tracker that shows an inferred 551 kcal identically to a measured one is
 *   lying by omission, and `DiningFood` carries the distinction so the UI can
 *   label it.
 * - **`allergensUnknown`** — an empty allergen list usually means the location
 *   published nothing, not that the dish is free of anything. Treating the two
 *   the same is the one mistake in this app that could put someone in hospital.
 * - **`priceBasis`** — a dining-hall price is a modelled share of a meal
 *   swipe, not a till price, and `priceNote` says so in words.
 */

import { api, type Page } from '@/lib/api';
import type { FoodItem, FoodSource } from './types';

export type MacroSource = 'measured' | 'estimated' | 'unknown';
export type MacroConfidence = 'high' | 'medium' | 'low' | 'none';
export type AllergenConfidence = 'declared' | 'inferred' | 'unknown';
export type PriceBasis = 'swipe_share' | 'retail_estimate' | 'free';
export type FoodCategory = 'food' | 'drink' | 'condiment';

/** A curated dish: a `FoodItem` plus everything the UI needs to be honest. */
export interface DiningFood extends FoodItem {
  locationId: number;
  category: FoodCategory;
  fiber: number | null;
  sodium: number | null;
  macroSource: MacroSource;
  macroConfidence: MacroConfidence;
  macrosEstimated: boolean;
  priceBasis: PriceBasis;
  priceNote: string;
  tags: string[];
  allergens: string[];
  allergensPossible: string[];
  allergenConfidence: AllergenConfidence;
  allergensUnknown: boolean;
  servingGrams: number | null;
  onMenu: boolean;
  timesSeen: number;
  lastSeen: string | null;
}

export interface DiningLocation {
  id: number;
  externalId: string;
  name: string;
  area: string;
  servesMenus: boolean;
  /** `null` when the feed published no hours, which is not the same as closed. */
  isOpen: boolean | null;
  statusMessage: string;
  cuisines: string[];
  paysWithSwipe: boolean | null;
  allYouCareToEat: boolean;
  foodSource: FoodSource;
  curatedFoodCount: number;
  hours: unknown[];
}

export interface LocationsResponse {
  count: number;
  areas: string[];
  results: DiningLocation[];
}

export interface MenuStation {
  name: string;
  items: DiningFood[];
}

export interface MenuPeriod {
  name: string;
  stations: MenuStation[];
}

export interface MenuLocation {
  locationId: number;
  name: string;
  quality: 'ok' | 'empty' | 'misassigned';
  allYouCareToEat: boolean;
  periods: MenuPeriod[];
}

export interface MenuResponse {
  date: string;
  locations: MenuLocation[];
}

export interface FoodSearchOptions {
  q?: string;
  location?: string | number;
  area?: string;
  tag?: string;
  /** Drops dishes that declare it, might contain it, *or* published nothing. */
  excludeAllergen?: string;
  minProtein?: number;
  maxKcal?: number;
  maxPrice?: number;
  source?: FoodSource;
  category?: FoodCategory;
  onMenu?: boolean;
  hasMacros?: boolean;
  limit?: number;
  offset?: number;
}

export async function fetchDiningLocations(
  options: { area?: string; servesMenus?: boolean; openNow?: boolean } = {}
): Promise<LocationsResponse> {
  return api.get<LocationsResponse>('/api/dining/locations/', {
    query: {
      area: options.area,
      serves_menus: options.servesMenus,
      open_now: options.openNow,
    },
  });
}

/** A day's menu. Omit `date` for the newest the server holds. */
export async function fetchMenu(
  options: { date?: string; location?: string | number; includeDrinks?: boolean } = {}
): Promise<MenuResponse> {
  return api.get<MenuResponse>('/api/dining/menus/', {
    query: {
      date: options.date,
      location: options.location,
      include: options.includeDrinks ? 'all' : undefined,
    },
  });
}

export async function searchDiningFoods(
  options: FoodSearchOptions = {},
  signal?: AbortSignal
): Promise<Page<DiningFood>> {
  return api.get<Page<DiningFood>>('/api/dining/foods/', {
    signal,
    query: {
      q: options.q,
      location: options.location,
      area: options.area,
      tag: options.tag,
      exclude_allergen: options.excludeAllergen,
      min_protein: options.minProtein,
      max_kcal: options.maxKcal,
      max_price: options.maxPrice,
      source: options.source,
      category: options.category,
      on_menu: options.onMenu,
      has_macros: options.hasMacros,
      limit: options.limit ?? 30,
      offset: options.offset ?? 0,
    },
  });
}

/**
 * Short label for how much to trust a dish's macros, or null when it is
 * measured and there is nothing to warn about.
 */
export function macroCaveat(food: Pick<DiningFood, 'macroSource' | 'macroConfidence'>): string | null {
  if (food.macroSource === 'measured') return null;
  if (food.macroSource === 'unknown') return 'No nutrition published';
  return food.macroConfidence === 'low' ? 'Rough estimate' : 'Estimated';
}

/**
 * What to say about allergens.
 *
 * Deliberately never returns "none" or "safe" for an empty list: the only case
 * where an empty list means anything is when the location actually declared
 * its allergens, and even then it is a claim by someone else.
 */
export function allergenSummary(
  food: Pick<DiningFood, 'allergens' | 'allergensPossible' | 'allergenConfidence'>
): string {
  const listed = [...food.allergens, ...food.allergensPossible.map((a) => `${a}?`)];
  if (listed.length > 0) {
    const prefix = food.allergenConfidence === 'inferred' ? 'May contain' : 'Contains';
    return `${prefix}: ${listed.join(', ')}`;
  }
  return food.allergenConfidence === 'declared'
    ? 'No allergens declared by the kitchen'
    : 'Allergens not published — ask at the counter';
}

/**
 * Does this dish clash with what the user avoids?
 *
 * Used to mark rather than hide: a student with a peanut allergy still needs to
 * see that a dish exists, and silently filtering it out would make an unknown
 * dish indistinguishable from one that was never served.
 */
export function allergenConflict(food: DiningFood, allergies: string[]): string[] {
  if (allergies.length === 0) return [];
  const avoid = new Set(allergies.map((a) => a.toLowerCase()));
  return [...food.allergens, ...food.allergensPossible].filter((a) => avoid.has(a.toLowerCase()));
}
