import { describe, expect, it } from 'vitest';
import { bits, block, numbers, play, rig } from './test-logo';

const on = [1];
const wait = (dtS: number, ...inputs: number[]) => ({ on: inputs, dtS });

describe('timers of the LOGO manual', () => {
  it('retentive on-delay: one press starts it, it stays on until R', () => {
    const logo = rig(block('b', 'retentive-on-delay', ['i1', 'i2'], { delayS: 3 }));
    expect(bits(logo, [{ on }, wait(2), { on }, wait(1), wait(50), { on: [2] }, wait(9)])).toBe(
      '0001100',
    );
  });

  it('wiping relay: has a trigger and no reset, as LOGO!Soft draws it', () => {
    const logo = rig(block('b', 'wiping', ['i1'], { delayS: 3 }));
    expect(bits(logo, [{ on }, wait(2, 1), wait(1, 1), {}, { on }, {}])).toBe('110010');
  });

  it('edge-triggered wiping relay: N pulses of TH after pauses of TL, even if Trg goes', () => {
    const logo = rig(block('b', 'edge-wiping', ['i1', 'i2'], { offS: 2, onS: 1, pulses: 2 }));
    expect(bits(logo, [{ on }, wait(1.5), wait(0.5), wait(1), wait(2), wait(1), wait(2)])).toBe(
      '0010100',
    );
    // Pressing again before it ends starts over, and R stops it.
    expect(bits(logo, [{ on }, wait(2), wait(0), { on }, wait(2), { on: [2] }])).toBe('011010');
  });

  it('asynchronous pulse generator: TH on, TL off, and Inv turns it over while it runs', () => {
    const logo = rig(block('b', 'pulse-generator', ['i1', 'i2'], { onS: 2, offS: 1 }));
    expect(
      bits(logo, [{}, { on }, wait(1.9, 1), wait(0.1, 1), wait(1, 1), { on: [1, 2] }, { on: [2] }]),
    ).toBe('0110100');
    const still = rig(block('b', 'pulse-generator', ['i1'], { onS: 0, offS: 0 }));
    expect(bits(still, [{ on }, wait(1, 1)])).toBe('00');
  });

  it('random generator: switches within TH and back within TL, the same way every time', () => {
    const logo = rig(block('b', 'random', ['i1'], { onS: 5, offS: 5 }));
    const steps = [{ on }, wait(5, 1), {}, wait(5)];
    expect(bits(logo, steps)).toBe('0110');
    const fine = [{ on }, ...Array.from({ length: 50 }, () => wait(0.1, 1))];
    const first = bits(logo, fine);
    expect(first).toBe(bits(logo, fine));
    expect(first).toMatch(/^0+1+$/);
  });

  it('stairway light: on at the press, T after letting go, with a blink as a warning', () => {
    const logo = rig(block('b', 'stair-light', ['i1'], { delayS: 10, warnS: 4, warnOffS: 1 }));
    expect(
      bits(logo, [{ on }, wait(30, 1), {}, wait(5.9), wait(0.1), wait(1), wait(2.9), wait(0.1)]),
    ).toBe('11110110');
    // Another press during the time starts it again.
    expect(bits(logo, [{ on }, {}, wait(9), { on }, {}, wait(5)])).toBe('111111');
  });

  it('dual switch: a short press times, a long one stays, and another press switches off', () => {
    const logo = rig(
      block('b', 'dual-switch', ['i1', 'i2'], {
        delayS: 10,
        permanentS: 2,
        warnS: 4,
        warnOffS: 1,
      }),
    );
    expect(bits(logo, [{ on }, wait(1, 1), {}, wait(6), wait(1), wait(3)])).toBe('111010');
    expect(bits(logo, [{ on }, wait(2, 1), {}, wait(99), { on }, wait(5, 1), {}])).toBe('1111000');
    expect(bits(logo, [{ on }, {}, { on }, {}])).toBe('1100');
    expect(bits(logo, [{ on }, {}, { on: [2] }, {}])).toBe('1100');
  });

  it('stopwatch: gives the time in its base, Lap holds it and R clears it', () => {
    const logo = rig(block('b', 'stopwatch', ['i1', 'i2', 'i3'], { base: 1 }));
    expect(
      numbers(logo, [{ on }, wait(3.5, 1), wait(2, 1, 2), wait(0, 1), wait(4), { on: [3] }]),
    ).toEqual([0, 3, 3, 5, 5, 0]);
    const tens = rig(block('b', 'stopwatch', ['i1'], { base: 0 }));
    expect(numbers(tens, [{ on }, wait(1.5, 1)])).toEqual([0, 150]);
  });
});

describe('gates with edge evaluation', () => {
  it('AND (flanco): one cycle when all its inputs come to 1', () => {
    const logo = rig(block('b', 'and-edge', ['i1', 'i2']));
    const both = [1, 2];
    expect(bits(logo, [{ on }, { on: both }, { on: both }, wait(0.1, 1, 2), {}])).toBe('01100');
  });

  it('NAND (flanco): one cycle when an input goes to 0 and all were 1', () => {
    const logo = rig(block('b', 'nand-edge', ['i1', 'i2']));
    expect(bits(logo, [{}, { on: [1, 2] }, { on }, wait(0.1, 1), {}])).toBe('00100');
  });
});

describe('the LOGO reading its own timers', () => {
  it('gives a timer the seconds that another block works out', () => {
    const logo = rig(block('v', 'mux', ['i2', null, null], { v1: 4 }), {
      ...block('b', 'on-delay', ['i1'], { delayS: 1 }),
      refs: { delayS: 'v' },
    });
    expect(bits(logo, [{ on: [1, 2] }, wait(3, 1, 2), wait(1, 1, 2)])).toBe('001');
  });

  it('repeats a cycle with no time without changing anything', () => {
    const logo = rig(
      block('b', 'edge-wiping', ['i1'], { offS: 0, onS: 1, pulses: 3 }),
      block('c', 'and-edge', ['i1']),
    );
    const [once, twice] = play(logo, [{ on }, { on }]);
    expect(twice?.memory).toEqual(once?.memory);
  });
});
