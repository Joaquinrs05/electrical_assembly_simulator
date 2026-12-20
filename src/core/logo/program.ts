import type { Point } from '../types';

/** Blocks that bring signals in and out, and the constants 1 and 0. */
export type IoKind =
  | 'input'
  | 'cursor'
  | 'function-key'
  | 'shift-bit'
  | 'lo'
  | 'hi'
  | 'output'
  | 'open'
  | 'flag'
  | 'analog-input'
  | 'analog-output'
  | 'analog-flag'
  | 'net-input'
  | 'net-analog-input'
  | 'net-output'
  | 'net-analog-output';
/** The basic functions of the LOGO. */
export type GateKind = 'and' | 'and-edge' | 'nand' | 'nand-edge' | 'or' | 'nor' | 'xor' | 'not';
export type TimerKind =
  | 'on-delay'
  | 'off-delay'
  | 'on-off-delay'
  | 'retentive-on-delay'
  | 'wiping'
  | 'edge-wiping'
  | 'pulse-generator'
  | 'random'
  | 'stair-light'
  | 'dual-switch'
  | 'weekly'
  | 'yearly'
  | 'astro'
  | 'stopwatch';
export type CounterKind = 'counter' | 'hours' | 'threshold';
export type AnalogKind =
  | 'math'
  | 'comparator'
  | 'analog-threshold'
  | 'amplifier'
  | 'watchdog'
  | 'analog-difference'
  | 'mux'
  | 'ramp'
  | 'pi'
  | 'pwm'
  | 'filter'
  | 'min-max'
  | 'average';
export type OtherKind =
  | 'latch'
  | 'pulse-relay'
  | 'message'
  | 'softkey'
  | 'shift-register'
  | 'math-error'
  | 'float-to-int'
  | 'int-to-float'
  | 'data-log';
export type BlockKind = IoKind | GateKind | TimerKind | CounterKind | AnalogKind | OtherKind;

/**
 * One block of a LOGO program. Each input pin names the block that feeds it, or `null` if it is
 * free. Inputs, outputs and flags carry their number (I1…I8, Q1…Q4, M1…M8); the rest, the
 * parameters of `PARAM_RULES`. `refs` names the blocks whose actual value a parameter takes
 * instead of its own number, and `text` is what a message shows. `at` is where the editor draws it.
 */
export interface Block {
  readonly id: string;
  readonly kind: BlockKind;
  readonly inputs: readonly (string | null)[];
  readonly params: Readonly<Record<string, number>>;
  readonly refs?: Readonly<Record<string, string>>;
  readonly text?: string;
  readonly at: Point;
}

/**
 * A program for the LOGO, as the editor builds it: blocks joined output to input. `clockS` is the
 * date and time the LOGO's clock starts at when it gets power, in seconds since 2000-01-01 00:00.
 */
export interface LogoProgram {
  readonly blocks: readonly Block[];
  readonly clockS?: number;
}

/** How many of each thing the LOGO has, and how its name starts. */
export interface Numbering {
  readonly prefix: string;
  readonly count: number;
  /** Written in one place only, like an output; the others can be read anywhere. */
  readonly unique: boolean;
}

const many = (prefix: string, count: number): Numbering => ({ prefix, count, unique: false });
const once = (prefix: string, count: number): Numbering => ({ prefix, count, unique: true });

/** The kinds of block with a number: I1…I8, Q1…Q4, AM1…AM64. */
export const NUMBERED: Readonly<Partial<Record<BlockKind, Numbering>>> = {
  input: many('I', 8),
  cursor: many('C', 4),
  'function-key': many('F', 4),
  'shift-bit': many('S', 4),
  output: once('Q', 4),
  open: once('X', 64),
  flag: once('M', 8),
  'analog-input': many('AI', 8),
  'analog-output': once('AQ', 8),
  'analog-flag': once('AM', 64),
  'net-input': many('NI', 64),
  'net-analog-input': many('NAI', 32),
  'net-output': once('NQ', 64),
  'net-analog-output': once('NAQ', 16),
  'shift-register': once('', 4),
  'data-log': once('L', 1),
};

/** How many inputs, outputs, analog inputs and analog outputs the LOGO has, and its keys. */
export const IO_COUNT = {
  input: 8,
  output: 4,
  analogInput: 8,
  analogOutput: 8,
  cursor: 4,
  functionKey: 4,
} as const;

/** The cursor keys C1-C4, in the LOGO's order. */
export const CURSOR_ARROWS = ['▲', '►', '▼', '◄'] as const;

/** A program with no blocks. */
export const EMPTY_PROGRAM: LogoProgram = { blocks: [] };

/** The block with this id. */
export function blockById(program: LogoProgram, id: string): Block | undefined {
  return program.blocks.find((block) => block.id === id);
}

/** What the user calls a block: I1, Q2, S1.3 and AM4 by their number, the rest by their id (B004). */
export function blockName(block: Block): string {
  const prefix = NUMBERED[block.kind]?.prefix ?? '';
  if (prefix === '') {
    return block.id;
  }
  const number = block.params['number'] ?? 0;
  const tail =
    block.kind === 'cursor'
      ? (CURSOR_ARROWS[number - 1] ?? '')
      : block.kind === 'shift-bit'
        ? `.${String(block.params['bit'] ?? 1)}`
        : '';
  return `${prefix}${String(number)}${tail}`;
}

/** The time parameters of a program's timers, in seconds, so tests know how long to wait. */
export function programDelays(program: LogoProgram): number[] {
  const timed = ['delayS', 'onS', 'offS', 'permanentS', 'periodS'];
  return program.blocks.flatMap((block) =>
    timed.flatMap((key) => {
      const value = block.params[key];
      return value === undefined ? [] : [value];
    }),
  );
}
