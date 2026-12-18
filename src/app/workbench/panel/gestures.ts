import { deviceDef, type Assembly, type Box, type Point } from '../../../core';

/** Gestures on the panel, and the small sums they need. */

export interface Pan {
  readonly kind: 'pan';
  readonly start: Point;
  readonly view: Box;
  readonly mmPerPx: number;
  readonly moved: boolean;
}

export interface DeviceDrag {
  readonly kind: 'device';
  readonly id: string;
  /** Where the device was grabbed, from its top-left corner, in millimetres. */
  readonly grab: Point;
  readonly start: Point;
  readonly moved: boolean;
}

export type Gesture = Pan | DeviceDrag;

export interface Pinch {
  readonly spread: number;
  readonly view: Box;
  readonly centre: Point;
}

export function clientOf(event: { readonly clientX: number; readonly clientY: number }): Point {
  return { x: event.clientX, y: event.clientY };
}

export function viewCentre(view: Box): Point {
  return { x: view.x + view.width / 2, y: view.y + view.height / 2 };
}

/** The centre of a dragged device, given the pointer and where the device was grabbed. */
export function centreOf(drag: DeviceDrag, pointer: Point, assembly: Assembly): Point {
  const device = assembly.devices.find((candidate) => candidate.id === drag.id);
  const def = device === undefined ? null : deviceDef(device.type);
  const half = { x: (def?.width ?? 0) / 2, y: (def?.height ?? 0) / 2 };
  return { x: pointer.x - drag.grab.x + half.x, y: pointer.y - drag.grab.y + half.y };
}
