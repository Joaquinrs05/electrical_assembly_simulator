import { panelOf } from './geometry';
import { moveRail, reshapeDuct, resizePlate, resizeRail, type LayoutError } from './layout';
import { fail, type Assembly, type Point, type Result } from './types';

/** What the user grabs to lay out the plate: a rail or duct by its body or an end, or the plate's corner. */
export type LayoutHandle =
  | {
      readonly kind: 'rail' | 'duct';
      readonly index: number;
      readonly part: 'body' | 'start' | 'end';
    }
  | { readonly kind: 'plate' };

/** Rails and ducts move in steps of this many millimetres; the plate grows in twice as much. */
export const LAYOUT_STEP = 5;

const snap = (value: number, step: number): number => Math.round(value / step) * step;

/**
 * The assembly after dragging a rail, a duct, one of their ends or the plate's corner by
 * `delta` millimetres from where it was, in steps, or why it cannot go there.
 */
export function dragLayout(
  assembly: Assembly,
  handle: LayoutHandle,
  delta: Point,
): Result<Assembly, LayoutError> {
  const step = { x: snap(delta.x, LAYOUT_STEP), y: snap(delta.y, LAYOUT_STEP) };
  const panel = panelOf(assembly);
  if (handle.kind === 'plate') {
    return resizePlate(assembly, {
      width: panel.width + snap(delta.x, 2 * LAYOUT_STEP),
      height: panel.height + snap(delta.y, 2 * LAYOUT_STEP),
    });
  }
  return handle.kind === 'rail'
    ? dragRail(assembly, handle, step)
    : dragDuct(assembly, handle, step);
}

interface Grab {
  readonly index: number;
  readonly part: 'body' | 'start' | 'end';
}

function dragRail(
  assembly: Assembly,
  { index, part }: Grab,
  d: Point,
): Result<Assembly, LayoutError> {
  const rail = panelOf(assembly).rails[index];
  if (rail === undefined) {
    return fail('unknown-rail');
  }
  if (part === 'body') {
    return moveRail(assembly, index, { x: rail.x + d.x, y: rail.y + d.y });
  }
  const span =
    part === 'start'
      ? { x: rail.x + d.x, length: rail.length - d.x }
      : { x: rail.x, length: rail.length + d.x };
  return resizeRail(assembly, index, span);
}

function dragDuct(
  assembly: Assembly,
  { index, part }: Grab,
  d: Point,
): Result<Assembly, LayoutError> {
  const duct = panelOf(assembly).ducts[index];
  if (duct === undefined) {
    return fail('unknown-duct');
  }
  const box = {
    body: { ...duct, x: duct.x + d.x, y: duct.y + d.y },
    start: { ...duct, x: duct.x + d.x, width: duct.width - d.x },
    end: { ...duct, width: duct.width + d.x },
  }[part];
  return reshapeDuct(assembly, index, box);
}
