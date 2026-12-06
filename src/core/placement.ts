import type { Box } from './types';

/** A device closer than this to a neighbour, or to the end of the rail, clips onto it. */
export const SNAP_DISTANCE = 6;

/** Positions are kept to a tenth of a millimetre, so that floating-point noise never builds up. */
const STEPS_PER_MM = 10;
const EPSILON = 1e-6;

/** A stretch of rail, from `start` to `end`, measured from the start of the rail. */
export interface Span {
  readonly start: number;
  readonly end: number;
}

/** The stretches of a rail of length `length` that no device takes. */
export function freeSpans(length: number, occupied: readonly Span[]): Span[] {
  const sorted = [...occupied].sort((a, b) => a.start - b.start);
  const free: Span[] = [];
  let cursor = 0;
  for (const span of sorted) {
    if (span.start > cursor + EPSILON) {
      free.push({ start: cursor, end: span.start });
    }
    cursor = Math.max(cursor, span.end);
  }
  if (length > cursor + EPSILON) {
    free.push({ start: cursor, end: length });
  }
  return free;
}

/** What `fitOnRail` needs: the rail length, the device width, where it was dropped and what is already there. */
export interface RailFit {
  readonly length: number;
  readonly width: number;
  readonly desiredX: number;
  readonly occupied: readonly Span[];
}

/**
 * Where a device dropped at `desiredX` ends up: in the nearest gap wide enough for it, clipped onto a
 * neighbour or the end of the rail when it is closer than `SNAP_DISTANCE`. `null` if no gap fits it.
 */
export function fitOnRail(fit: RailFit): number | null {
  const candidates = freeSpans(fit.length, fit.occupied)
    .filter((span) => span.end - span.start >= fit.width - EPSILON)
    .map((span) => snapInside(span, fit.width, fit.desiredX));
  let best: number | null = null;
  for (const candidate of candidates) {
    if (best === null || Math.abs(candidate - fit.desiredX) < Math.abs(best - fit.desiredX)) {
      best = candidate;
    }
  }
  return best;
}

function snapInside(span: Span, width: number, desiredX: number): number {
  const last = span.end - width;
  const x = Math.min(Math.max(desiredX, span.start), last);
  if (x - span.start < SNAP_DISTANCE) {
    return roundMm(span.start);
  }
  if (last - x < SNAP_DISTANCE) {
    return roundMm(last);
  }
  return roundMm(x);
}

/** Rounds a length to the tenth of a millimetre. */
export function roundMm(value: number): number {
  return Math.round(value * STEPS_PER_MM) / STEPS_PER_MM;
}

/** Whether two boxes share some area. Boxes that only touch along an edge do not overlap. */
export function boxesOverlap(a: Box, b: Box): boolean {
  return (
    a.x < b.x + b.width - EPSILON &&
    b.x < a.x + a.width - EPSILON &&
    a.y < b.y + b.height - EPSILON &&
    b.y < a.y + a.height - EPSILON
  );
}
