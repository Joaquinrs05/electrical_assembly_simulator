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

/** Inputs, outputs, flags and constants: the small blocks. Those fed from the program go last. */
const SOURCES: readonly BlockKind[] = [
  'input',
  'cursor',
  'function-key',
  'shift-bit',
  'lo',
  'hi',
  'analog-input',
  'net-input',
  'net-analog-input',
];
const SINKS: readonly BlockKind[] = [
  'output',
  'open',
  'flag',
  'analog-output',
  'analog-flag',
  'net-output',
  'net-analog-output',
  'data-log',
];
const GATES: readonly BlockKind[] = [
  'and',
  'and-edge',
  'nand',
  'nand-edge',
  'or',
  'nor',
  'xor',
  'not',
];

/** Whether a block is drawn small, like I1 or Q1. */
export function isConnector(kind: BlockKind): boolean {
  return SOURCES.includes(kind) || SINKS.includes(kind);
}

/** How wide and tall a block is drawn. */
export function blockSize(kind: BlockKind): { readonly width: number; readonly height: number } {
  const pins = Math.max(BLOCK_SPECS[kind].pins.length, 1);
  const width = isConnector(kind) ? 10 : GATES.includes(kind) ? 12 : 18;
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
    .map((block) => block.at.y + blockSize(block.kind).height + textRoom(block.kind));
  return { x, y: bottoms.length === 0 ? GAP : snap(Math.max(...bottoms) + GAP) };
}

/** The room a block needs under it for what its parameters say. */
function textRoom(kind: BlockKind): number {
  return Object.keys(BLOCK_SPECS[kind].params).some((key) => key !== 'number') ? GAP : 0;
}

function columnOf(kind: BlockKind): number {
  if (SOURCES.includes(kind)) {
    return GAP;
  }
  if (SINKS.includes(kind)) {
    return 80;
  }
  return GATES.includes(kind) ? 24 : 48;
}

/** Room left past the last block, so it can always be dragged further right or down. */
const ROOM = { x: 24, y: 24 };
const SMALLEST = { width: 100, height: 70 };

/**
 * The canvas, in drawing units: the blocks and room past them, so it grows as blocks are dragged
 * towards its edge. On screen it is stretched to fill at least the visible area.
 */
export function canvasBox(program: LogoProgram): { width: number; height: number } {
  const right = program.blocks.map((block) => block.at.x + blockSize(block.kind).width + ROOM.x);
  const bottom = program.blocks.map((block) => block.at.y + blockSize(block.kind).height + ROOM.y);
  return {
    width: Math.max(SMALLEST.width, ...right),
    height: Math.max(SMALLEST.height, ...bottom),
  };
}

/** Screen pixels per drawing unit: the smallest, the starting and the largest zoom. */
export const ZOOM = { min: 3, start: 7, max: 18 } as const;
const ZOOM_STEP = 1.25;

/** The zoom after some steps in (positive) or out (negative), kept within its limits. */
export function zoomBy(zoom: number, steps: number): number {
  return limitZoom(zoom * ZOOM_STEP ** steps);
}

/** A zoom kept within its limits. */
export function limitZoom(zoom: number): number {
  return Math.min(ZOOM.max, Math.max(ZOOM.min, Math.round(zoom * 100) / 100));
}

function n(value: number): string {
  return String(Math.round(value * 100) / 100);
}
