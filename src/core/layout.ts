import type { Added } from './assembly';
import { PARTS_BIN, deviceDef } from './catalog';
import { DIN_MODULE, deviceBox, panelOf, railBox, type PanelDef } from './geometry';
import { boxesOverlap } from './placement';
import { keepOnPlate } from './routing';
import {
  fail,
  ok,
  type Assembly,
  type Box,
  type PlateLayout,
  type Rail,
  type Result,
} from './types';

/** Why the plate, a rail or a duct cannot be changed as asked. */
export type LayoutError =
  | 'out-of-bounds'
  | 'overlap'
  | 'rail-in-use'
  | 'too-short'
  | 'unknown-rail'
  | 'unknown-duct'
  | 'plate-full'
  | 'duct-size'
  | 'plate-too-small'
  | 'plate-size';

/** The widths of the cable ducts sold, which are their height on the plate. */
export const DUCT_SIZES: readonly number[] = [25, 40, 60];

/** The smallest and largest plate the user can make. */
export const PLATE_LIMITS = {
  min: { width: 300, height: 200 },
  max: { width: 2000, height: 1500 },
} as const;

/** The shortest rail: two DIN modules. */
export const MIN_RAIL_LENGTH = 2 * DIN_MODULE;
export const MIN_DUCT_LENGTH = 40;

/** How far from the plate's edges new rails and ducts start and end. */
const MARGIN = 20;
/** The free gap kept around a new duct. */
const GAP = 5;
const SEARCH_STEP = 5;

/**
 * How far from a rail's centre line the devices that clip onto it reach, above and below: the
 * tallest of them, the power supply. Nothing else may be put within it.
 */
export const RAIL_REACH = Math.max(
  ...PARTS_BIN.map((type) => {
    const def = deviceDef(type);
    return def.mounting.kind === 'rail'
      ? Math.max(def.mounting.railOffset, def.height - def.mounting.railOffset)
      : 0;
  }),
);

/** The band a rail keeps for its devices, along its whole length. */
export function railZone(rail: Rail): Box {
  return { x: rail.x, y: rail.y - RAIL_REACH, width: rail.length, height: 2 * RAIL_REACH };
}

interface Part {
  /** `rail:N`, `duct:N` or `device:ID`. */
  readonly owner: string;
  readonly box: Box;
}

/** Everything on the plate that takes room, each piece with what it belongs to. */
function partsOf(assembly: Assembly, panel: PanelDef): Part[] {
  const rails = panel.rails.flatMap((rail, index) => [
    { owner: `rail:${String(index)}`, box: railZone(rail) },
    { owner: `rail:${String(index)}`, box: railBox(rail) },
  ]);
  const ducts = panel.ducts.map((box, index) => ({ owner: `duct:${String(index)}`, box }));
  const devices = assembly.devices.map((device) => ({
    owner:
      device.mount.kind === 'rail' ? `rail:${String(device.mount.rail)}` : `device:${device.id}`,
    box: deviceBox(device, panel),
  }));
  return [...rails, ...ducts, ...devices];
}

function onPlate(box: Box, panel: { readonly width: number; readonly height: number }): boolean {
  const inside = (start: number, size: number, limit: number): boolean =>
    start >= 0 && start + size <= limit;
  return inside(box.x, box.width, panel.width) && inside(box.y, box.height, panel.height);
}

function clashes(boxes: readonly Box[], parts: readonly Part[], owner: string): boolean {
  return parts.some(
    (part) => part.owner !== owner && boxes.some((box) => boxesOverlap(box, part.box)),
  );
}

/** The assembly with a new layout, if the rail or duct it changed fits where it is. */
function checked(
  assembly: Assembly,
  layout: PlateLayout,
  owner: string,
): Result<Assembly, LayoutError> {
  const next = { ...assembly, layout };
  const panel = panelOf(next);
  const parts = partsOf(next, panel);
  const mine = parts.filter((part) => part.owner === owner).map((part) => part.box);
  if (!mine.every((box) => onPlate(box, panel))) {
    return fail('out-of-bounds');
  }
  return clashes(mine, parts, owner) ? fail('overlap') : ok(next);
}

function layoutOf(assembly: Assembly): PlateLayout {
  const { width, height, rails, ducts } = panelOf(assembly);
  return { width, height, rails, ducts };
}

const replaced = <T>(items: readonly T[], index: number, item: T): T[] =>
  items.map((other, at) => (at === index ? item : other));

/** The first band of the plate, from the top, where a box of this height has nothing in it. */
function freeBand(assembly: Assembly, height: number): number | null {
  const panel = panelOf(assembly);
  const parts = partsOf(assembly, panel);
  const width = panel.width - 2 * MARGIN;
  for (let y = 0; y + height <= panel.height; y += SEARCH_STEP) {
    if (!clashes([{ x: MARGIN, y, width, height }], parts, '')) {
      return y;
    }
  }
  return null;
}

/** Adds a rail across the plate in the first band with room for it and its devices. */
export function addRail(assembly: Assembly): Result<Added<number>, LayoutError> {
  const layout = layoutOf(assembly);
  const top = freeBand(assembly, 2 * RAIL_REACH);
  if (top === null) {
    return fail('plate-full');
  }
  const rail = { x: MARGIN, y: top + RAIL_REACH, length: layout.width - 2 * MARGIN };
  const next = { ...assembly, layout: { ...layout, rails: [...layout.rails, rail] } };
  return ok({ assembly: next, added: layout.rails.length });
}

/** Adds a duct of a size sold across the plate, in the first free band. */
export function addDuct(assembly: Assembly, size: number): Result<Added<number>, LayoutError> {
  if (!DUCT_SIZES.includes(size)) {
    return fail('duct-size');
  }
  const layout = layoutOf(assembly);
  const top = freeBand(assembly, size + 2 * GAP);
  if (top === null) {
    return fail('plate-full');
  }
  const duct = { x: MARGIN, y: top + GAP, width: layout.width - 2 * MARGIN, height: size };
  const next = { ...assembly, layout: { ...layout, ducts: [...layout.ducts, duct] } };
  return ok({ assembly: next, added: layout.ducts.length });
}

/** Moves a rail, with its devices, so that it starts at `at.x` with its centre line at `at.y`. */
export function moveRail(
  assembly: Assembly,
  index: number,
  at: { readonly x: number; readonly y: number },
): Result<Assembly, LayoutError> {
  const layout = layoutOf(assembly);
  const rail = layout.rails[index];
  if (rail === undefined) {
    return fail('unknown-rail');
  }
  const moved = { ...rail, x: Math.round(at.x), y: Math.round(at.y) };
  return checked(
    assembly,
    { ...layout, rails: replaced(layout.rails, index, moved) },
    owner('rail', index),
  );
}

/**
 * Makes a rail start at `span.x` and be `span.length` long, as when it is pulled from either end.
 * Its devices stay where they are on the plate, so they must still be on it.
 */
export function resizeRail(
  assembly: Assembly,
  index: number,
  span: { readonly x: number; readonly length: number },
): Result<Assembly, LayoutError> {
  const layout = layoutOf(assembly);
  const rail = layout.rails[index];
  if (rail === undefined) {
    return fail('unknown-rail');
  }
  const [x, length] = [Math.round(span.x), Math.round(span.length)];
  if (length < MIN_RAIL_LENGTH) {
    return fail('too-short');
  }
  const shift = rail.x - x;
  const devices = assembly.devices.map((device) =>
    device.mount.kind === 'rail' && device.mount.rail === index
      ? { ...device, mount: { ...device.mount, x: device.mount.x + shift } }
      : device,
  );
  const off = devices.some(
    (device) =>
      device.mount.kind === 'rail' &&
      device.mount.rail === index &&
      (device.mount.x < 0 || device.mount.x + deviceDef(device.type).width > length),
  );
  if (off) {
    return fail('rail-in-use');
  }
  const rails = replaced(layout.rails, index, { ...rail, x, length });
  return checked({ ...assembly, devices }, { ...layout, rails }, owner('rail', index));
}

/** Moves a duct, changes its length or puts in one of another size. */
export function reshapeDuct(
  assembly: Assembly,
  index: number,
  box: Box,
): Result<Assembly, LayoutError> {
  const layout = layoutOf(assembly);
  if (layout.ducts[index] === undefined) {
    return fail('unknown-duct');
  }
  if (!DUCT_SIZES.includes(box.height)) {
    return fail('duct-size');
  }
  const duct = {
    x: Math.round(box.x),
    y: Math.round(box.y),
    width: Math.round(box.width),
    height: box.height,
  };
  if (duct.width < MIN_DUCT_LENGTH) {
    return fail('too-short');
  }
  return checked(
    assembly,
    { ...layout, ducts: replaced(layout.ducts, index, duct) },
    owner('duct', index),
  );
}

/** Takes an empty rail off the plate; the devices on the rails after it keep their place. */
export function removeRail(assembly: Assembly, index: number): Result<Assembly, LayoutError> {
  const layout = layoutOf(assembly);
  if (layout.rails[index] === undefined) {
    return fail('unknown-rail');
  }
  const onRail = (rail: number) => (device: Assembly['devices'][number]) =>
    device.mount.kind === 'rail' && device.mount.rail === rail;
  if (assembly.devices.some(onRail(index))) {
    return fail('rail-in-use');
  }
  const devices = assembly.devices.map((device) =>
    device.mount.kind === 'rail' && device.mount.rail > index
      ? { ...device, mount: { ...device.mount, rail: device.mount.rail - 1 } }
      : device,
  );
  const rails = layout.rails.filter((_, at) => at !== index);
  return ok({ ...assembly, devices, layout: { ...layout, rails } });
}

/** Takes a duct off the plate. */
export function removeDuct(assembly: Assembly, index: number): Result<Assembly, LayoutError> {
  const layout = layoutOf(assembly);
  if (layout.ducts[index] === undefined) {
    return fail('unknown-duct');
  }
  return ok({
    ...assembly,
    layout: { ...layout, ducts: layout.ducts.filter((_, at) => at !== index) },
  });
}

/**
 * Makes the plate another size, within the limits and no smaller than what is on it. The bends
 * of wires placed by hand are pulled back onto it.
 */
export function resizePlate(
  assembly: Assembly,
  size: { readonly width: number; readonly height: number },
): Result<Assembly, LayoutError> {
  const [width, height] = [Math.round(size.width), Math.round(size.height)];
  const { min, max } = PLATE_LIMITS;
  if (width < min.width || height < min.height || width > max.width || height > max.height) {
    return fail('plate-size');
  }
  const layout = { ...layoutOf(assembly), width, height };
  const next = { ...assembly, layout };
  if (!partsOf(next, panelOf(next)).every((part) => onPlate(part.box, layout))) {
    return fail('plate-too-small');
  }
  const wires = next.wires.map((wire) =>
    wire.route === undefined ? wire : { ...wire, route: keepOnPlate(wire.route, panelOf(next)) },
  );
  return ok({ ...next, wires });
}

function owner(kind: 'rail' | 'duct', index: number): string {
  return `${kind}:${String(index)}`;
}
