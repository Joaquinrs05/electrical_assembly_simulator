import { BLOCK_SPECS, type Block, type BlockKind, type LogoProgram } from './program';

/** Version of a program saved on its own, to export it and pass it on. */
export const PROGRAM_FORMAT_VERSION = 1;

/** A program as versioned JSON. */
export function serializeProgram(program: LogoProgram): string {
  return JSON.stringify({ version: PROGRAM_FORMAT_VERSION, blocks: program.blocks }, null, 2);
}

/**
 * A program read from JSON, either saved on its own (with its version) or inside a LOGO of a saved
 * assembly; `null` if it is not a valid program: unknown blocks, wrong pins or joins to nowhere.
 */
export function parseProgram(data: unknown): LogoProgram | null {
  if (!isRecord(data) || !Array.isArray(data['blocks'])) {
    return null;
  }
  if ('version' in data && data['version'] !== PROGRAM_FORMAT_VERSION) {
    return null;
  }
  const blocks = data['blocks'].map(parseBlock);
  if (blocks.some((block) => block === null)) {
    return null;
  }
  const valid = blocks.filter((block): block is Block => block !== null);
  return joinsHold(valid) ? { blocks: valid } : null;
}

function parseBlock(data: unknown): Block | null {
  if (!isRecord(data) || typeof data['id'] !== 'string' || !isKind(data['kind'])) {
    return null;
  }
  const { inputs, params, at } = data;
  const kind = data['kind'];
  const pinsHold =
    Array.isArray(inputs) &&
    inputs.length === BLOCK_SPECS[kind].pins.length &&
    inputs.every((source) => source === null || typeof source === 'string');
  if (!pinsHold || !isParams(params) || !isPoint(at)) {
    return null;
  }
  return { id: data['id'], kind, inputs: inputs as (string | null)[], params, at };
}

/** Every id is used once, and every pin is fed by a block of the program. */
function joinsHold(blocks: readonly Block[]): boolean {
  const ids = new Set(blocks.map((block) => block.id));
  return (
    ids.size === blocks.length &&
    blocks.every((block) => block.inputs.every((source) => source === null || ids.has(source)))
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isKind(value: unknown): value is BlockKind {
  return typeof value === 'string' && Object.hasOwn(BLOCK_SPECS, value);
}

function isParams(value: unknown): value is Record<string, number> {
  return isRecord(value) && Object.values(value).every((entry) => typeof entry === 'number');
}

function isPoint(value: unknown): value is { x: number; y: number } {
  return isRecord(value) && typeof value['x'] === 'number' && typeof value['y'] === 'number';
}
