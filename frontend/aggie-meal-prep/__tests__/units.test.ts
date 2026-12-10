/**
 * Unit conversion and input parsing.
 *
 * These functions decide what weight gets stored when someone types "68" with
 * the metric toggle on, and a factor the wrong way round here would quietly
 * poison every calorie target downstream. The range checks are tested as hard
 * as the arithmetic, because they are the only thing standing between a fat
 * finger and a 1200 kcal floor.
 */

import {
  cmToInches,
  feetInchesToInches,
  formatHeightValue,
  heightFromInput,
  inchesToCm,
  inchesToFeetInches,
  kgToLb,
  lbToKg,
  weightForDisplay,
  weightFromInput,
  weightUnitLabel,
} from '@/lib/units';

describe('weight conversion', () => {
  it('round trips pounds through kilograms', () => {
    expect(kgToLb(lbToKg(150))).toBeCloseTo(150, 9);
  });

  it('shows 150 lb as 68.0 kg', () => {
    expect(weightForDisplay(150, 'metric')).toBe(68);
    expect(weightForDisplay(150, 'imperial')).toBe(150);
  });

  it('labels the field for the chosen system', () => {
    expect(weightUnitLabel('metric')).toBe('kg');
    expect(weightUnitLabel('imperial')).toBe('lb');
  });
});

describe('weightFromInput', () => {
  it('converts a metric entry to stored pounds', () => {
    expect(weightFromInput('68', 'metric')).toBe(149.9);
  });

  it('passes an imperial entry through', () => {
    expect(weightFromInput('150.4', 'imperial')).toBe(150.4);
  });

  it('accepts a comma decimal separator', () => {
    expect(weightFromInput('68,5', 'metric')).toBe(151);
  });

  it.each([
    ['junk', 'abc'],
    ['empty', ''],
    ['zero', '0'],
    ['negative', '-70'],
  ])('rejects %s', (_label, raw) => {
    expect(weightFromInput(raw, 'imperial')).toBeNull();
  });

  it('rejects a weight outside a human range', () => {
    expect(weightFromInput('900', 'imperial')).toBeNull();
    expect(weightFromInput('30', 'imperial')).toBeNull();
    // 20 kg is 44 lb, under the floor, so the range has to be applied after
    // conversion rather than to the number typed.
    expect(weightFromInput('20', 'metric')).toBeNull();
  });
});

describe('height', () => {
  it('converts inches and centimetres', () => {
    expect(inchesToCm(71)).toBeCloseTo(180.34, 2);
    expect(cmToInches(180)).toBeCloseTo(70.87, 2);
  });

  it('splits and rejoins feet and inches', () => {
    expect(inchesToFeetInches(71)).toEqual({ feet: 5, inches: 11 });
    expect(feetInchesToInches(5, 11)).toBe(71);
  });

  it('parses an imperial entry', () => {
    expect(heightFromInput('imperial', { feet: '5', inches: '11' })).toBe(71);
  });

  it('treats a blank inches box as zero', () => {
    expect(heightFromInput('imperial', { feet: '6', inches: '' })).toBe(72);
  });

  it('rejects an inches value that should have been feet', () => {
    expect(heightFromInput('imperial', { feet: '5', inches: '14' })).toBeNull();
  });

  it('parses a metric entry and rejects an impossible one', () => {
    expect(heightFromInput('metric', { cm: '180' })).toBe(71);
    expect(heightFromInput('metric', { cm: '300' })).toBeNull();
    expect(heightFromInput('metric', { cm: '' })).toBeNull();
  });

  it('formats for display in both systems', () => {
    expect(formatHeightValue(71, 'imperial')).toBe('5\'11"');
    expect(formatHeightValue(71, 'metric')).toBe('180 cm');
  });
});
