import { describe, expect, it } from 'vitest';
import {
  addBlock,
  connect,
  disconnect,
  moveBlock,
  removeBlock,
  setParam,
  type ProgramError,
} from './edit';
import { EMPTY_PROGRAM, blockById, blockName, programDelays, type LogoProgram } from './program';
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
});
