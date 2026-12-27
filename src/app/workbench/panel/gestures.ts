import { deviceDef, type Assembly, type Box, type Point } from '../../../core';

/** Gestures on the panel, and the small sums they need. */

/**
 * What a press that pans the view landed on. If it ends as a tap, it drops the selection on the
 * bare plate and selects a device; a control answers to its own click.
 */
export type PanOver = 'plate' | 'control' | { readonly device: string };

export interface Pan {
  readonly kind: 'pan';
  readonly over: PanOver;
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

/** A press that moves less than this, in pixels, is a tap, not a drag. */
const MOUSE_TOLERANCE_PX = 5;
/** The same for a finger, which is less steady. */
export const FINGER_TOLERANCE_PX = 10;

export function tapTolerance(event: Pick<PointerEvent, 'pointerType'>): number {
  return event.pointerType === 'touch' ? FINGER_TOLERANCE_PX : MOUSE_TOLERANCE_PX;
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
