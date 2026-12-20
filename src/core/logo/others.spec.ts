import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { BlockKind } from './program';
import { NO_INPUTS, EMPTY_MEMORY, messagesOf, scan } from './scan';
import { BLOCK_SPECS } from './specs';
import { bits, block, numbers, play, rig, type Moment } from './test-logo';

describe('counters', () => {
  it('hours counter: on when the maintenance interval runs out, R starts it again', () => {
    const hours = (resetOnEnable: number) =>
      rig(block('b', 'hours', ['i1', 'i2', 'i3'], { intervalMin: 90, resetOnEnable }));
    const run: Moment[] = [
      { on: [2] },
      { on: [2], dtS: 89 * 60 },
      { dtS: 3600 },
      { on: [2] },
      { on: [2], dtS: 60 },
      {},
      { on: [1] },
      { on: [2] },
    ];
    expect(bits(hours(1), run)).toBe('00001000');
    expect(bits(hours(0), run)).toBe('00001100');
    // R keeps the total of hours, Ral clears it too.
    expect(numbers(hours(0), [...run, { on: [2], dtS: 45 * 60 }, { on: [3] }])).toEqual([
      0, 1, 1, 1, 1, 1, 1, 1, 2, 0,
    ]);
  });

  it('threshold trigger: compares the pulses of each gate time', () => {
    const logo = rig(
      block('b', 'threshold', ['i1'], { onFrequency: 2, offFrequency: 1, gateS: 1 }),
    );
    const pulses = (count: number): Moment[] =>
      Array.from({ length: count }, () => [{ on: [1], dtS: 0.1 }, { dtS: 0.1 }]).flat();
    const steps = [...pulses(3), { dtS: 0.4 }, ...pulses(1), { dtS: 0.8 }];
    expect(bits(logo, steps).at(6)).toBe('1');
    expect(bits(logo, steps).at(-1)).toBe('0');
    expect(numbers(logo, steps).at(-1)).toBe(1);
  });
});

describe('shift register', () => {
  const logo = rig(
    block('b', 'shift-register', ['i1', 'i2', 'i3', 'i4'], { number: 2, bit: 2 }),
    block('s1', 'shift-bit', [], { number: 2, bit: 1 }),
    block('s8', 'shift-bit', [], { number: 2, bit: 8 }),
    block('other', 'shift-bit', [], { number: 1, bit: 1 }),
  );
  const steps = [{ on: [1, 2] }, {}, { on: [2] }, {}, { on: [1, 2, 3] }, { on: [4] }];

  it('moves its bits up, or down with Dir, and R clears them', () => {
    expect(bits(logo, steps)).toBe('001100');
    expect(bits(logo, steps, 's1')).toBe('110010');
    expect(bits(logo, steps, 's8')).toBe('000010');
    expect(bits(logo, steps, 'other')).toBe('000000');
  });
});

describe('softkey, keys and messages', () => {
  it('softkey: follows En while its switch is on', () => {
    expect(bits(rig(block('b', 'softkey', ['i1'], { closed: 1 })), [{}, { on: [1] }])).toBe('01');
    expect(bits(rig(block('b', 'softkey', ['i1'])), [{ on: [1] }])).toBe('0');
  });

  it('cursor and function keys are inputs', () => {
    const logo = rig(
      block('b', 'cursor', [], { number: 3 }),
      block('f', 'function-key', [], { number: 2 }),
    );
    expect(bits(logo, [{ keys: [1] }, { keys: [3] }])).toBe('01');
    const pressed = { ...NO_INPUTS, functionKeys: [false, true, false, false] };
    expect(scan(logo, pressed, EMPTY_MEMORY, 0).values.get('f')).toBe(true);
  });

  it('message: shows while En is on, the highest priority first, with the values it names', () => {
    const logo = rig(
      { ...block('b', 'message', ['i1'], { messagePriority: 1 }), text: 'Nivel {a1} {i2} {zz}' },
      { ...block('c', 'message', ['i2'], { messagePriority: 9 }), text: 'Paro' },
    );
    const [one, both, none] = play(logo, [{ on: [1], ai: [345] }, { on: [1, 2] }, {}]);
    expect(messagesOf(logo, one?.memory ?? EMPTY_MEMORY)).toEqual(['Nivel 345 0 ?']);
    expect(messagesOf(logo, both?.memory ?? EMPTY_MEMORY)).toEqual(['Paro', 'Nivel 0 1 ?']);
    expect(messagesOf(logo, none?.memory ?? EMPTY_MEMORY)).toEqual([]);
  });

  it('message with acknowledgement: stays until OK', () => {
    const logo = rig(block('b', 'message', ['i1'], { acknowledge: 1 }));
    expect(bits(logo, [{ on: [1] }, {}, { ok: true }, {}])).toBe('1100');
    expect(bits(logo, [{ on: [1] }, { on: [1], ok: true }])).toBe('11');
  });

  it('writes a value with its decimals', () => {
    const logo = rig(block('v', 'amplifier', ['a1'], { point: 2 }), {
      ...block('b', 'message', ['i1']),
      text: '{v} bar',
    });
    const [shown] = play(logo, [{ on: [1], ai: [345] }]);
    expect(messagesOf(logo, shown?.memory ?? EMPTY_MEMORY)).toEqual(['3,45 bar']);
  });
});

describe('network and variable memory', () => {
  it('network outputs write the variable memory and network inputs read it', () => {
    const logo = rig(
      block('nq', 'net-output', ['i1'], { byte: 5, vbit: 3 }),
      block('b', 'net-input', [], { byte: 5, vbit: 3 }),
      block('word', 'net-analog-output', ['a1'], { byte: 10 }),
      block('read', 'net-analog-input', [], { byte: 10 }),
      block('free', 'net-input', [], { byte: 5, vbit: 2 }),
    );
    const steps = [{ on: [1], ai: [-300] }, { ai: [1000] }];
    expect(bits(logo, steps)).toBe('10');
    expect(numbers(logo, steps, 'read')).toEqual([-300, 1000]);
    expect(bits(logo, steps, 'free')).toBe('00');
  });

  it('converts integers to floats in the memory and back', () => {
    const logo = rig(
      block('w', 'int-to-float', ['a1'], { byte: 20, resolution: 0.1 }),
      block('b', 'float-to-int', [], { byte: 20, resolution: 0.01 }),
      block('big', 'float-to-int', [], { byte: 20, resolution: 0.001 }),
    );
    expect(numbers(logo, [{ ai: [235] }])).toEqual([2350]);
    expect(numbers(logo, [{ ai: [1000] }], 'big')).toEqual([32_767]);
    expect(numbers(logo, [{ ai: [235] }], 'w')).toEqual([235]);
  });
});

describe('data log', () => {
  it('writes down its blocks each time En comes', () => {
    const logo = rig({ ...block('b', 'data-log', ['i1']), refs: { log1: 'a1', log3: 'i2' } });
    const last = play(logo, [
      { on: [1], ai: [10] },
      { on: [1], ai: [20], dtS: 1 },
      { ai: [30], dtS: 1 },
      { on: [1, 2], ai: [40], dtS: 1 },
    ]).at(-1);
    const rows = last?.memory.log ?? [];
    expect(rows.map((row) => row.values)).toEqual([
      [10, 0],
      [40, 1],
    ]);
    expect((rows[1]?.clockS ?? 0) - (rows[0]?.clockS ?? 0)).toBe(3);
  });
});

describe('every block', () => {
  const kinds = Object.keys(BLOCK_SPECS) as BlockKind[];

  it('is one of the 63 of LOGO!Soft Comfort V8.3', () => {
    expect(kinds).toHaveLength(63);
  });

  it('changes nothing when a cycle is repeated with no time and the same inputs', () => {
    const digital = ['i1', 'i2', 'i3', 'i4'];
    const momentArb = fc.record({
      on: fc.subarray([1, 2, 3, 4]),
      ai: fc.tuple(fc.integer({ min: 0, max: 1000 }), fc.integer({ min: 0, max: 1000 })),
      dtS: fc.constantFrom(0, 0.1, 0.7, 3, 90),
    });
    fc.assert(
      fc.property(
        fc.constantFrom(...kinds),
        fc.array(momentArb, { minLength: 1, maxLength: 6 }),
        (kind, moments) => {
          const { pins, analog } = BLOCK_SPECS[kind];
          const feeds = pins.map((pin, index) =>
            analog.includes(pin) ? 'a1' : (digital[index] ?? null),
          );
          const logo = rig(block('b', kind, feeds));
          const last = { ...moments.at(-1), dtS: 0 };
          const results = play(logo, [...moments, last, last]);
          expect(results.at(-1)?.memory).toEqual(results.at(-2)?.memory);
          expect(results.at(-1)?.values.get('b')).toBe(results.at(-2)?.values.get('b'));
        },
      ),
      { numRuns: 400 },
    );
  });
});
