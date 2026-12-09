/**
 * Dietary preferences and allergens offered in onboarding and in More →
 * Dietary & allergies. Both screens read from here so the two lists can never
 * drift apart.
 *
 * These are presets, not a closed set: the profile stores plain strings, so a
 * user can add anything the list misses. `isCustomTag` tells the two apart
 * when rendering, since custom entries get a remove affordance.
 */

/** Shown first in onboarding; clears every other selection. */
export const NONE_OPTION = 'None';

export const DIETARY_OPTIONS = [
  // Plant-forward
  'Vegetarian',
  'Vegan',
  'Eggetarian',
  'Jain',
  // Partial-meat patterns
  'Chickenatarian',
  'Pescatarian',
  'Flexitarian',
  'No Beef',
  'No Pork',
  'No Red Meat',
  // Faith-based
  'Halal',
  'Kosher',
  // Macro & medical
  'High Protein',
  'Low Carb',
  'Keto',
  'Paleo',
  'Mediterranean',
  'Low Sodium',
  'Low FODMAP',
  'Diabetic-Friendly',
  'Heart-Healthy',
  // Exclusions that are a preference rather than an allergy
  'Gluten-Free',
  'Dairy-Free',
  'Nut-Free',
  'Sugar-Free',
  'No Fried Food',
  'No Caffeine',
  'No Alcohol',
];

export const ALLERGY_OPTIONS = [
  // The nine major allergens recognised by the FDA
  'Peanuts',
  'Tree Nuts',
  'Dairy',
  'Eggs',
  'Fish',
  'Shellfish',
  'Soy',
  'Wheat',
  'Sesame',
  // Common additions, several of them required labelling in the EU/UK
  'Gluten',
  'Corn',
  'Mustard',
  'Celery',
  'Lupin',
  'Molluscs',
  'Sulfites',
  'Gelatin',
  'Nightshades',
  'Avocado',
  'Banana',
  'Kiwi',
  'Mango',
  'Strawberry',
  'Garlic',
  'Onion',
  'Coconut',
  'Pork',
  'Beef',
  'Yeast',
  'MSG',
];

/**
 * Short gloss for the options whose names are not self-explanatory. Rendered
 * under the chip grid for whichever of these the user has selected, so the
 * labels stay short without leaving anyone guessing.
 */
export const DIETARY_NOTES: Record<string, string> = {
  Eggetarian: 'Vegetarian, but eggs are fine',
  Chickenatarian: 'Chicken is the only meat eaten',
  Pescatarian: 'Fish and seafood, no other meat',
  Flexitarian: 'Mostly plant-based, meat occasionally',
  Jain: 'No meat, eggs, or root vegetables',
  'Low FODMAP': 'Limits fermentable carbs that trigger IBS',
};

/** True when a saved tag is something the user typed rather than a preset. */
export function isCustomTag(tag: string, options: string[]): boolean {
  return !options.includes(tag) && tag !== NONE_OPTION;
}

/**
 * Normalise a typed tag: collapse whitespace and cap the length so a stray
 * paste cannot blow out the chip layout. Returns null if nothing usable is
 * left, or if it duplicates an existing entry (case-insensitively).
 */
export function normalizeCustomTag(
  raw: string,
  existing: string[],
  options: string[]
): string | null {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 32);
  if (!cleaned) return null;

  const lower = cleaned.toLowerCase();
  const clash = [...existing, ...options].find((t) => t.toLowerCase() === lower);
  // Re-selecting an existing preset is handled by the caller as a toggle, so
  // hand back the canonical spelling rather than a near-duplicate chip.
  return clash ?? cleaned;
}
