import { PLATE_LIMITS, type Box, type PlateLayout, type Point } from '../../../core';

const MARGIN = 20;
/** Under the plate, room for the zoom buttons, so they do not cover the plate's corner. */
const FOOT = 60;

/** The whole plate with a small margin around it. */
export function fullView(plate: { readonly width: number; readonly height: number }): Box {
  return {
    x: -MARGIN,
    y: -MARGIN,
    width: plate.width + 2 * MARGIN,
    height: plate.height + MARGIN + FOOT,
  };
}

/** Scales in pixels per millimetre: the whole plate is a good start from the first one up. */
const READABLE_SCALE = 0.6;
/** On a smaller screen the start is at least this close, so a terminal can be touched. */
const WORKING_SCALE = 1.4;
/** What is worth seeing at once on a small screen, in millimetres: the first rail and its ducts. */
const WORKING_AREA = { width: 230, height: 350 };

/** Where the plate is first seen from: all of it, or on a phone its first rail up close. */
export function startView(
  plate: PlateLayout,
  screen: { readonly width: number; readonly height: number },
): Box {
  const full = fullView(plate);
  if (Math.min(screen.width / full.width, screen.height / full.height) >= READABLE_SCALE) {
    return full;
  }
  const scale = Math.max(
    WORKING_SCALE,
    Math.min(screen.width / WORKING_AREA.width, screen.height / WORKING_AREA.height),
  );
  const height = screen.height / scale;
  const railY = plate.rails[0]?.y ?? 0;
  return {
    x: -MARGIN,
    y: Math.max(-MARGIN, railY - height / 2),
    width: screen.width / scale,
    height,
  };
}

/** Narrowest view, in millimetres: about four DIN modules across a phone screen. */
export const MIN_VIEW_WIDTH = 80;
/** Widest view, in millimetres: the largest plate with room around it. */
export const MAX_VIEW_WIDTH = (PLATE_LIMITS.max.width + 2 * MARGIN) * 1.5;

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** The view after its area on screen changes size: the same scale and the same centre. */
export function resized(box: Box, from: Size, to: Size): Box {
  const mmPerPx = Math.max(box.width / from.width, box.height / from.height);
  const [width, height] = [to.width * mmPerPx, to.height * mmPerPx];
  return {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height,
  };
}

/** What a notch of a mouse wheel moves, in pixels, and how many pixels a line is. */
const NOTCH_PX = 100;
const LINE_PX = 33;
/** Pinching a touchpad comes as a wheel with Ctrl and very small moves. */
const PINCH_GAIN = 4;

/** How many zoom steps out a wheel event asks for: 1 for a notch of a mouse, a fraction for a touchpad. */
export function wheelSteps(event: Pick<WheelEvent, 'deltaY' | 'deltaMode' | 'ctrlKey'>): number {
  const pixels = event.deltaMode === 1 ? event.deltaY * LINE_PX : event.deltaY;
  const gain = event.ctrlKey ? PINCH_GAIN : 1;
  return Math.max(-1, Math.min(1, (pixels * gain) / NOTCH_PX));
}

/** The view scaled by `factor` (above 1 zooms out) around `centre`, which stays where it is on screen. */
export function zoomed(view: Box, factor: number, centre: Point): Box {
  const width = Math.min(Math.max(view.width * factor, MIN_VIEW_WIDTH), MAX_VIEW_WIDTH);
  const scale = width / view.width;
  return {
    x: centre.x - (centre.x - view.x) * scale,
    y: centre.y - (centre.y - view.y) * scale,
    width,
    height: view.height * scale,
  };
}

/** The view moved so that the plate follows the pointer by (`dx`, `dy`) millimetres. */
export function panned(view: Box, dx: number, dy: number): Box {
  return { ...view, x: view.x - dx, y: view.y - dy };
}

/** Distance between two screen points, in pixels. */
export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** The SVG's screen matrix, or `null` where the browser cannot tell (as in tests). */
export function screenMatrix(svg: SVGGraphicsElement): DOMMatrix | null {
  return typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null;
}

/** A screen point in the SVG's user units, the plate's millimetres, or `null` if unknown. */
export function toPlate(svg: SVGGraphicsElement, client: Point): Point | null {
  const matrix = screenMatrix(svg)?.inverse();
  if (matrix === undefined) {
    return null;
  }
  return {
    x: matrix.a * client.x + matrix.c * client.y + matrix.e,
    y: matrix.b * client.x + matrix.d * client.y + matrix.f,
  };
}
