import type { Box, Point } from '../../../core';
import { clientOf } from './gestures';
import { distance, panned, zoomed } from './view';

/** Two fingers on the screen: how far apart they are and the point between them, in pixels. */
export interface FingerPair {
  readonly spread: number;
  readonly middle: Point;
}

/** The fingers on a surface that zooms with a pinch. The mouse and the pen are not followed. */
export class Fingers {
  private readonly down = new Map<number, Point>();

  get count(): number {
    return this.down.size;
  }

  press(event: PointerEvent): void {
    if (event.pointerType !== 'touch') {
      return;
    }
    if (event.isPrimary) {
      // The first finger of all: any other still noted was lifted where nobody saw it.
      this.down.clear();
    }
    this.down.set(event.pointerId, clientOf(event));
  }

  /** Follows a finger that went down on the surface. Returns whether it is one of them. */
  move(event: PointerEvent): boolean {
    if (!this.down.has(event.pointerId)) {
      return false;
    }
    this.down.set(event.pointerId, clientOf(event));
    return true;
  }

  release(event: PointerEvent): void {
    this.down.delete(event.pointerId);
  }

  /** The two fingers of a pinch, or `null` unless there are exactly two. */
  pair(): FingerPair | null {
    const [a, b, ...rest] = [...this.down.values()];
    if (a === undefined || b === undefined || rest.length > 0) {
      return null;
    }
    // Two fingers never touch the same point; at least a pixel apart, so the zoom stays finite.
    return {
      spread: Math.max(distance(a, b), 1),
      middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  }
}

/** How a pinch started: the fingers, and the view they found. */
export interface Pinch {
  readonly pair: FingerPair;
  readonly view: Box;
  /** The point of the plate between the fingers, in millimetres. */
  readonly centre: Point;
  readonly mmPerPx: number;
}

/** The view a pinch leaves: the plate grows with the fingers' spread and follows their middle. */
export function pinched(start: Pinch, now: FingerPair): Box {
  const view = zoomed(start.view, start.pair.spread / now.spread, start.centre);
  const mmPerPx = start.mmPerPx * (view.width / start.view.width);
  const dx = (now.middle.x - start.pair.middle.x) * mmPerPx;
  const dy = (now.middle.y - start.pair.middle.y) * mmPerPx;
  return panned(view, dx, dy);
}
