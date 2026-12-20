import { describe, expect, it } from 'vitest';
import { bits, block, numbers, play, rig, type Moment } from './test-logo';

const ai = (...values: number[]): Moment => ({ ai: values });

describe('analog triggers', () => {
  it('threshold: with On ≥ Off, on over On and off at Off; with On < Off, on between them', () => {
    const values = [0, 400, 401, 250, 200, 300].map((value) => ai(value));
    const over = rig(block('b', 'analog-threshold', ['a1'], { onLevel: 400, offLevel: 200 }));
    expect(bits(over, values)).toBe('001100');
    const window = rig(block('b', 'analog-threshold', ['a1'], { onLevel: 200, offLevel: 300 }));
    expect(bits(window, values)).toBe('000110');
  });

  it('threshold: applies gain and offset to Ax', () => {
    // The manual's thermocouple: 0-1000 is −30 to 70 °C.
    const logo = rig(
      block('b', 'analog-threshold', ['a1'], { gain: 0.1, offset: -30, onLevel: 15, offLevel: 5 }),
    );
    expect(bits(logo, [ai(440), ai(460), ai(360), ai(350)])).toBe('0110');
  });

  it('differential: Off is On plus Delta', () => {
    const negative = rig(block('b', 'analog-difference', ['a1'], { onLevel: 400, delta: -100 }));
    expect(bits(negative, [ai(400), ai(401), ai(301), ai(300)])).toBe('0110');
    const positive = rig(block('b', 'analog-difference', ['a1'], { onLevel: 400, delta: 100 }));
    expect(bits(positive, [ai(399), ai(400), ai(499), ai(500)])).toBe('0110');
  });

  it('comparator: looks at Ax − Ay', () => {
    const logo = rig(block('b', 'comparator', ['a1', 'a2'], { onLevel: 15, offLevel: 5 }));
    expect(bits(logo, [ai(50, 40), ai(60, 40), ai(50, 40), ai(45, 40)])).toBe('0110');
  });

  it('watchdog: keeps Ax when En comes, and is on while Ax leaves the band round it', () => {
    const logo = rig(block('b', 'watchdog', ['i1', 'a1'], { above: 20, below: 10 }));
    const at = (value: number, ...on: number[]): Moment => ({ ai: [value], on });
    expect(
      bits(logo, [at(500), at(500, 1), at(520, 1), at(521, 1), at(490, 1), at(489, 1), at(489)]),
    ).toBe('0001010');
  });
});

describe('analog values', () => {
  it('amplifier, flags and outputs carry a value; AQ stays from 0 to 1000', () => {
    const logo = rig(
      block('b', 'amplifier', ['a1'], { gain: 2.5, offset: -100 }),
      block('m', 'analog-flag', ['b']),
      block('q', 'analog-output', ['m'], { number: 2 }),
    );
    const [low, high] = play(logo, [ai(10), ai(800)]);
    expect([low?.numbers.get('b'), low?.numbers.get('m')]).toEqual([-75, -75]);
    expect(low?.analogOutputs.slice(0, 2)).toEqual([0, 0]);
    expect(high?.numbers.get('m')).toBe(1900);
    expect(high?.analogOutputs[1]).toBe(1000);
  });

  it('MUX: S1 and S2 choose the value, and without En it is 0', () => {
    const logo = rig(block('b', 'mux', ['i1', 'i2', 'i3'], { v1: 10, v2: 20, v3: 30, v4: 40 }));
    expect(
      numbers(logo, [{}, { on: [1] }, { on: [1, 3] }, { on: [1, 2] }, { on: [1, 2, 3] }]),
    ).toEqual([0, 10, 20, 30, 40]);
  });

  it('ramp: starts at StSp for 100 ms, climbs at its rate, and comes down to stop', () => {
    const logo = rig(
      block('b', 'ramp', ['i1', 'i2', 'i3'], {
        rate: 10,
        level1: 100,
        level2: 500,
        maxLevel: 200,
        startStop: 20,
      }),
    );
    expect(
      numbers(logo, [
        {},
        { on: [1] },
        { on: [1], dtS: 0.1 },
        { on: [1], dtS: 3 },
        { on: [1], dtS: 60 },
        { on: [1, 2], dtS: 60 },
        { on: [1, 3], dtS: 5 },
        { on: [1, 3], dtS: 13 },
        { on: [1, 3], dtS: 0.1 },
        { on: [1], dtS: 5 },
        {},
        { on: [1] },
      ]),
    ).toEqual([0, 20, 20, 50, 100, 200, 150, 20, 0, 0, 0, 20]);
  });

  it('filter: gives the mean of the last cycles', () => {
    const logo = rig(block('b', 'filter', ['a1'], { samples: 8 }));
    const sample = (value: number) => ({ ai: [value], dtS: 0.1 });
    expect(
      numbers(logo, [sample(0), sample(80), ...Array.from({ length: 8 }, () => sample(80))]),
    ).toEqual([0, 40, 53, 60, 64, 67, 69, 70, 80, 80]);
  });

  it('max/min: remembers the extremes while En is on, and clears them if told to', () => {
    const at = (value: number, ...on: number[]): Moment => ({ ai: [value], on });
    const steps = [at(50, 1), at(90, 1), at(20, 1), at(60, 1), at(70)];
    const mode = (params: Record<string, number>) =>
      rig(block('b', 'min-max', ['i1', 'i2', 'a1'], params));
    expect(numbers(mode({ mode: 0 }), steps)).toEqual([50, 50, 20, 20, 20]);
    expect(numbers(mode({ mode: 1 }), steps)).toEqual([50, 90, 90, 90, 90]);
    expect(numbers(mode({ mode: 3, resetExtremes: 1 }), steps)).toEqual([50, 90, 20, 60, 0]);
    expect(numbers(mode({ mode: 2 }), [at(50, 1), at(90, 1), at(20, 1, 2), at(60, 1)])).toEqual([
      50, 50, 90, 20,
    ]);
  });

  it('average: gives the mean of Sn samples over St, and R clears it', () => {
    const logo = rig(block('b', 'average', ['i1', 'i2', 'a1'], { averageS: 4, sampleCount: 2 }));
    const at = (value: number, dtS: number, ...on: number[]): Moment => ({ ai: [value], on, dtS });
    expect(
      numbers(logo, [
        at(100, 0, 1),
        at(100, 2, 1),
        at(300, 2, 1),
        at(0, 1, 1),
        at(0, 1),
        at(0, 0, 2),
      ]),
    ).toEqual([0, 0, 200, 200, 200, 0]);
  });
});

describe('controllers', () => {
  it('PI: Mq by hand, and in automatic pushes AQ until PV is at the set point', () => {
    const logo = rig(
      block('b', 'pi', ['i1', 'i2', 'a1'], { setPoint: 500, manual: 100, kc: 0.5, integralS: 10 }),
    );
    const at = (value: number, dtS: number, ...on: number[]): Moment => ({ ai: [value], on, dtS });
    // By hand 100; then 100 + 0.5 × 100 = 150 at once, and 0.5 × 100 / 10 more every second.
    expect(
      numbers(logo, [
        at(400, 0),
        at(400, 0, 1),
        at(400, 1, 1),
        at(400, 1, 1),
        at(500, 1, 1),
        at(400, 0, 1, 2),
      ]),
    ).toEqual([100, 150, 155, 160, 110, 0]);
    const down = rig(
      block('b', 'pi', ['i1', null, 'a1'], { setPoint: 500, manual: 500, direction: -1 }),
    );
    expect(numbers(down, [at(400, 0, 1)])).toEqual([450]);
    const proportional = rig(
      block('b', 'pi', ['i1', null, 'a1'], { setPoint: 500, integralS: 99 * 60 + 59 }),
    );
    expect(numbers(proportional, [at(400, 0, 1), at(400, 500, 1)])).toEqual([50, 50]);
  });

  it('PWM: the examples of the manual, on for the share of the period that Ax is of its range', () => {
    const half = rig(block('b', 'pwm', ['i1', 'a1'], { periodS: 4 }));
    const at = (value: number, dtS: number): Moment => ({ ai: [value], on: [1], dtS });
    expect(bits(half, [at(500, 0), at(500, 1.9), at(500, 0.1), at(500, 2)])).toBe('1101');
    const third = rig(block('b', 'pwm', ['i1', 'a1'], { periodS: 10 }));
    expect(bits(third, [at(300, 2.9), at(300, 0.1), at(300, 6.9), at(300, 0.1)])).toBe('1001');
    expect(bits(half, [at(0, 0), at(1000, 3.9), { ai: [1000] }])).toBe('010');
  });
});

describe('arithmetic', () => {
  const math = (params: Record<string, number>) => block('b', 'math', ['i1'], params);
  const result = (params: Record<string, number>) => numbers(rig(math(params)), [{ on: [1] }])[0];

  it('works out the examples of the manual', () => {
    expect(
      result({
        v1: 12,
        op1: 0,
        priority1: 2,
        v2: 6,
        op2: 3,
        priority2: 3,
        v3: 3,
        op3: 1,
        priority3: 1,
        v4: 1,
      }),
    ).toBe(13);
    expect(
      result({
        v1: 2,
        op1: 0,
        priority1: 1,
        v2: 3,
        op2: 2,
        priority2: 2,
        v3: 1,
        op3: 0,
        priority3: 3,
        v4: 4,
      }),
    ).toBe(17);
    expect(
      result({
        v1: 100,
        op1: 1,
        priority1: 3,
        v2: 25,
        op2: 3,
        priority2: 1,
        v3: 2,
        op3: 0,
        priority3: 2,
        v4: 1,
      }),
    ).toBe(25);
  });

  it('gives 0 without En, or keeps its last value', () => {
    expect(numbers(rig(math({ v1: 7 })), [{ on: [1] }, {}])).toEqual([7, 0]);
    expect(numbers(rig(math({ v1: 7, hold: 1 })), [{ on: [1] }, {}])).toEqual([7, 7]);
  });

  it('takes its operands from other blocks', () => {
    const logo = rig({ ...math({ v2: 5 }), refs: { v1: 'a1' } });
    expect(numbers(logo, [{ on: [1], ai: [40] }])).toEqual([45]);
  });

  it('stops at its limits, and the error detector says why', () => {
    const watching = (params: Record<string, number>, detector: Record<string, number> = {}) =>
      rig(math(params), {
        ...block('e', 'math-error', ['i2', 'i3'], detector),
        refs: { source: 'b' },
      });
    const run = [{ on: [1, 2] }];
    const byZero = { v1: 1, op1: 3, v2: 0 };
    const over = { v1: 30_000, op1: 2, v2: 2 };
    expect(numbers(watching(byZero), run)).toEqual([32_767]);
    expect(numbers(watching(over), run)).toEqual([32_767]);
    expect(numbers(watching({ v1: -30_000, op1: 2, v2: 2 }), run)).toEqual([-32_768]);
    expect(bits(watching(byZero), run, 'e')).toBe('1');
    expect(bits(watching(byZero, { zeroDivision: 0 }), run, 'e')).toBe('0');
    expect(bits(watching(over, { zeroDivision: 0 }), run, 'e')).toBe('1');
    expect(bits(watching({ v1: 1 }), run, 'e')).toBe('0');
  });

  it('keeps the error until R, unless it resets by itself', () => {
    const logo = (autoReset: number) =>
      rig(
        { ...math({ v1: 10, op1: 3 }), refs: { v2: 'a1' } },
        { ...block('e', 'math-error', ['i2', 'i3'], { autoReset }), refs: { source: 'b' } },
      );
    const at = (value: number, ...on: number[]): Moment => ({ ai: [value], on });
    const steps = [at(0, 1, 2), at(5, 1, 2), at(5, 1, 2, 3)];
    expect(bits(logo(0), steps, 'e')).toBe('110');
    expect(bits(logo(1), steps, 'e')).toBe('100');
    expect(bits(rig(block('b', 'math-error', ['i1'])), [{ on: [1] }])).toBe('0');
  });
});
