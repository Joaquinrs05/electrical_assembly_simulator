import { describe, expect, it } from 'vitest';
import { isValidLabel, labelNames, sameName } from './labels';

describe('labels', () => {
  it('splits a label into its names, without the schematic dash and in capitals', () => {
    expect(labelNames('K1')).toEqual(['K1']);
    expect(labelNames('-Km1')).toEqual(['KM1']);
    expect(labelNames('P/M')).toEqual(['P', 'M']);
    expect(labelNames(' l1 / l2 ')).toEqual(['L1', 'L2']);
  });

  it('compares names the way the schematic and the panel write them', () => {
    expect(sameName('-K1', 'k1')).toBe(true);
    expect(sameName('-Paro', 'PARO')).toBe(true);
    expect(sameName('K1', 'K11')).toBe(false);
  });

  it('accepts letters, digits, dots, dashes and slashes between names', () => {
    expect(isValidLabel('KM1')).toBe(true);
    expect(isValidLabel('Paro')).toBe(true);
    expect(isValidLabel('S1.2')).toBe(true);
    expect(isValidLabel('L1/L2/L3')).toBe(true);
    expect(isValidLabel('Ñ1')).toBe(true);
    expect(isValidLabel('')).toBe(false);
    expect(isValidLabel('K 1')).toBe(false);
    expect(isValidLabel('-K1')).toBe(false);
    expect(isValidLabel('ABCDEFGHIJKLM')).toBe(false);
  });
});
