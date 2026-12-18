import { CLASS_PANEL, type Box, type Point } from '../../../core';

const MARGIN = 20;

/** The whole plate with a small margin around it. */
export const FULL_VIEW: Box = {
  x: -MARGIN,
  y: -MARGIN,
  width: CLASS_PANEL.width + 2 * MARGIN,
  height: CLASS_PANEL.height + 2 * MARGIN,
};

/** Narrowest view, in millimetres: about four DIN modules across a phone screen. */
export const MIN_VIEW_WIDTH = 80;
export const MAX_VIEW_WIDTH = FULL_VIEW.width * 1.5;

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
