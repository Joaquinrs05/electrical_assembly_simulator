import { computed, signal } from '@angular/core';
import type { Box, PlateLayout, Point } from '../../../core';
import { Fingers, pinched, type Pinch } from './fingers';
import { clientOf, viewCentre, type Pan } from './gestures';
import {
  fullView,
  panned,
  resized,
  screenMatrix,
  startView,
  toPlate,
  wheelSteps,
  zoomed,
  type Size,
} from './view';

const ZOOM_STEP = 1.25;

/**
 * How the plate is looked at: the part of it on screen, which is panned, and zoomed with the
 * wheel, the buttons or two fingers.
 */
export class PlateView {
  private readonly box = signal<Box>({ x: 0, y: 0, width: 1, height: 1 });
  private readonly fingers = new Fingers();
  private pinch: Pinch | null = null;
  /** The size on screen the view was last fitted to, in pixels. */
  private area: Size | null = null;

  /** The part of the plate on screen, in millimetres. */
  readonly current = this.box.asReadonly();
  readonly viewBox = computed(() => {
    const { x, y, width, height } = this.box();
    return [x, y, width, height].map((value) => value.toFixed(1)).join(' ');
  });

  constructor(
    private readonly svg: () => SVGSVGElement,
    plate: { readonly width: number; readonly height: number },
  ) {
    this.showAll(plate);
  }

  get pinching(): boolean {
    return this.pinch !== null;
  }

  /** Looks at the plate for the first time, once its size on screen is known. */
  start(plate: PlateLayout): void {
    const { width, height } = this.svg().getBoundingClientRect();
    if (width > 0 && height > 0) {
      this.area = { width, height };
      this.box.set(startView(plate, this.area));
    }
  }

  /** Keeps the scale and the centre when the area on screen changes size. */
  resize({ width, height }: Size, plate: PlateLayout): void {
    // No size is the panel hidden behind the schematic on a phone.
    if (width <= 0 || height <= 0) {
      return;
    }
    if (this.area === null) {
      this.start(plate);
      return;
    }
    this.box.set(resized(this.box(), this.area, { width, height }));
    this.area = { width, height };
  }

  showAll(plate: { readonly width: number; readonly height: number }): void {
    this.box.set(fullView(plate));
  }

  zoomIn(): void {
    this.zoom(1 / ZOOM_STEP, viewCentre(this.box()));
  }

  zoomOut(): void {
    this.zoom(ZOOM_STEP, viewCentre(this.box()));
  }

  wheel(event: WheelEvent): void {
    const point = this.toPlate(clientOf(event));
    if (point !== null) {
      event.preventDefault();
      this.zoom(ZOOM_STEP ** wheelSteps(event), point);
    }
  }

  /** Moves the plate along with the pointer that pans it. */
  pan(gesture: Pan, client: Point): void {
    const dx = (client.x - gesture.start.x) * gesture.mmPerPx;
    const dy = (client.y - gesture.start.y) * gesture.mmPerPx;
    this.box.set(panned(gesture.view, dx, dy));
  }

  /** A finger goes down on the plate. Returns whether there are more than one now: a pinch. */
  pressFinger(event: PointerEvent): boolean {
    this.fingers.press(event);
    const pair = this.fingers.pair();
    this.pinch =
      pair === null
        ? null
        : {
            pair,
            view: this.box(),
            centre: this.toPlate(pair.middle) ?? viewCentre(this.box()),
            mmPerPx: this.mmPerPx(),
          };
    return this.fingers.count > 1;
  }

  /** Follows a finger. Returns whether it is pinching, so it does nothing else. */
  moveFinger(event: PointerEvent): boolean {
    const pair = this.fingers.move(event) ? this.fingers.pair() : null;
    if (this.pinch !== null && pair !== null) {
      this.box.set(pinched(this.pinch, pair));
    }
    return this.pinching;
  }

  liftFinger(event: PointerEvent): void {
    this.fingers.release(event);
    if (this.fingers.count < 2) {
      this.pinch = null;
    }
  }

  /** Screen point to plate millimetres, or `null` where the browser cannot tell (as in tests). */
  toPlate(client: Point): Point | null {
    return toPlate(this.svg(), client);
  }

  mmPerPx(): number {
    return 1 / (screenMatrix(this.svg())?.a ?? 1);
  }

  private zoom(factor: number, centre: Point): void {
    this.box.set(zoomed(this.box(), factor, centre));
  }
}
