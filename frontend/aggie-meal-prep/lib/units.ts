/**
 * Unit conversion, in one place.
 *
 * The profile stores height in inches and weight in pounds whatever the user's
 * preference is, because a stored number that changes meaning when a toggle
 * flips is a bug waiting to happen. The unit system is presentation: it decides
 * what a field is labelled, what the keyboard expects, and how a typed value is
 * converted on the way in.
 */

import type { UnitSystem } from '@/store/types';

export const LB_PER_KG = 2.2046226218;
export const CM_PER_INCH = 2.54;

export function lbToKg(lb: number): number {
  return lb / LB_PER_KG;
}

export function kgToLb(kg: number): number {
  return kg * LB_PER_KG;
}

export function inchesToCm(inches: number): number {
  return inches * CM_PER_INCH;
}

export function cmToInches(cm: number): number {
  return cm / CM_PER_INCH;
}

/** Label for a weight field, e.g. "Current weight (kg)". */
export function weightUnitLabel(units: UnitSystem): 'lb' | 'kg' {
  return units === 'metric' ? 'kg' : 'lb';
}

export function heightUnitLabel(units: UnitSystem): 'in' | 'cm' {
  return units === 'metric' ? 'cm' : 'in';
}

/** A stored pound value as the number the user should see, rounded for a field. */
export function weightForDisplay(lb: number, units: UnitSystem): number {
  const value = units === 'metric' ? lbToKg(lb) : lb;
  return Math.round(value * 10) / 10;
}

/** The inverse: what the user typed, back to stored pounds. Null if unusable. */
export function weightFromInput(raw: string, units: UnitSystem): number | null {
  const parsed = parseFloat(raw.replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  const lb = units === 'metric' ? kgToLb(parsed) : parsed;
  // A weight outside this range is a typo, not a person. Rejecting here keeps
  // the strategy maths from producing a nonsense target off one fat finger.
  if (lb < 50 || lb > 800) return null;
  return Math.round(lb * 10) / 10;
}

/** Split stored inches into feet and inches, for the imperial two-field form. */
export function inchesToFeetInches(inches: number): { feet: number; inches: number } {
  const total = Math.round(inches);
  return { feet: Math.floor(total / 12), inches: total % 12 };
}

export function feetInchesToInches(feet: number, inches: number): number {
  return feet * 12 + inches;
}

/** Height as the user should see it: "5'11"" or "180 cm". */
export function formatHeightValue(inches: number, units: UnitSystem): string {
  if (units === 'metric') return `${Math.round(inchesToCm(inches))} cm`;
  const { feet, inches: rem } = inchesToFeetInches(inches);
  return `${feet}'${rem}"`;
}

/** What the user typed into a height field, back to stored inches. Null if unusable. */
export function heightFromInput(
  units: UnitSystem,
  raw: { cm?: string; feet?: string; inches?: string }
): number | null {
  if (units === 'metric') {
    const cm = parseFloat((raw.cm ?? '').replace(',', '.'));
    if (!Number.isFinite(cm)) return null;
    const inches = cmToInches(cm);
    return inches >= 36 && inches <= 96 ? Math.round(inches) : null;
  }
  const feet = parseInt(raw.feet ?? '', 10);
  const inches = raw.inches?.trim() ? parseInt(raw.inches, 10) : 0;
  if (!Number.isFinite(feet) || !Number.isFinite(inches)) return null;
  if (inches < 0 || inches > 11) return null;
  const total = feetInchesToInches(feet, inches);
  return total >= 36 && total <= 96 ? total : null;
}
