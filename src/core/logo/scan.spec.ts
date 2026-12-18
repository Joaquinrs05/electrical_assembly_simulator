import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { EMPTY_MEMORY, scan, type LogoMemory } from './scan';
import type { BlockKind, LogoProgram, Block } from './program';

/** A block written briefly: id, kind, inputs, and its number or parameters. */
function block(
  id: string,
  kind: BlockKind,
  inputs: readonly (string | null)[] = [],
  params: Readonly<Record<string, number>> = {},
): Block {
  return { id, kind, inputs, params, at: { x: 0, y: 0 } };
}

const io = (id: string, kind: 'input' | 'output' | 'flag', number: number, from?: string) =>
  block(id, kind, kind === 'input' ? [] : [from ?? null], { number });

function program(...blocks: Block[]): LogoProgram {
  return { blocks };
}

/** I1-I8 from a list of the inputs that are on, like [1, 3]. */
function inputs(...on: number[]): boolean[] {
  return Array.from({ length: 8 }, (_, index) => on.includes(index + 1));
}

/** Runs a sequence of scans, each with the inputs on and the seconds since the last one. */
function run(
  logo: LogoProgram,
  steps: readonly { readonly on: number[]; readonly dtS?: number }[],
): boolean[][] {
  let memory: LogoMemory = EMPTY_MEMORY;
  return steps.map((step) => {
    const result = scan(logo, inputs(...step.on), memory, step.dtS ?? 0);
    memory = result.memory;
    return [...result.outputs];
  });
}

const Q1 = (outputs: boolean[][]) => outputs.map((outputs) => outputs[0]);

describe('scan: general functions', () => {
  const gates = (kind: BlockKind) =>
    program(
      io('a', 'input', 1),
      io('b', 'input', 2),
      block('g', kind, ['a', 'b']),
      io('q', 'output', 1, 'g'),
    );
  const truth = ([a, b]: readonly [boolean, boolean]) => [...(a ? [1] : []), ...(b ? [2] : [])];

  it('AND, OR, NAND, NOR and XOR follow their truth tables', () => {
    const table: Readonly<Record<string, (a: boolean, b: boolean) => boolean>> = {
      and: (a, b) => a && b,
      or: (a, b) => a || b,
      nand: (a, b) => !(a && b),
      nor: (a, b) => !(a || b),
      xor: (a, b) => a !== b,
    };
    fc.assert(
      fc.property(
        fc.constantFrom('and', 'or', 'nand', 'nor', 'xor'),
        fc.boolean(),
        fc.boolean(),
        (kind, a, b) => {
          const out = scan(gates(kind), inputs(...truth([a, b])), EMPTY_MEMORY, 0);
          expect(out.outputs[0]).toBe(table[kind]?.(a, b));
        },
      ),
    );
  });

  it('leaves out free inputs: an AND with one input follows it, an OR too', () => {
    const one = (kind: BlockKind) =>
      program(
        io('a', 'input', 1),
        block('g', kind, ['a', null, null, null]),
        io('q', 'output', 1, 'g'),
      );
    for (const kind of ['and', 'or'] as const) {
      expect(scan(one(kind), inputs(1), EMPTY_MEMORY, 0).outputs[0]).toBe(true);
      expect(scan(one(kind), inputs(), EMPTY_MEMORY, 0).outputs[0]).toBe(false);
    }
  });

  it('NOT inverts; the constants are always 1 and 0; a flag passes its input on', () => {
    const logo = program(
      io('a', 'input', 1),
      block('n', 'not', ['a']),
      io('m', 'flag', 1, 'n'),
      io('q1', 'output', 1, 'm'),
      block('hi', 'hi'),
      io('q2', 'output', 2, 'hi'),
      block('lo', 'lo'),
      io('q3', 'output', 3, 'lo'),
    );
    expect(scan(logo, inputs(), EMPTY_MEMORY, 0).outputs).toEqual([true, true, false, false]);
    expect(scan(logo, inputs(1), EMPTY_MEMORY, 0).outputs).toEqual([false, true, false, false]);
  });

  it('gives nothing on an output that is not in the program', () => {
    expect(scan(program(), inputs(1), EMPTY_MEMORY, 0).outputs).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});

/** I1 → the block → Q1; a second input I2 on its second pin, if it has one. */
function special(kind: BlockKind, params: Readonly<Record<string, number>>, pins = 1): LogoProgram {
  const sources = ['a', 'b', 'c'].slice(0, pins);
  return program(
    io('a', 'input', 1),
    io('b', 'input', 2),
    io('c', 'input', 3),
    block('s', kind, sources, params),
    io('q', 'output', 1, 's'),
  );
}

describe('scan: timers', () => {
  it('on-delay: switches T after the trigger, and drops at once when it goes', () => {
    const logo = special('on-delay', { delayS: 3 });
    expect(
      Q1(run(logo, [{ on: [1] }, { on: [1], dtS: 2.9 }, { on: [1], dtS: 0.1 }, { on: [] }])),
    ).toEqual([false, false, true, false]);
    expect(
      Q1(
        run(logo, [
          { on: [1], dtS: 2 },
          { on: [], dtS: 1 },
          { on: [1], dtS: 2 },
        ]),
      ),
    ).toEqual([false, false, false]);
  });

  it('off-delay: switches at once, comes back T after the trigger goes, and R resets it', () => {
    const logo = special('off-delay', { delayS: 5 }, 2);
    expect(
      Q1(run(logo, [{ on: [1] }, { on: [] }, { on: [], dtS: 4.9 }, { on: [], dtS: 0.1 }])),
    ).toEqual([true, true, true, false]);
    expect(Q1(run(logo, [{ on: [1] }, { on: [] }, { on: [2] }]))).toEqual([true, true, false]);
  });

  it('on/off-delay: switches TH after the trigger and back TL after it goes', () => {
    const logo = special('on-off-delay', { onS: 3, offS: 3 });
    expect(
      Q1(
        run(logo, [
          { on: [1] },
          { on: [1], dtS: 3 },
          { on: [], dtS: 1 },
          { on: [], dtS: 2.9 },
          { on: [], dtS: 0.1 },
        ]),
      ),
    ).toEqual([false, true, true, true, false]);
  });

  it('wiping relay: a pulse of T at most, cut short when the trigger goes', () => {
    const logo = special('wiping', { delayS: 6 }, 2);
    expect(Q1(run(logo, [{ on: [1] }, { on: [1], dtS: 5 }, { on: [1], dtS: 1 }]))).toEqual([
      true,
      true,
      false,
    ]);
    expect(Q1(run(logo, [{ on: [1] }, { on: [], dtS: 1 }, { on: [1] }]))).toEqual([
      true,
      false,
      true,
    ]);
    expect(Q1(run(logo, [{ on: [1] }, { on: [1, 2] }]))).toEqual([true, false]);
  });
});

describe('scan: latches and counters', () => {
  it('RS: S sets, R resets, and R wins when both are on', () => {
    const logo = special('latch', {}, 2);
    expect(
      Q1(run(logo, [{ on: [1] }, { on: [] }, { on: [1, 2] }, { on: [2] }, { on: [] }])),
    ).toEqual([true, true, false, false, false]);
  });

  it('pulse relay: each press toggles; S and R set and reset it', () => {
    const logo = special('pulse-relay', {}, 3);
    expect(
      Q1(run(logo, [{ on: [1] }, { on: [1] }, { on: [] }, { on: [1] }, { on: [2] }, { on: [3] }])),
    ).toEqual([true, true, true, false, true, false]);
  });

  it('counter: counts each rising edge up or down, and switches at On and back under Off', () => {
    const logo = special('counter', { on: 3, off: 3, start: 0 }, 3);
    const press = { on: [2] };
    const release = { on: [] };
    const down = { on: [2, 3] };
    const downRelease = { on: [3] };
    const outputs = Q1(
      run(logo, [press, release, press, release, press, press, release, down, downRelease]),
    );
    expect(outputs).toEqual([false, false, false, false, true, true, true, false, false]);
    expect(Q1(run(logo, [press, release, press, release, press, { on: [1] }]))).toEqual([
      false,
      false,
      false,
      false,
      true,
      false,
    ]);
  });

  it('counter: never counts below 0, and with On under Off is on between them', () => {
    const logo = special('counter', { on: 1, off: 2, start: 0 }, 3);
    const steps = [{ on: [2, 3] }, { on: [3] }, { on: [2] }, { on: [] }, { on: [2] }, { on: [] }];
    expect(Q1(run(logo, steps))).toEqual([false, false, true, true, false, false]);
  });
});

describe('scan: feedback and repeated scans', () => {
  it('uses the value of the last cycle for a block further on, as the LOGO does', () => {
    // Q1 = I1 OR Q1: a self-holding output, stopped by nothing.
    const logo = program(
      io('a', 'input', 1),
      block('g', 'or', ['a', 'q']),
      io('q', 'output', 1, 'g'),
    );
    expect(Q1(run(logo, [{ on: [1] }, { on: [1] }, { on: [] }]))).toEqual([false, true, true]);
  });

  it('scanning again with no time and the same inputs changes nothing', () => {
    const logo = special('counter', { on: 1, off: 1, start: 0 }, 3);
    const once = scan(logo, inputs(2), EMPTY_MEMORY, 0);
    const twice = scan(logo, inputs(2), once.memory, 0);
    expect(twice.memory).toEqual(once.memory);
    expect(twice.values.get('s')).toBe(true);
  });
});
