/**
 * Starting daily energy expenditure.
 *
 * Onboarding told the user "used to estimate your starting daily expenditure"
 * and then handed everybody the same hardcoded 2350 kcal/day, which made the
 * first week's targets wrong for almost every body and the adaptive promise
 * hollow. This module is that estimate.
 *
 * Mifflin-St Jeor for resting metabolic rate — it is the equation that holds up
 * best against measured RMR in non-obese adults, and it needs only the four
 * things onboarding already asks for — multiplied by an activity factor.
 *
 * It is an estimate and nothing more. The real number comes from a fortnight of
 * logged weight against logged intake, which is what the weekly adaptation on
 * the server does; this is only the starting point that adaptation corrects.
 */

import type { UserProfile } from '@/store/types';
import { CM_PER_INCH, lbToKg } from './units';

export type Sex = UserProfile['sex'];
export type ActivityLevel = UserProfile['activityLevel'];

/**
 * Activity multipliers, in the conventional range.
 *
 * `moderate` is the honest default for a student who walks across campus all
 * day and lifts a few times a week. `active` is for someone training most days,
 * not for someone who intends to.
 */
export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
};

export const ACTIVITY_LABELS: Record<ActivityLevel, { title: string; sub: string }> = {
  sedentary: { title: 'Sedentary', sub: 'Desk, classes, little walking' },
  light: { title: 'Lightly active', sub: 'Walking campus, 1–2 workouts a week' },
  moderate: { title: 'Moderately active', sub: 'On your feet daily, 3–5 workouts' },
  active: { title: 'Very active', sub: 'Training most days, or a physical job' },
};

/**
 * Mifflin-St Jeor resting metabolic rate, in kcal/day.
 *
 * The equation is defined for male and female constants only. For a user who
 * selects neither, the midpoint of the two is used: it is the smallest
 * assumption available, it is wrong by at most ~80 kcal either way, and the
 * weekly adaptation closes that gap within a fortnight.
 */
export function restingMetabolicRate(input: {
  sex: Sex;
  age: number;
  heightInches: number;
  weightLb: number;
}): number {
  const kg = lbToKg(input.weightLb);
  const cm = input.heightInches * CM_PER_INCH;
  const base = 10 * kg + 6.25 * cm - 5 * input.age;
  const constant = input.sex === 'male' ? 5 : input.sex === 'female' ? -161 : -78;
  return Math.max(1000, Math.round(base + constant));
}

/** Resting rate times the activity factor, rounded to something readable. */
export function estimateExpenditure(input: {
  sex: Sex;
  age: number;
  heightInches: number;
  weightLb: number;
  activityLevel: ActivityLevel;
}): number {
  const rmr = restingMetabolicRate(input);
  const total = rmr * ACTIVITY_FACTORS[input.activityLevel];
  // To the nearest 10: presenting 2347 implies a precision this does not have.
  return Math.round(total / 10) * 10;
}

/** The same estimate straight from a profile, for re-estimating after an edit. */
export function estimateExpenditureFromProfile(profile: UserProfile): number {
  return estimateExpenditure({
    sex: profile.sex,
    age: profile.age,
    heightInches: profile.heightInches,
    weightLb: profile.currentWeightLb,
    activityLevel: profile.activityLevel,
  });
}

/**
 * Whether a goal rate is safe for this person.
 *
 * A pound a week is a 500 kcal/day deficit, which is fine at 200 lb and
 * aggressive at 130. The cap is 1 % of body weight per week, the usual
 * recommendation, and it exists so the app does not cheerfully hand a small
 * student a 1200 kcal floor.
 */
export function maxSafeWeeklyRate(weightLb: number): number {
  return Math.round(Math.max(0.5, Math.min(2, weightLb * 0.01)) * 10) / 10;
}

export function rateWarning(rate: number, weightLb: number): string | null {
  if (rate >= 0) return null;
  const cap = maxSafeWeeklyRate(weightLb);
  if (Math.abs(rate) <= cap) return null;
  return `Losing ${Math.abs(rate)} lb a week is faster than the usual ${cap} lb limit for your weight. You can still choose it, but expect to be hungry.`;
}
