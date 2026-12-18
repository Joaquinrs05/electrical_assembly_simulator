import { EMPTY_PROGRAM, addBlock } from '../../../core';
import {
  blockSize,
  canvasBox,
  freeSpot,
  inputPin,
  linkPath,
  outputPin,
  snap,
} from './block-geometry';

describe('block geometry', () => {
  it('sizes blocks by their pins and kind', () => {
    expect(blockSize('input')).toEqual({ width: 10, height: 10 });
    expect(blockSize('and')).toEqual({ width: 12, height: 22 });
    expect(blockSize('counter')).toEqual({ width: 18, height: 18 });
  });

  it('puts the input pins on the left and the output in the middle of the right edge', () => {
    const { program, id } = addBlock(EMPTY_PROGRAM, 'and', { x: 10, y: 20 });
    const block = program.blocks.find((item) => item.id === id);
    if (block === undefined) {
      throw new Error('no block');
    }
    expect(inputPin(block, 0)).toEqual({ x: 10, y: 26 });
    expect(inputPin(block, 3)).toEqual({ x: 10, y: 38 });
    expect(outputPin(block)).toEqual({ x: 22, y: 31 });
  });

  it('draws joins forward in straight runs, and backward under the blocks', () => {
    expect(linkPath({ x: 10, y: 5 }, { x: 30, y: 15 })).toBe('M 10 5 H 20 V 15 H 30');
    expect(linkPath({ x: 30, y: 5 }, { x: 10, y: 15 })).toBe('M 30 5 H 34 V 27 H 6 V 15 H 10');
  });

  it('places new blocks in their column, one under the other', () => {
    expect(freeSpot(EMPTY_PROGRAM, 'input')).toEqual({ x: 4, y: 4 });
    const one = addBlock(EMPTY_PROGRAM, 'input', freeSpot(EMPTY_PROGRAM, 'input')).program;
    expect(freeSpot(one, 'input')).toEqual({ x: 4, y: 18 });
    expect(freeSpot(one, 'output').x).toBe(80);
    expect(freeSpot(one, 'and').x).toBe(24);
    expect(freeSpot(one, 'counter').x).toBe(48);
    expect(snap(5.1)).toBe(6);
  });

  it('makes the canvas big enough for every block', () => {
    expect(canvasBox(EMPTY_PROGRAM)).toEqual({ x: 0, y: 0, width: 108, height: 86 });
    const far = addBlock(EMPTY_PROGRAM, 'counter', { x: 200, y: 100 }).program;
    expect(canvasBox(far)).toEqual({ x: 0, y: 0, width: 226, height: 134 });
  });
});
