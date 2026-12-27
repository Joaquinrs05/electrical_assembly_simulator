import { describe, expect, it } from 'vitest';
import { isFields, isNumber, parseJson } from './json';

describe('parseJson', () => {
  it('gives the data in a text, or nothing if it is not JSON', () => {
    expect(parseJson('{"a":[1,null]}')).toEqual({ a: [1, null] });
    expect(parseJson('null')).toBeNull();
    expect(parseJson('{"a":')).toBeUndefined();
    expect(parseJson('')).toBeUndefined();
  });
});

describe('isFields', () => {
  it('takes an object, and not a list or a bare value', () => {
    expect(isFields({ a: 1 })).toBe(true);
    for (const other of [[], null, undefined, 'a', 3]) {
      expect(isFields(other)).toBe(false);
    }
  });
});

describe('isNumber', () => {
  it('takes only finite numbers', () => {
    expect(isNumber(0)).toBe(true);
    for (const other of [Number.NaN, Number.POSITIVE_INFINITY, '1', null]) {
      expect(isNumber(other)).toBe(false);
    }
  });
});
