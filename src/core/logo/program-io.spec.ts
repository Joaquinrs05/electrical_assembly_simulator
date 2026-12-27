import { describe, expect, it } from 'vitest';
import { LAST_CLOCK_S } from './calendar';
import { parseProgram } from './program-io';

const at = { x: 0, y: 0 };

/** An on-delay saved with these parameters, as read back. */
function params(saved: Readonly<Record<string, number>>) {
  const block = { id: 'B001', kind: 'on-delay', inputs: [null], params: saved, at };
  return parseProgram({ blocks: [block] })?.blocks[0]?.params;
}

describe('parseProgram: values', () => {
  it('keeps a parameter the LOGO takes', () => {
    expect(params({ delayS: 7 })).toEqual({ delayS: 7 });
  });

  it('gives a missing or impossible parameter its default, and drops an unknown one', () => {
    expect(params({})).toEqual({ delayS: 3 });
    expect(params({ delayS: -1, other: 4 })).toEqual({ delayS: 3 });
  });

  it('repairs the number of an input the LOGO does not have', () => {
    const block = { id: 'B001', kind: 'input', inputs: [], params: { number: 99 }, at };
    expect(parseProgram({ blocks: [block] })?.blocks[0]?.params).toEqual({ number: 1 });
  });

  it('refuses a clock outside its calendar', () => {
    expect(parseProgram({ blocks: [], clockS: LAST_CLOCK_S })).not.toBeNull();
    expect(parseProgram({ blocks: [], clockS: LAST_CLOCK_S + 1 })).toBeNull();
    expect(parseProgram({ blocks: [], clockS: 1e300 })).toBeNull();
  });
});
