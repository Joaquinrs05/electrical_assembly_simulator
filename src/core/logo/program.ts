import type { Point } from '../types';

/** Blocks that bring signals in and out: inputs I, outputs Q, flags M and the constants 1 and 0. */
export type IoKind = 'input' | 'output' | 'flag' | 'hi' | 'lo';
/** The general functions of the LOGO. */
export type GateKind = 'and' | 'or' | 'nand' | 'nor' | 'xor' | 'not';
/** The special functions the course uses. */
export type SpecialKind =
  'on-delay' | 'off-delay' | 'on-off-delay' | 'wiping' | 'latch' | 'pulse-relay' | 'counter';
export type BlockKind = IoKind | GateKind | SpecialKind;

/**
 * One block of a LOGO program. Each input pin names the block that feeds it, or `null` if it is
 * free. Inputs, outputs and flags carry their number (I1…I8, Q1…Q4, M1…M8); timers their seconds;
 * the counter its On and Off thresholds and its start value. `at` is where the editor draws it.
 */
export interface Block {
  readonly id: string;
  readonly kind: BlockKind;
  readonly inputs: readonly (string | null)[];
  readonly params: Readonly<Record<string, number>>;
  readonly at: Point;
}

/** A program for the LOGO, as the editor builds it: blocks joined output to input. */
export interface LogoProgram {
  readonly blocks: readonly Block[];
}

/** What each kind of block is like: the names of its input pins and its parameters with defaults. */
export interface BlockSpec {
  readonly pins: readonly string[];
  readonly params: Readonly<Record<string, number>>;
}

const FOUR = ['1', '2', '3', '4'];

/** The pins and parameters of every kind of block, named as LOGO!Soft names them. */
export const BLOCK_SPECS: Readonly<Record<BlockKind, BlockSpec>> = {
  input: { pins: [], params: { number: 1 } },
  output: { pins: ['1'], params: { number: 1 } },
  flag: { pins: ['1'], params: { number: 1 } },
  hi: { pins: [], params: {} },
  lo: { pins: [], params: {} },
  and: { pins: FOUR, params: {} },
  or: { pins: FOUR, params: {} },
  nand: { pins: FOUR, params: {} },
  nor: { pins: FOUR, params: {} },
  xor: { pins: ['1', '2'], params: {} },
  not: { pins: ['1'], params: {} },
  'on-delay': { pins: ['Trg'], params: { delayS: 3 } },
  'off-delay': { pins: ['Trg', 'R'], params: { delayS: 3 } },
  'on-off-delay': { pins: ['Trg'], params: { onS: 3, offS: 3 } },
  wiping: { pins: ['Trg', 'R'], params: { delayS: 3 } },
  latch: { pins: ['S', 'R'], params: {} },
  'pulse-relay': { pins: ['Trg', 'S', 'R'], params: {} },
  counter: { pins: ['R', 'Cnt', 'Dir'], params: { on: 10, off: 10, start: 0 } },
};

/** How many inputs, outputs and flags the LOGO has. */
export const IO_COUNT: Readonly<Record<'input' | 'output' | 'flag', number>> = {
  input: 8,
  output: 4,
  flag: 8,
};

/** A program with no blocks. */
export const EMPTY_PROGRAM: LogoProgram = { blocks: [] };

/** The longest time a timer block can be set to, in seconds. */
export const MAX_TIME_S = 99 * 60;
/** The highest a counter can count to. */
export const MAX_COUNT = 999_999;

/** The block with this id. */
export function blockById(program: LogoProgram, id: string): Block | undefined {
  return program.blocks.find((block) => block.id === id);
}

/** What the user calls a block: I1, Q2 and M3 by their number, the rest by their id (B004). */
export function blockName(block: Block): string {
  const prefix = { input: 'I', output: 'Q', flag: 'M' } as const;
  if (block.kind === 'input' || block.kind === 'output' || block.kind === 'flag') {
    return `${prefix[block.kind]}${String(block.params['number'] ?? 0)}`;
  }
  return block.id;
}

/** The time parameters of a program's timers, in seconds, so tests know how long to wait. */
export function programDelays(program: LogoProgram): number[] {
  const timed = ['delayS', 'onS', 'offS'];
  return program.blocks.flatMap((block) =>
    timed.flatMap((key) => {
      const value = block.params[key];
      return value === undefined ? [] : [value];
    }),
  );
}
