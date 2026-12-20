import type { Block, BlockKind, LogoProgram } from './program';
import { EMPTY_MEMORY, NO_INPUTS, scan, type LogoMemory, type ScanResult } from './scan';
import type { LogoInputs } from './rule';
import { BLOCK_SPECS } from './specs';

/** Short ways to write LOGO programs and run them, for the specs. */

/** A block with its defaults, its pins fed by these blocks, and the parameters that matter. */
export function block(
  id: string,
  kind: BlockKind,
  feeds: readonly (string | null)[] = [],
  params: Readonly<Record<string, number>> = {},
): Block {
  const spec = BLOCK_SPECS[kind];
  return {
    id,
    kind,
    inputs: spec.pins.map((_, index) => feeds[index] ?? null),
    params: { ...spec.params, ...params },
    at: { x: 0, y: 0 },
  };
}

/** I1-I4 as blocks i1-i4 and AI1-AI2 as a1-a2, then the blocks given. */
export function rig(...blocks: Block[]): LogoProgram {
  const inputs = [1, 2, 3, 4].map((number) => block(`i${String(number)}`, 'input', [], { number }));
  const analog = [1, 2].map((number) =>
    block(`a${String(number)}`, 'analog-input', [], { number }),
  );
  return { blocks: [...inputs, ...analog, ...blocks] };
}

/** One moment of a test: the inputs that are on, the analog inputs and the time since the last. */
export interface Moment {
  readonly on?: readonly number[];
  readonly ai?: readonly number[];
  readonly dtS?: number;
  readonly keys?: readonly number[];
  readonly ok?: boolean;
}

export function inputsAt(moment: Moment): LogoInputs {
  const held = (count: number, on: readonly number[] = []): boolean[] =>
    Array.from({ length: count }, (_, index) => on.includes(index + 1));
  return {
    ...NO_INPUTS,
    digital: held(8, moment.on),
    analog: moment.ai ?? [],
    cursor: held(4, moment.keys),
    ok: moment.ok ?? false,
  };
}

/** Runs the moments one after another and gives the result of each scan. */
export function play(program: LogoProgram, moments: readonly Moment[]): ScanResult[] {
  let memory: LogoMemory = EMPTY_MEMORY;
  return moments.map((moment) => {
    const result = scan(program, inputsAt(moment), memory, moment.dtS ?? 0);
    memory = result.memory;
    return result;
  });
}

/** The bit of block `b` at each moment, as 1 and 0. */
export function bits(program: LogoProgram, moments: readonly Moment[], id = 'b'): string {
  return play(program, moments)
    .map((result) => (result.values.get(id) === true ? '1' : '0'))
    .join('');
}

/** The analog value of block `b` at each moment. */
export function numbers(program: LogoProgram, moments: readonly Moment[], id = 'b'): number[] {
  return play(program, moments).map((result) => result.numbers.get(id) ?? Number.NaN);
}
