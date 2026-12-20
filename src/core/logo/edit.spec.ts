import { describe, expect, it } from 'vitest';
import {
  addBlock,
  connect,
  disconnect,
  moveBlock,
  removeBlock,
  setParam,
  setRef,
  setText,
  type ProgramError,
} from './edit';
import {
  EMPTY_PROGRAM,
  blockById,
  blockName,
  programDelays,
  type BlockKind,
  type LogoProgram,
} from './program';
import { PROGRAM_FORMAT_VERSION, parseProgram, serializeProgram } from './program-io';
import type { Result } from '../types';

function value<T>(result: Result<T, ProgramError>): T {
  if (!result.ok) {
    throw new Error(`Expected success, got ${result.error}`);
  }
  return result.value;
}

/** I1 → B002 AND → Q1, built with the editing operations. */
function sample(): LogoProgram {
  let program = EMPTY_PROGRAM;
  program = addBlock(program, 'input', { x: 0, y: 0 }).program;
  program = addBlock(program, 'and', { x: 4, y: 0 }).program;
  program = addBlock(program, 'output', { x: 8, y: 0 }).program;
  program = value(connect(program, { from: 'B001', to: 'B002', pin: 0 }));
  return value(connect(program, { from: 'B002', to: 'B003', pin: 0 }));
}

describe('editing a program', () => {
  it('numbers blocks B001, B002… and gives each input, output and flag the first free number', () => {
    let program = EMPTY_PROGRAM;
    const ids: string[] = [];
    for (const kind of ['input', 'output', 'output', 'flag', 'on-delay'] as const) {
      const added = addBlock(program, kind, { x: 0, y: 0 });
      program = added.program;
      ids.push(added.id);
    }
    expect(ids).toEqual(['B001', 'B002', 'B003', 'B004', 'B005']);
    expect(program.blocks.map(blockName)).toEqual(['I1', 'Q1', 'Q2', 'M1', 'B005']);
    expect(blockById(program, 'B005')?.params).toEqual({ delayS: 3 });
    expect(blockById(program, 'B005')?.inputs).toEqual([null]);
  });

  it('joins an output to an input pin, and frees it again', () => {
    const program = sample();
    expect(blockById(program, 'B002')?.inputs).toEqual(['B001', null, null, null]);
    const freed = value(disconnect(program, { to: 'B002', pin: 0 }));
    expect(blockById(freed, 'B002')?.inputs).toEqual([null, null, null, null]);
  });

  it('refuses joins to pins or blocks that do not exist, and a block to itself', () => {
    const program = sample();
    const error = (result: Result<LogoProgram, ProgramError>) => (result.ok ? null : result.error);
    expect(error(connect(program, { from: 'B009', to: 'B002', pin: 1 }))).toBe('unknown-block');
    expect(error(connect(program, { from: 'B001', to: 'B002', pin: 4 }))).toBe('unknown-pin');
    expect(error(connect(program, { from: 'B002', to: 'B002', pin: 1 }))).toBe('same-block');
    expect(error(connect(program, { from: 'B002', to: 'B001', pin: 0 }))).toBe('unknown-pin');
    expect(error(disconnect(program, { to: 'B007', pin: 0 }))).toBe('unknown-block');
  });

  it('moves a block, and removes one with every join to it', () => {
    const moved = value(moveBlock(sample(), 'B002', { x: 5, y: 2 }));
    expect(blockById(moved, 'B002')?.at).toEqual({ x: 5, y: 2 });
    const removed = value(removeBlock(moved, 'B002'));
    expect(removed.blocks.map((block) => block.id)).toEqual(['B001', 'B003']);
    expect(blockById(removed, 'B003')?.inputs).toEqual([null]);
    expect(moveBlock(removed, 'B002', { x: 0, y: 0 }).ok).toBe(false);
    expect(removeBlock(removed, 'B002').ok).toBe(false);
  });

  it('sets parameters within their range, and keeps outputs and flags unique', () => {
    let program = sample();
    program = addBlock(program, 'off-delay', { x: 0, y: 4 }).program;
    program = value(setParam(program, { id: 'B004', key: 'delayS', value: 7.5 }));
    expect(programDelays(program)).toEqual([7.5]);
    const error = (result: Result<LogoProgram, ProgramError>) => (result.ok ? null : result.error);
    expect(error(setParam(program, { id: 'B004', key: 'delayS', value: -1 }))).toBe('out-of-range');
    expect(error(setParam(program, { id: 'B004', key: 'onS', value: 1 }))).toBe('unknown-param');
    expect(error(setParam(program, { id: 'B001', key: 'number', value: 9 }))).toBe('out-of-range');
    expect(error(setParam(program, { id: 'B001', key: 'number', value: 1.5 }))).toBe(
      'out-of-range',
    );
    program = addBlock(program, 'output', { x: 0, y: 6 }).program;
    expect(error(setParam(program, { id: 'B005', key: 'number', value: 1 }))).toBe('number-taken');
    expect(error(setParam(program, { id: 'B009', key: 'number', value: 1 }))).toBe('unknown-block');
    const twoInputs = addBlock(program, 'input', { x: 0, y: 8 }).program;
    expect(value(setParam(twoInputs, { id: 'B006', key: 'number', value: 1 })).blocks).toHaveLength(
      6,
    );
  });
});

/** One block of each kind, B001, B002… */
function blocksOf(...kinds: BlockKind[]): LogoProgram {
  return kinds.reduce(
    (program, kind) => addBlock(program, kind, { x: 0, y: 0 }).program,
    EMPTY_PROGRAM,
  );
}

describe('editing analog blocks, references and texts', () => {
  const error = (result: Result<LogoProgram, ProgramError>) => (result.ok ? null : result.error);

  it('names each block as LOGO!Soft does', () => {
    const program = blocksOf('cursor', 'shift-bit', 'analog-flag', 'net-analog-output', 'open');
    expect(program.blocks.map(blockName)).toEqual(['C1▲', 'S1.1', 'AM1', 'NAQ1', 'X1']);
  });

  it('joins analog values to analog pins only, and bits to digital ones', () => {
    const program = blocksOf('input', 'analog-input', 'amplifier', 'and', 'open');
    expect(error(connect(program, { from: 'B002', to: 'B003', pin: 0 }))).toBeNull();
    expect(error(connect(program, { from: 'B001', to: 'B003', pin: 0 }))).toBe('needs-analog');
    expect(error(connect(program, { from: 'B002', to: 'B004', pin: 0 }))).toBe('needs-digital');
    expect(error(connect(program, { from: 'B005', to: 'B004', pin: 0 }))).toBe('no-output');
  });

  it('lets a parameter take the value of another block, until it gets a number or that block goes', () => {
    const program = blocksOf('math', 'counter', 'input', 'math-error', 'data-log');
    const ref = (id: string, key: string, source: string | null) =>
      setRef(program, { id, key, source });
    const taken = value(ref('B001', 'v1', 'B002'));
    expect(blockById(taken, 'B001')?.refs).toEqual({ v1: 'B002' });
    expect(blockById(value(removeBlock(taken, 'B002')), 'B001')?.refs).toBeUndefined();
    const number = value(setParam(taken, { id: 'B001', key: 'v1', value: 5 }));
    expect(blockById(number, 'B001')?.refs).toBeUndefined();
    expect(
      blockById(value(setRef(taken, { id: 'B001', key: 'v1', source: null })), 'B001')?.refs,
    ).toBeUndefined();
    expect(error(ref('B001', 'v1', 'B003'))).toBe('bad-reference');
    expect(error(ref('B001', 'v1', 'B001'))).toBe('bad-reference');
    expect(error(ref('B001', 'point', 'B002'))).toBe('bad-reference');
    expect(error(ref('B004', 'source', 'B002'))).toBe('bad-reference');
    expect(error(ref('B004', 'source', 'B001'))).toBeNull();
    expect(error(ref('B005', 'log1', 'B003'))).toBeNull();
    expect(error(ref('B009', 'v1', 'B001'))).toBe('unknown-block');
  });

  it('sets the text of a message, and refuses values a parameter cannot take', () => {
    const program = blocksOf('message', 'yearly', 'filter', 'weekly');
    expect(blockById(value(setText(program, 'B001', 'Puerta abierta')), 'B001')?.text).toBe(
      'Puerta abierta',
    );
    expect(error(setText(program, 'B002', 'x'))).toBe('unknown-param');
    const set = (id: string, key: string, value: number) =>
      error(setParam(program, { id, key, value }));
    expect(set('B002', 'onDate', 20_261_340)).toBe('out-of-range');
    expect(set('B002', 'onDate', 20_260_315)).toBeNull();
    expect(set('B003', 'samples', 10)).toBe('out-of-range');
    expect(set('B003', 'samples', 16)).toBeNull();
    expect(set('B004', 'on1', -1)).toBeNull();
    expect(set('B004', 'on1', 1440)).toBe('out-of-range');
  });
});

describe('saving a program', () => {
  it('writes it with a version and reads it back', () => {
    const text = serializeProgram(sample());
    expect(JSON.parse(text)).toMatchObject({ version: PROGRAM_FORMAT_VERSION });
    expect(parseProgram(JSON.parse(text))).toEqual(sample());
  });

  it('refuses what is not a valid program', () => {
    const good = JSON.parse(serializeProgram(sample())) as { blocks: unknown[] };
    const broken = (change: (blocks: Record<string, unknown>[]) => void): unknown => {
      const copy = JSON.parse(JSON.stringify(good)) as typeof good;
      change(copy.blocks as Record<string, unknown>[]);
      return copy;
    };
    expect(parseProgram('nope')).toBeNull();
    expect(parseProgram({ version: 99, blocks: [] })).toBeNull();
    expect(parseProgram({ version: PROGRAM_FORMAT_VERSION, blocks: 'x' })).toBeNull();
    expect(
      parseProgram(broken((blocks) => (blocks[1] = { ...blocks[1], kind: 'magic' }))),
    ).toBeNull();
    expect(
      parseProgram(broken((blocks) => (blocks[1] = { ...blocks[1], inputs: ['B001'] }))),
    ).toBeNull();
    expect(
      parseProgram(broken((blocks) => (blocks[2] = { ...blocks[2], inputs: ['B404'] }))),
    ).toBeNull();
    expect(parseProgram(broken((blocks) => (blocks[2] = { ...blocks[2], id: 'B001' })))).toBeNull();
    expect(
      parseProgram(broken((blocks) => (blocks[0] = { ...blocks[0], params: { number: 'one' } }))),
    ).toBeNull();
    expect(
      parseProgram(broken((blocks) => (blocks[0] = { ...blocks[0], at: { x: 1 } }))),
    ).toBeNull();
    expect(parseProgram(broken((blocks) => ((blocks as unknown[])[0] = 'B001')))).toBeNull();
  });

  it('keeps the references, the texts and the clock', () => {
    let program = blocksOf('message', 'math', 'counter');
    program = value(setText(program, 'B001', 'Hola {B003}'));
    program = value(setRef(program, { id: 'B002', key: 'v2', source: 'B003' }));
    const saved = { ...program, clockS: 820_000_000 };
    expect(parseProgram(JSON.parse(serializeProgram(saved)))).toEqual(saved);
  });

  it('refuses references to nowhere, texts that are not text, and analog values in digital pins', () => {
    const good = blocksOf('math', 'analog-input', 'and');
    const withBlock = (index: number, change: Record<string, unknown>): unknown => ({
      blocks: good.blocks.map((block, at) => (at === index ? { ...block, ...change } : block)),
    });
    expect(parseProgram(withBlock(0, { refs: { v1: 'B002' } }))).not.toBeNull();
    expect(parseProgram(withBlock(0, { refs: { v1: 'B404' } }))).toBeNull();
    expect(parseProgram(withBlock(0, { refs: 'B002' }))).toBeNull();
    expect(parseProgram(withBlock(0, { text: 3 }))).toBeNull();
    expect(parseProgram(withBlock(2, { inputs: ['B002', null, null, null] }))).toBeNull();
    expect(parseProgram({ ...good, clockS: 'now' })).toBeNull();
  });

  it('reads version 1, whose wiping relay had an R the LOGO does not have', () => {
    const at = { x: 0, y: 0 };
    const old = {
      version: 1,
      blocks: [
        { id: 'B001', kind: 'input', inputs: [], params: { number: 1 }, at },
        { id: 'B002', kind: 'wiping', inputs: ['B001', 'B001'], params: { delayS: 4 }, at },
      ],
    };
    const read = parseProgram(old);
    expect(read?.blocks[1]).toEqual({
      id: 'B002',
      kind: 'wiping',
      inputs: ['B001'],
      params: { delayS: 4 },
      at,
    });
    expect(PROGRAM_FORMAT_VERSION).toBe(2);
  });
});
