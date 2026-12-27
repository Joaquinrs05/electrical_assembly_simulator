import { describe, expect, it } from 'vitest';
import { tapTolerance } from './gestures';

describe('tapTolerance', () => {
  it('gives a finger more room to tap than a mouse', () => {
    expect(tapTolerance({ pointerType: 'touch' })).toBe(10);
    expect(tapTolerance({ pointerType: 'mouse' })).toBe(5);
  });
});
