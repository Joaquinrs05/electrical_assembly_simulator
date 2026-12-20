import { ANALOG_RULES } from './analog-rules';
import { GATE_RULES, IO_RULES } from './basic-rules';
import { DEFAULT_CLOCK_S } from './calendar';
import { CLOCK_RULES } from './clock-rules';
import { COUNTER_RULES } from './counter-rules';
import { evaluationOrder } from './order';
import { OTHER_RULES } from './other-rules';
import { IO_COUNT, blockById, type Block, type BlockKind, type LogoProgram } from './program';
import { FRESH, type BlockMemory, type LogoInputs, type Rule, type Step } from './rule';
import { BLOCK_SPECS } from './specs';
import { TIMER_RULES } from './timer-rules';
import { MemoryBank, type VariableMemory } from './variable-memory';

export type { BlockMemory, LogoInputs } from './rule';

/** One line of the data log: when, and the value of each block it writes down. */
export interface LogRow {
  readonly clockS: number;
  readonly values: readonly number[];
}

/** What the LOGO remembers between cycles. */
export interface LogoMemory {
  readonly blocks: Readonly<Record<string, BlockMemory>>;
  /** What its clock shows; not set until it runs. */
  readonly clockS?: number;
  readonly vm: VariableMemory;
  readonly log: readonly LogRow[];
}

export const EMPTY_MEMORY: LogoMemory = { blocks: {}, vm: {}, log: [] };

/** Nothing connected and nothing pressed. */
export const NO_INPUTS: LogoInputs = {
  digital: [],
  analog: [],
  cursor: [],
  functionKeys: [],
  ok: false,
};

/** One cycle: what the LOGO gives, its memory for the next cycle and what every block gives. */
export interface ScanResult {
  /** Q1-Q4. */
  readonly outputs: readonly boolean[];
  /** AQ1-AQ8, from 0 to 1000. */
  readonly analogOutputs: readonly number[];
  readonly memory: LogoMemory;
  /** The bit each block gives. */
  readonly values: ReadonlyMap<string, boolean>;
  /** The analog or actual value of each block that has one. */
  readonly numbers: ReadonlyMap<string, number>;
}

const RULES: Readonly<Record<BlockKind, Rule>> = {
  ...IO_RULES,
  ...GATE_RULES,
  ...TIMER_RULES,
  ...CLOCK_RULES,
  ...COUNTER_RULES,
  ...ANALOG_RULES,
  ...OTHER_RULES,
};
/** The lines the data log keeps; the LOGO writes them to a card, this only shows the last ones. */
const MAX_LOG = 200;

/**
 * One cycle of the LOGO: it reads its inputs, works out every block in order and writes its
 * outputs. A block that depends on one further on (a feedback loop) reads what that one gave in
 * the last cycle, as the LOGO does. Timers and the clock count `dtS`, the time since the last
 * cycle. Repeating a cycle with no time and the same inputs changes nothing.
 */
export function scan(
  program: LogoProgram,
  inputs: LogoInputs,
  memory: LogoMemory,
  dtS: number,
): ScanResult {
  const done = new Map<string, BlockMemory>();
  const bank = new MemoryBank(memory.vm);
  const before = memory.clockS ?? program.clockS ?? DEFAULT_CLOCK_S;
  const clock = { before, now: before + dtS };
  const stateOf = (id: string): BlockMemory => done.get(id) ?? memory.blocks[id] ?? FRESH;
  const cycle = { dtS, inputs, clock, bank };
  for (const block of evaluationOrder(program)) {
    const step: Step = { ...cycle, ...seenBy(program, block, stateOf), block };
    done.set(block.id, RULES[block.kind](step));
  }
  const states = { program, done };
  return {
    outputs: outputsOf(states),
    analogOutputs: analogOutputsOf(states),
    memory: {
      blocks: Object.fromEntries(done),
      clockS: clock.now,
      vm: bank.saved(),
      log: logAfter(states, memory, clock.now),
    },
    values: new Map([...done].map(([id, state]) => [id, state.out])),
    numbers: new Map(
      program.blocks.flatMap((block) =>
        BLOCK_SPECS[block.kind].measures ? [[block.id, stateOf(block.id).value] as const] : [],
      ),
    ),
  };
}

/** What a block sees of the others: its pins, the blocks it names and the shift registers. */
function seenBy(
  program: LogoProgram,
  block: Block,
  stateOf: (id: string) => BlockMemory,
): Pick<Step, 'pins' | 'levels' | 'own' | 'watched' | 'register'> {
  return {
    pins: block.inputs.map((id) => (id === null ? null : stateOf(id).out)),
    levels: block.inputs.map((id) => (id === null ? 0 : stateOf(id).value)),
    own: stateOf(block.id),
    watched: (key) => {
      const id = block.refs?.[key];
      return id === undefined ? null : stateOf(id);
    },
    register: (number) => {
      const found = program.blocks.find(
        (other) => other.kind === 'shift-register' && other.params['number'] === number,
      );
      return found === undefined ? 0 : stateOf(found.id).count;
    },
  };
}

interface States {
  readonly program: LogoProgram;
  readonly done: ReadonlyMap<string, BlockMemory>;
}

function outputsOf({ program, done }: States): boolean[] {
  return Array.from({ length: IO_COUNT.output }, (_, index) =>
    program.blocks.some(
      (block) =>
        block.kind === 'output' &&
        block.params['number'] === index + 1 &&
        done.get(block.id)?.out === true,
    ),
  );
}

function analogOutputsOf({ program, done }: States): number[] {
  return Array.from({ length: IO_COUNT.analogOutput }, (_, index) => {
    const block = program.blocks.find(
      (other) => other.kind === 'analog-output' && other.params['number'] === index + 1,
    );
    return block === undefined ? 0 : (done.get(block.id)?.value ?? 0);
  });
}

/** What a block shows as a number: its value if it has one, or its bit. */
function reading(block: Block | undefined, state: BlockMemory | undefined): number {
  if (block === undefined || state === undefined) {
    return 0;
  }
  return BLOCK_SPECS[block.kind].measures ? state.value : Number(state.out);
}

/** The log with a new line for each data log whose En has just come. */
function logAfter(states: States, memory: LogoMemory, clockS: number): readonly LogRow[] {
  const rows = states.program.blocks
    .filter((block) => block.kind === 'data-log')
    .filter((block) => states.done.get(block.id)?.out && !memory.blocks[block.id]?.out)
    .map((block) => ({
      clockS,
      values: BLOCK_SPECS['data-log'].watches.flatMap((key) => {
        const id = block.refs?.[key];
        return id === undefined
          ? []
          : [reading(blockById(states.program, id), states.done.get(id))];
      }),
    }));
  return rows.length === 0 ? memory.log : [...memory.log, ...rows].slice(-MAX_LOG);
}

/**
 * The messages the LOGO shows now, the one of highest priority first. A block's id in braces,
 * like {B003}, stands for its value.
 */
export function messagesOf(program: LogoProgram, memory: LogoMemory): string[] {
  const shown = (text: string): string =>
    text.replace(/\{(\w+)\}/g, (_, id: string) => {
      const block = blockById(program, id);
      return block === undefined
        ? '?'
        : withPoint(reading(block, memory.blocks[id]), block.params['point'] ?? 0);
    });
  return program.blocks
    .filter((block) => block.kind === 'message' && memory.blocks[block.id]?.out === true)
    .sort((a, b) => (b.params['messagePriority'] ?? 0) - (a.params['messagePriority'] ?? 0))
    .map((block) => shown(block.text ?? ''));
}

/** A whole number written with its decimals, as the LOGO shows it: 345 with 2 is 3,45. */
export function withPoint(value: number, decimals: number): string {
  return (value / 10 ** decimals).toFixed(decimals).replace('.', ',');
}
