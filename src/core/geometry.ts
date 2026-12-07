import { deviceDef } from './catalog';
import type { Box, Device, DeviceType, Mount, PanelExtra, Point } from './types';

/** Width of one DIN module. All lengths are in millimetres. */
export const DIN_MODULE = 18;

/** Height of a TS35 DIN rail. */
export const RAIL_WIDTH = 35;

/** How far from a rail's centre line a rail device can be dropped and still clip onto it. */
export const RAIL_CAPTURE = 60;

/** A DIN rail that starts at `x` and whose centre line runs at height `y`. */
export interface Rail {
  readonly x: number;
  readonly y: number;
  readonly length: number;
  /** On the plate only when the assembly has fitted this extra. */
  readonly extra?: PanelExtra;
}

/** A cable duct; on the plate only when its extra is fitted, if it has one. */
export interface Duct extends Box {
  readonly extra?: PanelExtra;
}

/** A mounting plate with its rails and cable ducts. Extra rails come after the fixed ones. */
export interface PanelDef {
  readonly width: number;
  readonly height: number;
  readonly rails: readonly Rail[];
  readonly ducts: readonly Duct[];
  /** Whether the measurements were checked on the real panel. */
  readonly verified: boolean;
}

/**
 * The class panel: a duct along the top, the upper rail and a duct under it, low enough to leave
 * room for sensors under the rail's devices. A lower rail, shorter to leave room for the
 * push-button station, and a second duct under the first can be fitted.
 * Estimated from photos, taking the 36 mm breaker as the scale.
 */
export const CLASS_PANEL: PanelDef = {
  width: 800,
  height: 600,
  rails: [
    { x: 40, y: 140, length: 720 },
    { x: 40, y: 400, length: 520, extra: 'lower-rail' },
  ],
  ducts: [
    { x: 20, y: 20, width: 760, height: 40 },
    { x: 20, y: 290, width: 760, height: 40 },
    { x: 20, y: 335, width: 760, height: 40, extra: 'second-duct' },
  ],
  verified: false,
};

/** The panel with only the rails and ducts that are on the plate, given the extras fitted. */
export function fittedPanel(
  extras: readonly PanelExtra[] | undefined,
  panel: PanelDef = CLASS_PANEL,
): PanelDef {
  const fitted = (item: { readonly extra?: PanelExtra }): boolean =>
    item.extra === undefined || (extras ?? []).includes(item.extra);
  return { ...panel, rails: panel.rails.filter(fitted), ducts: panel.ducts.filter(fitted) };
}

/** The rail at `index`, or a `RangeError` if the panel has no such rail. */
export function railAt(panel: PanelDef, index: number): Rail {
  const rail = panel.rails[index];
  if (rail === undefined) {
    throw new RangeError(`The panel has no rail ${String(index)}.`);
  }
  return rail;
}

/** The area a rail takes on the plate. */
export function railBox(rail: Rail): Box {
  return { x: rail.x, y: rail.y - RAIL_WIDTH / 2, width: rail.length, height: RAIL_WIDTH };
}

/** The area a placed device takes on the plate. */
export function deviceBox(device: Device, panel: PanelDef = CLASS_PANEL): Box {
  const def = deviceDef(device.type);
  const size = { width: def.width, height: def.height };
  if (device.mount.kind === 'plate') {
    return { x: device.mount.x, y: device.mount.y, ...size };
  }
  const rail = railAt(panel, device.mount.rail);
  const railOffset = def.mounting.kind === 'rail' ? def.mounting.railOffset : def.height / 2;
  return { x: rail.x + device.mount.x, y: rail.y - railOffset, ...size };
}

/** Where a terminal of a placed device is on the plate, or `undefined` if the device has no such terminal. */
export function terminalPoint(
  device: Device,
  terminalId: string,
  panel: PanelDef = CLASS_PANEL,
): Point | undefined {
  const terminal = deviceDef(device.type).terminals.find(
    (candidate) => candidate.id === terminalId,
  );
  if (terminal === undefined) {
    return undefined;
  }
  const box = deviceBox(device, panel);
  return { x: box.x + terminal.x, y: box.y + terminal.y };
}

/**
 * The mount for a device dropped with its centre at `centre`: the nearest rail for rail devices
 * (or `null` if no rail is close enough), or the plate for plate devices.
 */
export function mountForDrop(
  type: DeviceType,
  centre: Point,
  panel: PanelDef = CLASS_PANEL,
): Mount | null {
  const def = deviceDef(type);
  if (def.mounting.kind === 'plate') {
    return { kind: 'plate', x: centre.x - def.width / 2, y: centre.y - def.height / 2 };
  }
  const nearest = nearestRail(panel, centre.y);
  if (nearest === null) {
    return null;
  }
  const rail = railAt(panel, nearest);
  return { kind: 'rail', rail: nearest, x: centre.x - rail.x - def.width / 2 };
}

function nearestRail(panel: PanelDef, y: number): number | null {
  let best: number | null = null;
  let bestDistance = RAIL_CAPTURE;
  panel.rails.forEach((rail, index) => {
    const distance = Math.abs(rail.y - y);
    if (distance <= bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}
