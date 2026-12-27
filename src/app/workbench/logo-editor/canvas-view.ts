import { Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import type { Point } from '../../../core';
import { Fingers } from '../panel/fingers';
import { wheelSteps } from '../panel/view';
import { ZOOM, limitZoom, zoomBy } from './block-geometry';

interface Pan {
  readonly client: Point;
  readonly scroll: Point;
}

/** Two fingers on the canvas: how far apart they started, at which zoom, and what is between them. */
interface Pinch {
  readonly spread: number;
  readonly zoom: number;
  /** In drawing units. */
  readonly point: Point;
}

/**
 * How the editor's canvas is looked at: its zoom, and dragging the empty canvas around like a
 * sheet of paper. Made in an injection context.
 */
export class CanvasView {
  /** Screen pixels per drawing unit. */
  readonly zoom = signal<number>(ZOOM.start);
  readonly percent = computed(() => Math.round((this.zoom() / ZOOM.start) * 100));

  private readonly injector = inject(Injector);
  private readonly fingers = new Fingers();
  private pan: Pan | null = null;
  private pinch: Pinch | null = null;

  constructor(private readonly area: () => HTMLElement) {}

  /** Zooms in or out by some steps, keeping still the point under the pointer, or the middle. */
  zoomBy(steps: number, client?: Point): void {
    this.zoomTo(zoomBy(this.zoom(), steps), client);
  }

  /** Back to the starting zoom. */
  resetZoom(): void {
    this.zoomTo(ZOOM.start);
  }

  private zoomTo(after: number, client?: Point): void {
    if (after !== this.zoom()) {
      const offset = this.offsetOf(client);
      this.show(this.pointAt(offset), offset, after);
    }
  }

  /** Zooms so that a point of the drawing is at an offset from the corner of the visible area. */
  private show(point: Point, offset: Point, zoom: number): void {
    this.zoom.set(zoom);
    afterNextRender(
      () => {
        const element = this.area();
        element.scrollLeft = point.x * zoom - offset.x;
        element.scrollTop = point.y * zoom - offset.y;
      },
      { injector: this.injector },
    );
  }

  /** Where a screen point is in the visible area; its middle when there is none. */
  private offsetOf(client?: Point): Point {
    const element = this.area();
    if (client === undefined) {
      return { x: element.clientWidth / 2, y: element.clientHeight / 2 };
    }
    const box = element.getBoundingClientRect();
    return { x: client.x - box.left, y: client.y - box.top };
  }

  /** The point of the drawing at an offset from the corner of the visible area. */
  private pointAt(offset: Point): Point {
    const element = this.area();
    const zoom = this.zoom();
    return { x: (element.scrollLeft + offset.x) / zoom, y: (element.scrollTop + offset.y) / zoom };
  }

  /** A finger goes down on the canvas. Returns whether there are more than one now: a pinch. */
  pressFinger(event: PointerEvent): boolean {
    this.fingers.press(event);
    const pair = this.fingers.pair();
    this.pinch =
      pair === null
        ? null
        : {
            spread: pair.spread,
            zoom: this.zoom(),
            point: this.pointAt(this.offsetOf(pair.middle)),
          };
    if (this.fingers.count > 1) {
      this.pan = null;
    }
    return this.fingers.count > 1;
  }

  /** Follows a finger. Returns whether it is pinching, so it does nothing else. */
  moveFinger(event: PointerEvent): boolean {
    const pair = this.fingers.move(event) ? this.fingers.pair() : null;
    if (this.pinch !== null && pair !== null) {
      const zoom = limitZoom((this.pinch.zoom * pair.spread) / this.pinch.spread);
      this.show(this.pinch.point, this.offsetOf(pair.middle), zoom);
    }
    return this.pinch !== null;
  }

  liftFinger(event: PointerEvent): void {
    this.fingers.release(event);
    if (this.fingers.count < 2) {
      this.pinch = null;
    }
  }

  /** Ctrl and the wheel, or pinching a touchpad, zoom; the plain wheel scrolls as usual. */
  wheel(event: WheelEvent): void {
    if (!event.ctrlKey && !event.metaKey) {
      return;
    }
    event.preventDefault();
    this.zoomBy(-wheelSteps(event), { x: event.clientX, y: event.clientY });
  }

  /** Starts dragging the canvas around from a point on its empty background. */
  startPan(event: PointerEvent): void {
    const element = this.area();
    this.pan = {
      client: { x: event.clientX, y: event.clientY },
      scroll: { x: element.scrollLeft, y: element.scrollTop },
    };
  }

  /** Moves the canvas with the pointer; false when it is not being dragged. */
  movePan(event: PointerEvent): boolean {
    if (this.pan === null) {
      return false;
    }
    const element = this.area();
    element.scrollLeft = this.pan.scroll.x - (event.clientX - this.pan.client.x);
    element.scrollTop = this.pan.scroll.y - (event.clientY - this.pan.client.y);
    return true;
  }

  endPan(): void {
    this.pan = null;
  }
}
