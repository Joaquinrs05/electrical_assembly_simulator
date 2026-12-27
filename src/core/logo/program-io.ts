import { LAST_CLOCK_S } from './calendar';
import { canName, inRange, signalProblem } from './edit';
import { blockById, type Block, type BlockKind, type LogoProgram } from './program';
import { BLOCK_SPECS, isAnalogPin } from './specs';

/**
 * Version of a program saved on its own, to export it and pass it on. Version 2 added analog
 * blocks, references, texts and the clock, and took away the R of the wiping relay, which the
 * LOGO does not have.
 */
export const PROGRAM_FORMAT_VERSION = 2;
const READABLE_VERSIONS: readonly unknown[] = [1, PROGRAM_FORMAT_VERSION];

/** A program as versioned JSON. */
export function serializeProgram(program: LogoProgram): string {
  return JSON.stringify({ version: PROGRAM_FORMAT_VERSION, ...program }, null, 2);
}

/**
 * A program read from JSON, either saved on its own (with its version) or inside a LOGO of a saved
 * assembly; `null` if it is not a valid program: unknown blocks, wrong pins or joins to nowhere.
 */
export function parseProgram(data: unknown): LogoProgram | null {
  if (!isRecord(data) || !Array.isArray(data['blocks'])) {
    return null;
  }
  if ('version' in data && !READABLE_VERSIONS.includes(data['version'])) {
    return null;
  }
  const { clockS } = data;
  const blocks = data['blocks'].map(parseBlock);
  if (blocks.includes(null) || !(clockS === undefined || isClock(clockS))) {
    return null;
  }
  const program: LogoProgram = {
    blocks: blocks.filter((block) => block !== null),
    ...(clockS === undefined ? {} : { clockS }),
  };
  return joinsHold(program) ? program : null;
}

function parseBlock(data: unknown): Block | null {
  if (!isRecord(data) || typeof data['id'] !== 'string' || !isKind(data['kind'])) {
    return null;
  }
  const { id, kind, params, at } = data;
  const [inputs, extras] = [parseInputs(kind, data['inputs']), parseExtras(data)];
  return inputs === null || extras === null || !isParams(params) || !isPoint(at)
    ? null
    : { id, kind, inputs, params: readParams(kind, params), ...extras, at };
}

/**
 * The parameters the block has, each with its saved value or, if that is missing or one the LOGO
 * does not take, its default; anything else is left out.
 */
function readParams(kind: BlockKind, saved: Readonly<Record<string, number>>): Block['params'] {
  return Object.fromEntries(
    Object.entries(BLOCK_SPECS[kind].params).map(([key, usual]) => {
      const value = saved[key];
      return [key, value !== undefined && inRange(kind, key, value) ? value : usual];
    }),
  );
}

/** The references and the text of a block, if it has them; `null` if they are something else. */
function parseExtras(data: Record<string, unknown>): Pick<Block, 'refs' | 'text'> | null {
  const { refs, text } = data;
  if (!(refs === undefined || isRefs(refs)) || !(text === undefined || typeof text === 'string')) {
    return null;
  }
  return { ...(refs === undefined ? {} : { refs }), ...(text === undefined ? {} : { text }) };
}

/** What feeds each pin of a block; the wiping relay of version 1 loses its second pin. */
function parseInputs(kind: BlockKind, data: unknown): (string | null)[] | null {
  if (
    !Array.isArray(data) ||
    !data.every((source) => source === null || typeof source === 'string')
  ) {
    return null;
  }
  const inputs = kind === 'wiping' ? data.slice(0, 1) : data;
  return inputs.length === BLOCK_SPECS[kind].pins.length ? inputs : null;
}

/** Every id is used once, and every pin and reference names a block that can feed it. */
function joinsHold(program: LogoProgram): boolean {
  const { blocks } = program;
  return new Set(blocks.map((block) => block.id)).size === blocks.length
    ? blocks.every((block) => pinsHold(program, block) && refsHold(program, block))
    : false;
}

function pinsHold(program: LogoProgram, block: Block): boolean {
  return block.inputs.every((source, pin) => {
    const from = source === null ? null : blockById(program, source);
    const wanted = isAnalogPin(block.kind, pin) ? 'analog' : 'digital';
    return from === null || (from !== undefined && signalProblem(from.kind, wanted) === null);
  });
}

function refsHold(program: LogoProgram, block: Block): boolean {
  return Object.entries(block.refs ?? {}).every(([key, source]) => {
    const named = blockById(program, source);
    return named !== undefined && canName(block.kind, key, named.kind);
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isKind(value: unknown): value is BlockKind {
  return typeof value === 'string' && Object.hasOwn(BLOCK_SPECS, value);
}

function isClock(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= LAST_CLOCK_S;
}

function isParams(value: unknown): value is Record<string, number> {
  return isRecord(value) && Object.values(value).every((entry) => typeof entry === 'number');
}

function isRefs(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((entry) => typeof entry === 'string');
}

function isPoint(value: unknown): value is { x: number; y: number } {
  return isRecord(value) && typeof value['x'] === 'number' && typeof value['y'] === 'number';
}
