import { BLOCK_SPECS, IO_COUNT, type Block, type BlockKind, type LogoProgram } from './program';

/** What a block remembers between cycles: its output, the time it has counted, its count, its inputs. */
export interface BlockMemory {
  readonly out: boolean;
  readonly timeS: number;
  readonly count: number;
  /** Its inputs in the last cycle, to see rising edges. */
  readonly last: readonly boolean[];
}

/** What the LOGO remembers between cycles, by block. */
export interface LogoMemory {
  readonly blocks: Readonly<Record<string, BlockMemory>>;
}

export const EMPTY_MEMORY: LogoMemory = { blocks: {} };

/** One cycle: the outputs Q1-Q4, the memory for the next cycle and the value of every block. */
export interface ScanResult {
  readonly outputs: readonly boolean[];
  readonly memory: LogoMemory;
  readonly values: ReadonlyMap<string, boolean>;
}

const FRESH: BlockMemory = { out: false, timeS: 0, count: 0, last: [] };
const EPSILON_S = 1e-9;

/**
 * One cycle of the LOGO: it reads I1-I8, works out every block in order and writes Q1-Q4. A block
 * whose input comes from a block further on (a feedback loop) reads that block's value of the last
 * cycle, as the LOGO does. Timers count `dtS`, the time since the last cycle. Repeating a cycle
 * with no time and the same inputs changes nothing.
 */
export function scan(
  program: LogoProgram,
  inputs: readonly boolean[],
  memory: LogoMemory,
  dtS: number,
): ScanResult {
  const values = new Map<string, boolean>();
  const next: Record<string, BlockMemory> = {};
  const valueOf = (id: string | null): boolean | null =>
    id === null ? null : (values.get(id) ?? memory.blocks[id]?.out ?? false);
  for (const block of evaluationOrder(program)) {
    const own = memory.blocks[block.id] ?? FRESH;
    const pins = block.inputs.map(valueOf);
    const state = evaluate(block, { pins, own, inputs, dtS });
    values.set(block.id, state.out);
    next[block.id] = state;
  }
  const outputs = Array.from({ length: IO_COUNT.output }, (_, index) =>
    program.blocks.some(
      (block) =>
        block.kind === 'output' && block.params['number'] === index + 1 && values.get(block.id),
    ),
  );
  return { outputs, memory: { blocks: next }, values };
}

/**
 * The blocks in an order where each one comes after the blocks that feed it, except along a
 * feedback loop, which is cut where the search finds it.
 */
export function evaluationOrder(program: LogoProgram): Block[] {
  const byId = new Map(program.blocks.map((block) => [block.id, block]));
  const order: Block[] = [];
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (block: Block): void => {
    if (state.has(block.id)) {
      return;
    }
    state.set(block.id, 'visiting');
    for (const source of block.inputs) {
      const feeding = source === null ? undefined : byId.get(source);
      if (feeding !== undefined) {
        visit(feeding);
      }
    }
    state.set(block.id, 'done');
    order.push(block);
  };
  program.blocks.forEach(visit);
  return order;
}

/** What a block sees in one cycle. */
interface Step {
  /** Each input pin: its value, or `null` if it is free. */
  readonly pins: readonly (boolean | null)[];
  readonly own: BlockMemory;
  readonly inputs: readonly boolean[];
  readonly dtS: number;
}

type Rule = (block: Block, step: Step) => BlockMemory;

/** What a block remembers of this cycle's inputs; free pins count as 0. */
function remembered(step: Step): BlockMemory {
  return { ...FRESH, last: step.pins.map((pin) => pin ?? false) };
}

function rose(step: Step, index: number): boolean {
  return (step.pins[index] ?? false) && !(step.own.last[index] ?? false);
}

function pin(step: Step, index: number): boolean {
  return step.pins[index] ?? false;
}

/** Each pin, set or not; free pins of AND and NAND are left out, as the LOGO does. */
function connected(step: Step): boolean[] {
  return step.pins.flatMap((value) => (value === null ? [] : [value]));
}

const GATES: Readonly<Record<'and' | 'or' | 'nand' | 'nor' | 'xor' | 'not', Rule>> = {
  and: (_, step) => ({ ...remembered(step), out: connected(step).every(Boolean) }),
  nand: (_, step) => ({ ...remembered(step), out: !connected(step).every(Boolean) }),
  or: (_, step) => ({ ...remembered(step), out: connected(step).some(Boolean) }),
  nor: (_, step) => ({ ...remembered(step), out: !connected(step).some(Boolean) }),
  xor: (_, step) => ({ ...remembered(step), out: pin(step, 0) !== pin(step, 1) }),
  not: (_, step) => ({ ...remembered(step), out: !pin(step, 0) }),
};

const IO: Readonly<Record<'input' | 'output' | 'flag' | 'hi' | 'lo', Rule>> = {
  input: (block, step) => ({
    ...remembered(step),
    out: step.inputs[(block.params['number'] ?? 0) - 1] ?? false,
  }),
  output: (_, step) => ({ ...remembered(step), out: pin(step, 0) }),
  flag: (_, step) => ({ ...remembered(step), out: pin(step, 0) }),
  hi: (_, step) => ({ ...remembered(step), out: true }),
  lo: (_, step) => ({ ...remembered(step), out: false }),
};

function evaluate(block: Block, step: Step): BlockMemory {
  const rule = RULES[block.kind];
  return rule(block, step);
}

/** The time a timer has counted, plus this cycle's, while it counts. */
function timed(
  step: Step,
  when: { readonly counting: boolean; readonly restart: boolean },
): number {
  if (when.restart) {
    return 0;
  }
  return when.counting ? step.own.timeS + step.dtS : step.own.timeS;
}

function reached(timeS: number, limitS: number | undefined): boolean {
  return timeS + EPSILON_S >= (limitS ?? 0);
}

const TIMERS: Readonly<Record<'on-delay' | 'off-delay' | 'on-off-delay' | 'wiping', Rule>> = {
  'on-delay': (block, step) => {
    const trigger = pin(step, 0);
    const timeS = trigger ? timed(step, { counting: true, restart: rose(step, 0) }) : 0;
    const out = trigger && reached(timeS, block.params['delayS']);
    return { ...remembered(step), out, timeS };
  },
  'off-delay': (block, step) => {
    const [trigger, reset] = [pin(step, 0), pin(step, 1)];
    const timeS = trigger ? 0 : timed(step, { counting: step.own.out, restart: !step.own.out });
    const out = !reset && (trigger || (step.own.out && !reached(timeS, block.params['delayS'])));
    return { ...remembered(step), out, timeS: out ? timeS : 0 };
  },
  'on-off-delay': (block, step) => {
    const trigger = pin(step, 0);
    const changing = trigger !== step.own.out;
    const timeS = changing
      ? timed(step, { counting: true, restart: rose(step, 0) || fell(step, 0) })
      : 0;
    const limit = trigger ? block.params['onS'] : block.params['offS'];
    const out = changing && reached(timeS, limit) ? trigger : step.own.out;
    return { ...remembered(step), out, timeS: out === trigger ? 0 : timeS };
  },
  wiping: (block, step) => {
    const [trigger, reset] = [pin(step, 0), pin(step, 1)];
    const running = trigger && (rose(step, 0) || step.own.out);
    const timeS = running ? timed(step, { counting: true, restart: rose(step, 0) }) : 0;
    const out = running && !reset && !reached(timeS, block.params['delayS']);
    return { ...remembered(step), out, timeS };
  },
};

function fell(step: Step, index: number): boolean {
  return !(step.pins[index] ?? false) && (step.own.last[index] ?? false);
}

const LATCHES: Readonly<Record<'latch' | 'pulse-relay' | 'counter', Rule>> = {
  latch: (_, step) => {
    const [set, reset] = [pin(step, 0), pin(step, 1)];
    return { ...remembered(step), out: !reset && (set || step.own.out) };
  },
  'pulse-relay': (_, step) => {
    const [set, reset] = [pin(step, 1), pin(step, 2)];
    const toggled = rose(step, 0) ? !step.own.out : step.own.out;
    return { ...remembered(step), out: !reset && (set || toggled) };
  },
  counter: (block, step) => {
    const { on = 0, off = 0, start = 0 } = block.params;
    const count = countAfter(step, start);
    const out = pin(step, 0) ? false : counterOutput(count, { on, off, was: step.own.out });
    return { ...remembered(step), out, count };
  },
};

/** The count after this cycle: back to the start on R, one up or down on each rising edge of Cnt. */
function countAfter(step: Step, start: number): number {
  if (pin(step, 0)) {
    return start;
  }
  const current = step.own.last.length === 0 ? start : step.own.count;
  if (!rose(step, 1)) {
    return current;
  }
  return Math.max(0, current + (pin(step, 2) ? -1 : 1));
}

/** On at On or more and off under Off; with On under Off, on only between them. */
function counterOutput(
  count: number,
  limits: { readonly on: number; readonly off: number; readonly was: boolean },
): boolean {
  if (limits.on >= limits.off) {
    if (count >= limits.on) {
      return true;
    }
    return count < limits.off ? false : limits.was;
  }
  return count >= limits.on && count < limits.off;
}

const RULES: Readonly<Record<BlockKind, Rule>> = { ...IO, ...GATES, ...TIMERS, ...LATCHES };

/** The number of input pins a kind of block has. */
export function pinCount(kind: BlockKind): number {
  return BLOCK_SPECS[kind].pins.length;
}
