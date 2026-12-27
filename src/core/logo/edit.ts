import { fail, ok, type Point, type Result } from '../types';
import { PARAM_RULES, fitsRule } from './params';
import { NUMBERED, blockById, type Block, type BlockKind, type LogoProgram } from './program';
import { BLOCK_SPECS, isAnalogPin } from './specs';

/** Why an edit of a program was refused. */
export type ProgramError =
  | 'unknown-block'
  | 'unknown-pin'
  | 'same-block'
  | 'unknown-param'
  | 'out-of-range'
  | 'number-taken'
  | 'no-output'
  | 'needs-analog'
  | 'needs-digital'
  | 'bad-reference';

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
  const params =
    NUMBERED[kind] === undefined
      ? spec.params
      : { ...spec.params, number: freeNumber(program, kind) };
  const text = spec.text === undefined ? {} : { text: spec.text };
  const block: Block = { id, kind, inputs: spec.pins.map(() => null), params, ...text, at };
  return { program: { ...program, blocks: [...program.blocks, block] }, id };
}

export function moveBlock(
  program: LogoProgram,
  id: string,
  at: Point,
): Result<LogoProgram, ProgramError> {
  return change(program, id, (block) => ok({ ...block, at }));
}

/**
 * Joins the output of `from` to an input pin of `to`, in place of whatever fed it. An analog
 * value only goes to an analog pin, and a bit to a digital one.
 */
export function connect(
  program: LogoProgram,
  link: { readonly from: string; readonly to: string; readonly pin: number },
): Result<LogoProgram, ProgramError> {
  const [from, to] = [blockById(program, link.from), blockById(program, link.to)];
  if (from === undefined || to === undefined) {
    return fail('unknown-block');
  }
  if (link.from === link.to) {
    return fail('same-block');
  }
  if (link.pin in to.inputs) {
    const problem = signalProblem(from.kind, isAnalogPin(to.kind, link.pin) ? 'analog' : 'digital');
    if (problem !== null) {
      return fail(problem);
    }
  }
  return setPin(program, link.to, link.pin, link.from);
}

/** Why the output of a block cannot go to a pin that takes one kind of signal, if it cannot. */
export function signalProblem(
  from: BlockKind,
  wanted: 'analog' | 'digital',
): 'no-output' | 'needs-analog' | 'needs-digital' | null {
  const { out } = BLOCK_SPECS[from];
  if (out === 'none') {
    return 'no-output';
  }
  if (out === wanted) {
    return null;
  }
  return wanted === 'analog' ? 'needs-analog' : 'needs-digital';
}

/** Frees an input pin. */
export function disconnect(
  program: LogoProgram,
  pin: { readonly to: string; readonly pin: number },
): Result<LogoProgram, ProgramError> {
  return setPin(program, pin.to, pin.pin, null);
}

/** Removes a block, and frees every pin it fed and every parameter that took its value. */
export function removeBlock(program: LogoProgram, id: string): Result<LogoProgram, ProgramError> {
  if (blockById(program, id) === undefined) {
    return fail('unknown-block');
  }
  const blocks = program.blocks
    .filter((block) => block.id !== id)
    .map((block) => ({
      ...withRefs(
        block,
        Object.entries(block.refs ?? {}).filter(([, source]) => source !== id),
      ),
      inputs: block.inputs.map((source) => (source === id ? null : source)),
    }));
  return ok({ ...program, blocks });
}

/** Sets a parameter: the number of I, Q or M, a time in seconds, a threshold… */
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
  const own = Object.entries(block.refs ?? {}).filter(([key]) => key !== change.key);
  return edit(program, {
    ...withRefs(block, own),
    params: { ...block.params, [change.key]: change.value },
  });
}

/**
 * Makes a parameter take the actual value of another block, or watch it, instead of its own
 * number; `null` goes back to the number.
 */
export function setRef(
  program: LogoProgram,
  change: { readonly id: string; readonly key: string; readonly source: string | null },
): Result<LogoProgram, ProgramError> {
  const block = blockById(program, change.id);
  if (block === undefined) {
    return fail('unknown-block');
  }
  const { key, source } = change;
  const others = Object.entries(block.refs ?? {}).filter(([other]) => other !== key);
  if (source === null) {
    return edit(program, withRefs(block, others));
  }
  const named = blockById(program, source);
  return named !== undefined && source !== block.id && canName(block.kind, key, named.kind)
    ? edit(program, withRefs(block, [...others, [key, source]]))
    : fail('bad-reference');
}

/** Whether a parameter of a block can name a block of another kind. */
export function canName(kind: BlockKind, key: string, named: BlockKind): boolean {
  const { params, watches } = BLOCK_SPECS[kind];
  if (watches.includes(key)) {
    return kind === 'math-error' ? named === 'math' : BLOCK_SPECS[named].out !== 'none';
  }
  return key in params && PARAM_RULES[key]?.ref === true && BLOCK_SPECS[named].measures;
}

/** Sets the text of a message. */
export function setText(
  program: LogoProgram,
  id: string,
  text: string,
): Result<LogoProgram, ProgramError> {
  return change(program, id, (block) =>
    BLOCK_SPECS[block.kind].text === undefined ? fail('unknown-param') : ok({ ...block, text }),
  );
}

function withRefs(block: Block, refs: readonly (readonly [string, string])[]): Block {
  const { id, kind, inputs, params, text, at } = block;
  return {
    id,
    kind,
    inputs,
    params,
    ...(refs.length === 0 ? {} : { refs: Object.fromEntries(refs) }),
    ...(text === undefined ? {} : { text }),
    at,
  };
}

export function inRange(kind: BlockKind, key: string, value: number): boolean {
  if (key === 'number') {
    return Number.isInteger(value) && value >= 1 && value <= (NUMBERED[kind]?.count ?? 0);
  }
  const rule = PARAM_RULES[key];
  return rule !== undefined && fitsRule(rule, value);
}

function numberTaken(program: LogoProgram, block: Block, number: number): boolean {
  return (
    NUMBERED[block.kind]?.unique === true &&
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
  return ok({
    ...program,
    blocks: program.blocks.map((other) => (other.id === block.id ? block : other)),
  });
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
  const count = NUMBERED[kind]?.count ?? 0;
  for (let number = 1; number <= count; number++) {
    if (!used.has(number)) {
      return number;
    }
  }
  return 1;
}
