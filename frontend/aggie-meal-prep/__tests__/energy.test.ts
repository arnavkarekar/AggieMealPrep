/**
 * Starting expenditure.
 *
 * This is the number every calorie target is derived from on day one, so the
 * female case below is checked against the equation worked by hand:
 * 10(68.04 kg) + 6.25(167.64 cm) − 5(20) − 161 = 1467.15 → 1467.
 */

import {
  ACTIVITY_FACTORS,
  estimateExpenditure,
  estimateExpenditureFromProfile,
  maxSafeWeeklyRate,
  rateWarning,
  restingMetabolicRate,
} from '@/lib/energy';
import { INITIAL_STATE } from '@/store/seedData';

const base = { age: 20, heightInches: 66, weightLb: 150 } as const;

describe('restingMetabolicRate', () => {
  it('matches Mifflin-St Jeor worked by hand', () => {
    expect(restingMetabolicRate({ ...base, sex: 'female' })).toBe(1467);
  });

  it('applies the published male and female constants', () => {
    const female = restingMetabolicRate({ ...base, sex: 'female' });
    const male = restingMetabolicRate({ ...base, sex: 'male' });
    // +5 against −161.
    expect(male - female).toBe(166);
  });

  it('puts an undisclosed sex between the two, not at one end', () => {
    const female = restingMetabolicRate({ ...base, sex: 'female' });
    const male = restingMetabolicRate({ ...base, sex: 'male' });
    const other = restingMetabolicRate({ ...base, sex: 'other' });
    expect(other).toBeGreaterThan(female);
    expect(other).toBeLessThan(male);
  });

  it('subtracts 5 kcal per year of age', () => {
    const young = restingMetabolicRate({ sex: 'male', age: 20, heightInches: 70, weightLb: 170 });
    const older = restingMetabolicRate({ sex: 'male', age: 30, heightInches: 70, weightLb: 170 });
    expect(young - older).toBe(50);
  });

  it('never returns an impossibly low floor', () => {
    expect(restingMetabolicRate({ sex: 'female', age: 99, heightInches: 36, weightLb: 50 })).toBe(
      1000
    );
  });
});

describe('estimateExpenditure', () => {
  it('is the resting rate times the activity factor, to the nearest 10', () => {
    const expected = Math.round((1467 * ACTIVITY_FACTORS.moderate) / 10) * 10;
    expect(estimateExpenditure({ ...base, sex: 'female', activityLevel: 'moderate' })).toBe(
      expected
    );
    expect(estimateExpenditure({ ...base, sex: 'female', activityLevel: 'moderate' })).toBe(2270);
  });

  it('rises with activity level, in order', () => {
    const values = (['sedentary', 'light', 'moderate', 'active'] as const).map((activityLevel) =>
      estimateExpenditure({ ...base, sex: 'male', activityLevel })
    );
    expect(values).toEqual([...values].sort((a, b) => a - b));
    expect(new Set(values).size).toBe(4);
  });

  it('reads a whole profile', () => {
    expect(estimateExpenditureFromProfile(INITIAL_STATE.profile)).toBeGreaterThan(1200);
  });
});

describe('safe rate of loss', () => {
  it('caps at 1 per cent of body weight a week', () => {
    expect(maxSafeWeeklyRate(130)).toBe(1.3);
    expect(maxSafeWeeklyRate(200)).toBe(2);
  });

  it('clamps the cap into a sane band', () => {
    expect(maxSafeWeeklyRate(40)).toBe(0.5);
    expect(maxSafeWeeklyRate(400)).toBe(2);
  });

  it('warns only about losing faster than the cap', () => {
    expect(rateWarning(-1, 200)).toBeNull();
    expect(rateWarning(0.5, 130)).toBeNull();
    expect(rateWarning(0, 130)).toBeNull();
    expect(rateWarning(-1.5, 130)).toContain('1.3');
  });
});
