import { fail, ok, type Point, type Result } from '../types';
import {
  BLOCK_SPECS,
  IO_COUNT,
  MAX_COUNT,
  MAX_TIME_S,
  blockById,
  type Block,
  type BlockKind,
  type LogoProgram,
} from './program';

/** Why an edit of a program was refused. */
export type ProgramError =
  | 'unknown-block'
  | 'unknown-pin'
  | 'same-block'
  | 'unknown-param'
  | 'out-of-range'
  | 'number-taken';

const NUMBERED: readonly BlockKind[] = ['input', 'output', 'flag'];
/** Outputs and flags are written in one place only; inputs can be read anywhere. */
const UNIQUE: readonly BlockKind[] = ['output', 'flag'];
const TIMES: readonly string[] = ['delayS', 'onS', 'offS'];

/**
 * Adds a block with its default parameters and its pins free, numbered B001, B002… An input,
 * output or flag takes the first number no block of its kind has yet.
 */
export function addBlock(
  program: LogoProgram,
  kind: BlockKind,
  at: Point,
): { readonly program: LogoProgram; readonly id: string } {
  const spec = BLOCK_SPECS[kind];
  const id = freeId(program);
  const params = NUMBERED.includes(kind)
    ? { ...spec.params, number: freeNumber(program, kind) }
    : spec.params;
  const block: Block = { id, kind, inputs: spec.pins.map(() => null), params, at };
  return { program: { blocks: [...program.blocks, block] }, id };
}

export function moveBlock(
  program: LogoProgram,
  id: string,
  at: Point,
): Result<LogoProgram, ProgramError> {
  return change(program, id, (block) => ok({ ...block, at }));
}

/** Joins the output of `from` to an input pin of `to`, in place of whatever fed it. */
export function connect(
  program: LogoProgram,
  link: { readonly from: string; readonly to: string; readonly pin: number },
): Result<LogoProgram, ProgramError> {
  if (blockById(program, link.from) === undefined) {
    return fail('unknown-block');
  }
  if (link.from === link.to) {
    return fail('same-block');
  }
  return setPin(program, link.to, link.pin, link.from);
}

/** Frees an input pin. */
export function disconnect(
  program: LogoProgram,
  pin: { readonly to: string; readonly pin: number },
): Result<LogoProgram, ProgramError> {
  return setPin(program, pin.to, pin.pin, null);
}

/** Removes a block, and frees every pin it fed. */
export function removeBlock(program: LogoProgram, id: string): Result<LogoProgram, ProgramError> {
  if (blockById(program, id) === undefined) {
    return fail('unknown-block');
  }
  const blocks = program.blocks
    .filter((block) => block.id !== id)
    .map((block) => ({
      ...block,
      inputs: block.inputs.map((source) => (source === id ? null : source)),
    }));
  return ok({ blocks });
}

/** Sets a parameter: a number of I, Q or M, a time in seconds, or a counter value. */
export function setParam(
  program: LogoProgram,
  change: { readonly id: string; readonly key: string; readonly value: number },
): Result<LogoProgram, ProgramError> {
  const block = blockById(program, change.id);
  if (block === undefined) {
    return fail('unknown-block');
  }
  if (!(change.key in BLOCK_SPECS[block.kind].params)) {
    return fail('unknown-param');
  }
  if (!inRange(block.kind, change.key, change.value)) {
    return fail('out-of-range');
  }
  if (change.key === 'number' && numberTaken(program, block, change.value)) {
    return fail('number-taken');
  }
  return edit(program, { ...block, params: { ...block.params, [change.key]: change.value } });
}

function inRange(kind: BlockKind, key: string, value: number): boolean {
  if (!Number.isFinite(value)) {
    return false;
  }
  if (key === 'number') {
    const count = IO_COUNT[kind as 'input' | 'output' | 'flag'];
    return Number.isInteger(value) && value >= 1 && value <= count;
  }
  if (TIMES.includes(key)) {
    return value >= 0 && value <= MAX_TIME_S;
  }
  return Number.isInteger(value) && value >= 0 && value <= MAX_COUNT;
}

function numberTaken(program: LogoProgram, block: Block, number: number): boolean {
  return (
    UNIQUE.includes(block.kind) &&
    program.blocks.some(
      (other) =>
        other.id !== block.id && other.kind === block.kind && other.params['number'] === number,
    )
  );
}

function setPin(
  program: LogoProgram,
  id: string,
  pin: number,
  source: string | null,
): Result<LogoProgram, ProgramError> {
  return change(program, id, (block) =>
    Number.isInteger(pin) && pin >= 0 && pin < block.inputs.length
      ? ok({ ...block, inputs: block.inputs.map((old, index) => (index === pin ? source : old)) })
      : fail('unknown-pin'),
  );
}

function change(
  program: LogoProgram,
  id: string,
  update: (block: Block) => Result<Block, ProgramError>,
): Result<LogoProgram, ProgramError> {
  const block = blockById(program, id);
  if (block === undefined) {
    return fail('unknown-block');
  }
  const changed = update(block);
  return changed.ok ? edit(program, changed.value) : changed;
}

function edit(program: LogoProgram, block: Block): Result<LogoProgram, ProgramError> {
  return ok({ blocks: program.blocks.map((other) => (other.id === block.id ? block : other)) });
}

function freeId(program: LogoProgram): string {
  const taken = new Set(program.blocks.map((block) => block.id));
  for (let index = 1; ; index++) {
    const id = `B${String(index).padStart(3, '0')}`;
    if (!taken.has(id)) {
      return id;
    }
  }
}

function freeNumber(program: LogoProgram, kind: BlockKind): number {
  const used = new Set(
    program.blocks.filter((block) => block.kind === kind).map((block) => block.params['number']),
  );
  const count = IO_COUNT[kind as 'input' | 'output' | 'flag'];
  for (let number = 1; number <= count; number++) {
    if (!used.has(number)) {
      return number;
    }
  }
  return 1;
}
