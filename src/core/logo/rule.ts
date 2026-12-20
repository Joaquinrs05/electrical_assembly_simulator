import { ANALOG_LIMIT } from './params';
import type { Block } from './program';
import type { MemoryBank } from './variable-memory';

/** What a block remembers between cycles. */
export interface BlockMemory {
  /** Its bit output. */
  readonly out: boolean;
  /** Its analog output, or the actual value other blocks can take from it: its time or count. */
  readonly value: number;
  readonly timeS: number;
  readonly count: number;
  /** Its inputs in the last cycle, to see edges. */
  readonly last: readonly boolean[];
  /** Whatever else it needs to keep. */
  readonly store: readonly number[];
}

export const FRESH: BlockMemory = {
  out: false,
  value: 0,
  timeS: 0,
  count: 0,
  last: [],
  store: [],
};

/** Everything that reaches the LOGO from outside in one cycle. */
export interface LogoInputs {
  /** I1-I8. */
  readonly digital: readonly boolean[];
  /** AI1-AI8, from 0 to 1000. */
  readonly analog: readonly number[];
  /** C1-C4: the cursor keys ▲ ► ▼ ◄. */
  readonly cursor: readonly boolean[];
  /** F1-F4, the keys of a LOGO! TDE. */
  readonly functionKeys: readonly boolean[];
  /** The OK key, which acknowledges messages. */
  readonly ok: boolean;
}

/** What a block sees in one cycle. */
export interface Step {
  readonly block: Block;
  /** Each input pin: its bit, or `null` if it is free. */
  readonly pins: readonly (boolean | null)[];
  /** Each input pin's analog value; 0 if it is free or takes a bit. */
  readonly levels: readonly number[];
  readonly own: BlockMemory;
  readonly dtS: number;
  readonly inputs: LogoInputs;
  /** The LOGO's clock in the last cycle and in this one. */
  readonly clock: { readonly before: number; readonly now: number };
  readonly bank: MemoryBank;
  /** The block that a parameter names, as it is now, or `null`. */
  readonly watched: (key: string) => BlockMemory | null;
  /** The bits of a shift register, the first in the lowest bit. */
  readonly register: (number: number) => number;
}

/** One kind of block: what it remembers, and so gives, after a cycle. */
export type Rule = (step: Step) => BlockMemory;

/** What a block remembers of this cycle's inputs; free pins count as 0. */
export function remembered(step: Step): BlockMemory {
  return { ...FRESH, last: step.pins.map((value) => value ?? false) };
}

/** A block's bit and what it keeps after this cycle. */
export function next(step: Step, change: Partial<BlockMemory>): BlockMemory {
  return { ...remembered(step), ...change };
}

export function pin(step: Step, index: number): boolean {
  return step.pins[index] ?? false;
}

export function rose(step: Step, index: number): boolean {
  return pin(step, index) && !(step.own.last[index] ?? false);
}

export function fell(step: Step, index: number): boolean {
  return !pin(step, index) && (step.own.last[index] ?? false);
}

/** A parameter: the actual value of the block it names, or its own number. */
export function param(step: Step, key: string): number {
  return step.watched(key)?.value ?? step.block.params[key] ?? 0;
}

/** An analog input scaled with the block's gain and offset, as a whole number. */
export function scaled(step: Step, index: number): number {
  const { gain = 1, offset = 0 } = step.block.params;
  return Math.round((step.levels[index] ?? 0) * gain + offset);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** An analog value as the LOGO keeps it: a whole number of 16 bits. */
export function word(value: number): number {
  return clamp(Math.round(value), ANALOG_LIMIT.min, ANALOG_LIMIT.max);
}

const EPSILON_S = 1e-9;

/** Whether a time has come to its limit. */
export function reached(timeS: number, limitS: number): boolean {
  return timeS + EPSILON_S >= limitS;
}

/**
 * The calculation rule of every trigger in the manual. With On ≥ Off there is hysteresis: on over
 * On, off at Off or under. With On < Off, on only between them.
 */
export function triggered(
  value: number,
  limits: { readonly on: number; readonly off: number; readonly was: boolean },
): boolean {
  if (limits.on < limits.off) {
    return value >= limits.on && value < limits.off;
  }
  if (value > limits.on) {
    return true;
  }
  return value <= limits.off ? false : limits.was;
}
