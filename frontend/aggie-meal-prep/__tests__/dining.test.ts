/**
 * The honesty helpers for curated dining data.
 *
 * These are the highest-stakes pure functions in the client. Most dining-hall
 * dishes publish no nutrition and no allergens, and the whole point of these
 * three functions is that "we do not know" never gets rendered as "it is fine".
 * A regression here is the one bug in this app that could put someone in
 * hospital, so the tests are written as claims about safety rather than about
 * strings.
 */

import { allergenConflict, allergenSummary, macroCaveat, type DiningFood } from '@/store/dining';

function food(overrides: Partial<DiningFood> = {}): DiningFood {
  return {
    id: 'test-dish-0000000000',
    name: 'Test dish',
    source: 'Dining halls',
    location: 'Sbisa Dining Hall (North Campus)',
    section: 'Everyday',
    sectionMeta: 'Dining Halls',
    baseUnit: '1 serving',
    altUnit: '100 g',
    altFactor: 0.4,
    kcal: 400,
    p: 30,
    f: 12,
    c: 40,
    price: 5,
    dominant: 'p',
    locationId: 2,
    category: 'food',
    fiber: 3,
    sodium: 600,
    macroSource: 'measured',
    macroConfidence: 'high',
    macrosEstimated: false,
    priceBasis: 'swipe_share',
    priceNote: '',
    tags: [],
    allergens: [],
    allergensPossible: [],
    allergenConfidence: 'declared',
    allergensUnknown: false,
    servingGrams: 240,
    onMenu: true,
    timesSeen: 3,
    lastSeen: '2026-12-09',
    ...overrides,
  };
}

describe('macroCaveat', () => {
  it('says nothing when the numbers were measured', () => {
    expect(macroCaveat(food())).toBeNull();
  });

  it('marks an estimate as an estimate', () => {
    expect(macroCaveat(food({ macroSource: 'estimated', macroConfidence: 'medium' }))).toBe(
      'Estimated'
    );
  });

  it('is blunter about a low-confidence estimate', () => {
    expect(macroCaveat(food({ macroSource: 'estimated', macroConfidence: 'low' }))).toBe(
      'Rough estimate'
    );
  });

  it('admits when nothing was published at all', () => {
    expect(macroCaveat(food({ macroSource: 'unknown', macroConfidence: 'none' }))).toBe(
      'No nutrition published'
    );
  });
});

describe('allergenSummary', () => {
  it('never claims an unpublished dish is free of anything', () => {
    const summary = allergenSummary(
      food({ allergens: [], allergensPossible: [], allergenConfidence: 'unknown' })
    );
    expect(summary).toBe('Allergens not published — ask at the counter');
    expect(summary.toLowerCase()).not.toContain('none');
    expect(summary.toLowerCase()).not.toContain('free');
    expect(summary.toLowerCase()).not.toContain('safe');
  });

  it('distinguishes an empty declared list from an unpublished one', () => {
    expect(allergenSummary(food({ allergenConfidence: 'declared' }))).toBe(
      'No allergens declared by the kitchen'
    );
  });

  it('attributes a declared list to the kitchen', () => {
    expect(
      allergenSummary(food({ allergens: ['Peanuts', 'Soy'], allergenConfidence: 'declared' }))
    ).toBe('Contains: Peanuts, Soy');
  });

  it('hedges a list that was inferred from ingredient text', () => {
    expect(allergenSummary(food({ allergens: ['Wheat'], allergenConfidence: 'inferred' }))).toBe(
      'May contain: Wheat'
    );
  });

  it('marks a may-contain separately from a contains', () => {
    const summary = allergenSummary(
      food({
        allergens: ['Dairy'],
        allergensPossible: ['Tree Nuts'],
        allergenConfidence: 'declared',
      })
    );
    expect(summary).toBe('Contains: Dairy, Tree Nuts?');
  });
});

describe('allergenConflict', () => {
  it('finds nothing when the user has set no allergies', () => {
    expect(allergenConflict(food({ allergens: ['Peanuts'] }), [])).toEqual([]);
  });

  it('flags a declared allergen the user avoids', () => {
    expect(allergenConflict(food({ allergens: ['Peanuts'] }), ['Peanuts'])).toEqual(['Peanuts']);
  });

  it('flags a may-contain too — a maybe is a conflict', () => {
    expect(allergenConflict(food({ allergensPossible: ['Peanuts'] }), ['Peanuts'])).toEqual([
      'Peanuts',
    ]);
  });

  it('matches regardless of case', () => {
    expect(allergenConflict(food({ allergens: ['Tree Nuts'] }), ['tree nuts'])).toEqual([
      'Tree Nuts',
    ]);
  });

  it('does not flag an unrelated allergen', () => {
    expect(allergenConflict(food({ allergens: ['Soy'] }), ['Peanuts'])).toEqual([]);
  });

  it('reports every clash, not just the first', () => {
    expect(
      allergenConflict(food({ allergens: ['Soy'], allergensPossible: ['Wheat'] }), [
        'Soy',
        'Wheat',
      ])
    ).toEqual(['Soy', 'Wheat']);
  });
});
