import {
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  type Signal,
} from '@angular/core';
import type { Point } from '../../../core';
import { ZOOM, zoomBy } from './block-geometry';

interface Pan {
  readonly client: Point;
  readonly scroll: Point;
}

/**
 * How the editor's canvas is looked at: its zoom, the size of the scrolling area that shows it,
 * and dragging the empty canvas around like a sheet of paper. Made in an injection context.
 */
export class CanvasView {
  /** Screen pixels per drawing unit. */
  readonly zoom = signal<number>(ZOOM.start);
  /** The visible part of the canvas, in screen pixels. */
  readonly viewport = signal({ width: 0, height: 0 });
  /** The visible part of the canvas, in drawing units. */
  readonly view: Signal<{ width: number; height: number }> = computed(() => ({
    width: this.viewport().width / this.zoom(),
    height: this.viewport().height / this.zoom(),
  }));
  readonly percent = computed(() => Math.round((this.zoom() / ZOOM.start) * 100));

  private readonly injector = inject(Injector);
  private pan: Pan | null = null;

  constructor(private readonly area: () => HTMLElement) {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const element = area();
      this.measure(element);
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(() => {
        this.measure(element);
      });
      observer.observe(element);
      destroyRef.onDestroy(() => {
        observer.disconnect();
      });
    });
  }

  /** Zooms in or out by some steps, keeping still the point under the pointer, or the middle. */
  zoomBy(steps: number, client?: Point): void {
    this.zoomTo(zoomBy(this.zoom(), steps), client);
  }

  /** Back to the starting zoom. */
  resetZoom(): void {
    this.zoomTo(ZOOM.start);
  }

  private zoomTo(after: number, client?: Point): void {
    const element = this.area();
    const before = this.zoom();
    if (after === before) {
      return;
    }
    const box = element.getBoundingClientRect();
    const offset =
      client === undefined
        ? { x: element.clientWidth / 2, y: element.clientHeight / 2 }
        : { x: client.x - box.left, y: client.y - box.top };
    const point = {
      x: (element.scrollLeft + offset.x) / before,
      y: (element.scrollTop + offset.y) / before,
    };
    this.zoom.set(after);
    afterNextRender(
      () => {
        element.scrollLeft = point.x * after - offset.x;
        element.scrollTop = point.y * after - offset.y;
      },
      { injector: this.injector },
    );
  }

  /** Ctrl and the wheel, or pinching a touchpad, zoom; the plain wheel scrolls as usual. */
  wheel(event: WheelEvent): void {
    if (!event.ctrlKey && !event.metaKey) {
      return;
    }
    event.preventDefault();
    this.zoomBy(event.deltaY < 0 ? 1 : -1, { x: event.clientX, y: event.clientY });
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

  private measure(element: HTMLElement): void {
    this.viewport.set({ width: element.clientWidth, height: element.clientHeight });
  }
}
