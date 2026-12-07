import type { Point, TerminalSide } from '../../core';

/** One end of a wire: where the terminal is and which way the wire leaves it. */
export interface WireEnd {
  readonly point: Point;
  readonly side: TerminalSide;
}

/** How round the corners of a wire are, in millimetres, as a real wire bends. */
export const CORNER_RADIUS = 2.5;

/** SVG path of a wire through square corners, each one rounded off. */
export function routePath(points: readonly Point[], radius = CORNER_RADIUS): string {
  const [first, ...rest] = points;
  if (first === undefined) {
    return '';
  }
  const parts = [`M ${format(first)}`];
  rest.forEach((corner, index) => {
    const before = points[index] ?? corner;
    const after = rest[index + 1];
    if (after === undefined) {
      parts.push(`L ${format(corner)}`);
      return;
    }
    const r = Math.min(radius, length(before, corner) / 2, length(corner, after) / 2);
    parts.push(
      `L ${format(toward(corner, before, r))} Q ${format(corner)} ${format(toward(corner, after, r))}`,
    );
  });
  return parts.join(' ');
}

function length(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** The point `distance` away from `from` towards `to`. */
function toward(from: Point, to: Point, distance: number): Point {
  const total = length(from, to);
  return total === 0
    ? from
    : {
        x: from.x + ((to.x - from.x) / total) * distance,
        y: from.y + ((to.y - from.y) / total) * distance,
      };
}

function format(point: Point): string {
  return `${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
}
