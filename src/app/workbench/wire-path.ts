import type { Point, TerminalSide } from '../../core';

/** One end of a wire: where the terminal is and which way the wire leaves it. */
export interface WireEnd {
  readonly point: Point;
  readonly side: TerminalSide;
}

/** The shortest and longest curve the wire makes as it leaves a terminal, in millimetres. */
export const MIN_SLACK = 12;
export const MAX_SLACK = 70;

const SLACK_PER_MM = 0.45;

const DIRECTION: Readonly<Record<TerminalSide, Point>> = {
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/**
 * SVG path of a loose wire: a cubic curve that leaves each terminal the way the terminal faces, with
 * more slack the further apart the terminals are, as a real wire would hang.
 */
export function wirePath(a: WireEnd, b: WireEnd): string {
  const distance = Math.hypot(b.point.x - a.point.x, b.point.y - a.point.y);
  const slack = Math.min(Math.max(distance * SLACK_PER_MM, MIN_SLACK), MAX_SLACK);
  const c1 = away(a, slack);
  const c2 = away(b, slack);
  return `M ${format(a.point)} C ${format(c1)} ${format(c2)} ${format(b.point)}`;
}

function away(end: WireEnd, slack: number): Point {
  const direction = DIRECTION[end.side];
  return { x: end.point.x + direction.x * slack, y: end.point.y + direction.y * slack };
}

function format(point: Point): string {
  return `${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
}
