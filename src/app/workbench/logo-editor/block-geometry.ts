import {
  BLOCK_SPECS,
  type Block,
  type BlockKind,
  type LogoProgram,
  type Point,
} from '../../../core';

/** The editor's drawing units: a block's pins are 4 apart and positions snap to 2. */
export const PIN_PITCH = 4;
export const GRID = 2;
const TOP = 6;
const GAP = 4;

const IO: readonly BlockKind[] = ['input', 'output', 'flag', 'hi', 'lo'];
const GATES: readonly BlockKind[] = ['and', 'or', 'nand', 'nor', 'xor', 'not'];

/** How wide and tall a block is drawn. */
export function blockSize(kind: BlockKind): { readonly width: number; readonly height: number } {
  const pins = Math.max(BLOCK_SPECS[kind].pins.length, 1);
  const width = IO.includes(kind) ? 10 : GATES.includes(kind) ? 12 : 18;
  return { width, height: TOP + (pins - 1) * PIN_PITCH + GAP };
}

/** Where an input pin of a block is, on its left edge. */
export function inputPin(block: Block, pin: number): Point {
  return { x: block.at.x, y: block.at.y + TOP + pin * PIN_PITCH };
}

/** Where a block's output is, in the middle of its right edge. */
export function outputPin(block: Block): Point {
  const { width, height } = blockSize(block.kind);
  return { x: block.at.x + width, y: block.at.y + height / 2 };
}

/**
 * The line from one block's output to another's input, in straight runs: across and down, or,
 * when it has to go back to the left, under both blocks.
 */
export function linkPath(from: Point, to: Point): string {
  if (to.x >= from.x + 2 * GAP) {
    const middle = snap((from.x + to.x) / 2);
    return `M ${n(from.x)} ${n(from.y)} H ${n(middle)} V ${n(to.y)} H ${n(to.x)}`;
  }
  const below = Math.max(from.y, to.y) + 3 * GAP;
  return [
    `M ${n(from.x)} ${n(from.y)}`,
    `H ${n(from.x + GAP)}`,
    `V ${n(below)}`,
    `H ${n(to.x - GAP)}`,
    `V ${n(to.y)}`,
    `H ${n(to.x)}`,
  ].join(' ');
}

/** Rounds a coordinate to the grid. */
export function snap(value: number): number {
  return Math.round(value / GRID) * GRID;
}

/** Where a new block goes: in its column (inputs, functions, specials, outputs), under the last one. */
export function freeSpot(program: LogoProgram, kind: BlockKind): Point {
  const x = columnOf(kind);
  const bottoms = program.blocks
    .filter((block) => block.at.x === x)
    .map((block) => block.at.y + blockSize(block.kind).height);
  return { x, y: bottoms.length === 0 ? GAP : snap(Math.max(...bottoms) + GAP) };
}

function columnOf(kind: BlockKind): number {
  if (kind === 'input' || kind === 'hi' || kind === 'lo') {
    return GAP;
  }
  if (kind === 'output' || kind === 'flag') {
    return 80;
  }
  return GATES.includes(kind) ? 24 : 48;
}

/** Room left past the last block, so it can always be dragged further right or down. */
const ROOM = { x: 60, y: 40 };
const SMALLEST = { width: 100, height: 70 };

/**
 * The canvas: at least the visible view (in drawing units), and past the blocks by a margin, so
 * the canvas grows as blocks are dragged towards its edge.
 */
export function canvasBox(
  program: LogoProgram,
  view: { readonly width: number; readonly height: number },
): { x: number; y: number; width: number; height: number } {
  const right = program.blocks.map((block) => block.at.x + blockSize(block.kind).width + ROOM.x);
  const bottom = program.blocks.map((block) => block.at.y + blockSize(block.kind).height + ROOM.y);
  return {
    x: 0,
    y: 0,
    width: Math.ceil(Math.max(SMALLEST.width, view.width, ...right)),
    height: Math.ceil(Math.max(SMALLEST.height, view.height, ...bottom)),
  };
}

/** Screen pixels per drawing unit: the smallest, the starting and the largest zoom. */
export const ZOOM = { min: 3, start: 7, max: 18 } as const;
const ZOOM_STEP = 1.25;

/** The zoom after some steps in (positive) or out (negative), kept within its limits. */
export function zoomBy(zoom: number, steps: number): number {
  const next = zoom * ZOOM_STEP ** steps;
  return Math.min(ZOOM.max, Math.max(ZOOM.min, Math.round(next * 100) / 100));
}

function n(value: number): string {
  return String(Math.round(value * 100) / 100);
}
