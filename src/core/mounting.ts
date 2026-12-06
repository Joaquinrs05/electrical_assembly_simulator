import { deviceDef } from './catalog';
import { deviceBox, railBox, type PanelDef } from './geometry';
import { boxesOverlap, fitOnRail, roundMm, type Span } from './placement';
import {
  fail,
  ok,
  type Assembly,
  type Box,
  type Device,
  type DeviceType,
  type Mount,
  type PlateMount,
  type RailMount,
  type Result,
} from './types';

/** Why a device cannot go where it was dropped. */
export type MountError = 'wrong-mount' | 'out-of-bounds' | 'no-room' | 'overlap';

/** A device to place: its type and where it was dropped. */
export interface PlaceRequest {
  readonly type: DeviceType;
  readonly at: Mount;
}

/** The panel to place on, and the device being moved, which is no obstacle to itself. */
export interface MountContext {
  readonly panel: PanelDef;
  readonly ignore?: string;
}

/**
 * Where a dropped device really goes. A rail device clips into the nearest gap of its rail that is
 * wide enough, and must not cover a plate device. A plate device stays inside the plate and off the
 * rails, the ducts and other devices.
 */
export function resolveMount(
  assembly: Assembly,
  request: PlaceRequest,
  context: MountContext,
): Result<Mount, MountError> {
  const { at } = request;
  if (deviceDef(request.type).mounting.kind !== at.kind) {
    return fail('wrong-mount');
  }
  return at.kind === 'rail'
    ? fitRail(assembly, { type: request.type, at }, context)
    : fitPlate(assembly, { type: request.type, at }, context);
}

function fitRail(
  assembly: Assembly,
  request: { readonly type: DeviceType; readonly at: RailMount },
  context: MountContext,
): Result<Mount, MountError> {
  const rail = context.panel.rails[request.at.rail];
  if (rail === undefined) {
    return fail('out-of-bounds');
  }
  const x = fitOnRail({
    length: rail.length,
    width: deviceDef(request.type).width,
    desiredX: request.at.x,
    occupied: railSpans(assembly, request.at.rail, context.ignore),
  });
  if (x === null) {
    return fail('no-room');
  }
  const mount: RailMount = { kind: 'rail', rail: request.at.rail, x };
  const box = deviceBox({ id: '', type: request.type, label: '', mount }, context.panel);
  const plateDevices = others(assembly, context.ignore).filter(
    (device) => device.mount.kind === 'plate',
  );
  return coversAny(
    box,
    plateDevices.map((device) => deviceBox(device, context.panel)),
  )
    ? fail('overlap')
    : ok(mount);
}

function fitPlate(
  assembly: Assembly,
  request: { readonly type: DeviceType; readonly at: PlateMount },
  context: MountContext,
): Result<Mount, MountError> {
  const { panel } = context;
  const def = deviceDef(request.type);
  const x = roundMm(clamp(request.at.x, 0, panel.width - def.width));
  const y = roundMm(clamp(request.at.y, 0, panel.height - def.height));
  const box: Box = { x, y, width: def.width, height: def.height };
  const obstacles = [
    ...panel.rails.map(railBox),
    ...panel.ducts,
    ...others(assembly, context.ignore).map((device) => deviceBox(device, panel)),
  ];
  return coversAny(box, obstacles) ? fail('overlap') : ok({ kind: 'plate', x, y });
}

function railSpans(assembly: Assembly, rail: number, ignore: string | undefined): Span[] {
  const spans: Span[] = [];
  for (const device of others(assembly, ignore)) {
    if (device.mount.kind === 'rail' && device.mount.rail === rail) {
      spans.push({ start: device.mount.x, end: device.mount.x + deviceDef(device.type).width });
    }
  }
  return spans;
}

function others(assembly: Assembly, ignore: string | undefined): readonly Device[] {
  return assembly.devices.filter((device) => device.id !== ignore);
}

function coversAny(box: Box, obstacles: readonly Box[]): boolean {
  return obstacles.some((obstacle) => boxesOverlap(box, obstacle));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
