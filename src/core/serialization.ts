import { deviceDef, isDeviceType } from './catalog';
import { parseProgram } from './logo/program-io';
import type { TimerMode } from './electrical';
import { CLASS_PANEL, fittedPanel, type PanelDef } from './geometry';
import {
  WIRE_COLORS,
  fail,
  ok,
  type Assembly,
  type Device,
  type DeviceSettings,
  type DeviceType,
  type Jumper,
  type Mount,
  type PanelExtra,
  type Point,
  type Result,
  type TerminalRef,
  type Wire,
  type WireColor,
} from './types';

/**
 * Version of the saved-assembly format. Changing the format means a new version and a migration.
 * Version 2 added the fixed mains feed (device `feed`) and wires to it. Version 3 added device
 * settings, such as the delay of a timer relay. Version 4 made the on-delay and off-delay timers
 * one multifunction timer with its function in its settings; older timers are read as it.
 * Version 5 made the lower rail and the second duct extras the user fits; an older panel keeps
 * the lower rail if devices are on it. Version 6 added the bends of wires placed by hand; older
 * wires simply have none and run through the ducts.
 * Version 7 added the program of a LOGO to its settings; older panels have no LOGO.
 */
export const ASSEMBLY_FORMAT_VERSION = 7;
const READABLE_VERSIONS: readonly unknown[] = [1, 2, 3, 4, 5, 6, ASSEMBLY_FORMAT_VERSION];
/** The first version that lists the extras fitted on the plate. */
const EXTRAS_LISTED = 5;

/** The timers of version 3, one device per function, and the function each one is. */
const OLD_TIMERS: Readonly<Record<string, TimerMode>> = {
  'timer-on': 'on-delay',
  'timer-off': 'off-delay',
};

const MODES: readonly unknown[] = ['on-delay', 'off-delay'] satisfies TimerMode[];

/** Why a saved assembly could not be read. */
export type ParseError =
  | 'invalid-json'
  | 'invalid-shape'
  | 'unsupported-version'
  | 'unknown-device-type'
  | 'dangling-reference';

type Fields = Readonly<Record<string, unknown>>;

/** The assembly as versioned JSON, for localStorage and for exporting to a file. */
export function serializeAssembly(assembly: Assembly): string {
  const { devices, wires, jumpers, extras } = assembly;
  const fitted = extras === undefined || extras.length === 0 ? {} : { extras };
  return JSON.stringify(
    { version: ASSEMBLY_FORMAT_VERSION, devices, wires, jumpers, ...fitted },
    null,
    2,
  );
}

/** Reads an assembly saved by `serializeAssembly`, checking its shape and every reference in it. */
export function parseAssembly(
  text: string,
  panel: PanelDef = CLASS_PANEL,
): Result<Assembly, ParseError> {
  const root = parseJson(text);
  if (!root.ok) {
    return root;
  }
  if (!isFields(root.value)) {
    return fail('invalid-shape');
  }
  if (!READABLE_VERSIONS.includes(root.value['version'])) {
    return fail('unsupported-version');
  }
  const assembly = readAssembly(root.value, panel);
  return assembly.ok ? checkReferences(assembly.value) : assembly;
}

function parseJson(text: string): Result<unknown, ParseError> {
  try {
    return ok(JSON.parse(text) as unknown);
  } catch {
    return fail('invalid-json');
  }
}

function readAssembly(root: Fields, panel: PanelDef): Result<Assembly, ParseError> {
  const [devices, wires, jumpers] = [root['devices'], root['wires'], root['jumpers']];
  if (!Array.isArray(devices) || !Array.isArray(wires) || !Array.isArray(jumpers)) {
    return fail('invalid-shape');
  }
  const extras = readExtras(root, devices, panel);
  if (extras === null) {
    return fail('invalid-shape');
  }
  const fitted = fittedPanel(extras, panel);
  const readDevices = readAll(devices, (value) => readDevice(value, fitted));
  if (!readDevices.ok) {
    return readDevices;
  }
  const readWires = readAll(wires, (value) => required(readWire(value)));
  if (!readWires.ok) {
    return readWires;
  }
  const readJumpers = readAll(jumpers, (value) => required(readJumper(value)));
  if (!readJumpers.ok) {
    return readJumpers;
  }
  const assembly = {
    devices: readDevices.value,
    wires: readWires.value,
    jumpers: readJumpers.value,
  };
  return ok(extras.length === 0 ? assembly : { ...assembly, extras });
}

/**
 * The extras fitted on the plate. Version 5 lists them; before, every rail and duct was on the
 * plate, and a panel keeps the extra rails that devices are on.
 */
function readExtras(
  root: Fields,
  devices: readonly unknown[],
  panel: PanelDef,
): PanelExtra[] | null {
  const known = [...panel.rails, ...panel.ducts].flatMap((item) =>
    item.extra === undefined ? [] : [item.extra],
  );
  const version = root['version'];
  if (typeof version === 'number' && version >= EXTRAS_LISTED) {
    const listed = root['extras'] ?? [];
    return Array.isArray(listed) && listed.every((extra) => known.includes(extra as PanelExtra))
      ? (listed as PanelExtra[])
      : null;
  }
  const rails = new Set(
    devices.flatMap((value) => {
      const mount = isFields(value) ? value['mount'] : undefined;
      return isFields(mount) && typeof mount['rail'] === 'number' ? [mount['rail']] : [];
    }),
  );
  return panel.rails.flatMap((rail, index) =>
    rail.extra !== undefined && rails.has(index) ? [rail.extra] : [],
  );
}

function readAll<T>(
  values: readonly unknown[],
  read: (value: unknown) => Result<T, ParseError>,
): Result<T[], ParseError> {
  const items: T[] = [];
  for (const value of values) {
    const item = read(value);
    if (!item.ok) {
      return item;
    }
    items.push(item.value);
  }
  return ok(items);
}

function required<T>(value: T | null): Result<T, ParseError> {
  return value === null ? fail('invalid-shape') : ok(value);
}

function readDevice(value: unknown, panel: PanelDef): Result<Device, ParseError> {
  if (!isFields(value)) {
    return fail('invalid-shape');
  }
  const [id, saved, label] = [value['id'], value['type'], value['label']];
  if (typeof id !== 'string' || typeof saved !== 'string' || typeof label !== 'string') {
    return fail('invalid-shape');
  }
  const kind = readKind(saved, value['settings']);
  if (!kind.ok) {
    return kind;
  }
  const { type, settings } = kind.value;
  const mount = readMount(value['mount'], panel);
  if (mount?.kind !== deviceDef(type).mounting.kind) {
    return fail('invalid-shape');
  }
  return ok(
    settings === undefined ? { id, type, label, mount } : { id, type, label, mount, settings },
  );
}

/** A device's type and settings; the timers of version 3 become the timer set to their function. */
function readKind(
  saved: string,
  value: unknown,
): Result<{ type: DeviceType; settings: DeviceSettings | undefined }, ParseError> {
  const oldMode = Object.hasOwn(OLD_TIMERS, saved) ? OLD_TIMERS[saved] : undefined;
  const type = oldMode === undefined ? saved : 'timer';
  if (!isDeviceType(type)) {
    return fail('unknown-device-type');
  }
  const settings = readSettings(value);
  if (settings === null) {
    return fail('invalid-shape');
  }
  return ok({ type, settings: oldMode === undefined ? settings : { ...settings, mode: oldMode } });
}

/**
 * Settings are optional; when present, a delay must be a positive number of seconds, a function
 * one the timer has, and a program a valid LOGO program.
 */
function readSettings(value: unknown): DeviceSettings | undefined | null {
  if (value === undefined) {
    return undefined;
  }
  if (!isFields(value)) {
    return null;
  }
  const { delayS, mode } = value;
  const program = value['program'] === undefined ? undefined : parseProgram(value['program']);
  if (!isDelay(delayS) || !isMode(mode) || program === null) {
    return null;
  }
  return {
    ...(delayS === undefined ? {} : { delayS }),
    ...(mode === undefined ? {} : { mode }),
    ...(program === undefined ? {} : { program }),
  };
}

function isDelay(value: unknown): value is number | undefined {
  return value === undefined || (typeof value === 'number' && Number.isFinite(value) && value > 0);
}

function isMode(value: unknown): value is TimerMode | undefined {
  return value === undefined || MODES.includes(value);
}

function readMount(value: unknown, panel: PanelDef): Mount | null {
  if (!isFields(value) || typeof value['x'] !== 'number') {
    return null;
  }
  const x = value['x'];
  const [kind, rail, y] = [value['kind'], value['rail'], value['y']];
  if (kind === 'rail' && isRailIndex(rail, panel)) {
    return { kind, rail, x };
  }
  if (kind === 'plate' && typeof y === 'number') {
    return { kind, x, y };
  }
  return null;
}

function readWire(value: unknown): Wire | null {
  if (!isFields(value)) {
    return null;
  }
  const [id, color] = [value['id'], value['color']];
  const from = readRef(value['from']);
  const to = readRef(value['to']);
  const route = readRoute(value['route']);
  if (typeof id !== 'string' || !isWireColor(color) || from === null || to === null) {
    return null;
  }
  if (route === null) {
    return null;
  }
  return route === undefined ? { id, from, to, color } : { id, from, to, color, route };
}

/** The bends of a wire placed by hand: absent, or a list of points. */
function readRoute(value: unknown): Point[] | undefined | null {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    return null;
  }
  const points = value.map((point) =>
    isFields(point) && isNumber(point['x']) && isNumber(point['y'])
      ? { x: point['x'], y: point['y'] }
      : null,
  );
  return points.every((point) => point !== null) ? points : null;
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function readRef(value: unknown): TerminalRef | null {
  if (!isFields(value)) {
    return null;
  }
  const [device, terminal] = [value['device'], value['terminal']];
  return typeof device === 'string' && typeof terminal === 'string' ? { device, terminal } : null;
}

function readJumper(value: unknown): Jumper | null {
  if (!isFields(value)) {
    return null;
  }
  const [id, from, to] = [value['id'], value['from'], value['to']];
  if (typeof id !== 'string' || typeof from !== 'string' || typeof to !== 'string') {
    return null;
  }
  return { id, from, to };
}

function checkReferences(assembly: Assembly): Result<Assembly, ParseError> {
  const ids = [assembly.devices, assembly.wires, assembly.jumpers].map((items) =>
    items.map((item) => item.id),
  );
  if (ids.some((list) => new Set(list).size !== list.length)) {
    return fail('invalid-shape');
  }
  const devices = new Map(assembly.devices.map((device) => [device.id, device]));
  const terminalExists = (ref: TerminalRef): boolean => {
    const device = devices.get(ref.device);
    return (
      device !== undefined &&
      deviceDef(device.type).terminals.some((terminal) => terminal.id === ref.terminal)
    );
  };
  const wiresOk = assembly.wires.every(
    (wire) => terminalExists(wire.from) && terminalExists(wire.to),
  );
  const jumpersOk = assembly.jumpers.every(
    (jumper) => devices.has(jumper.from) && devices.has(jumper.to),
  );
  return wiresOk && jumpersOk ? ok(assembly) : fail('dangling-reference');
}

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRailIndex(value: unknown, panel: PanelDef): value is number {
  return (
    typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < panel.rails.length
  );
}

function isWireColor(value: unknown): value is WireColor {
  return typeof value === 'string' && (WIRE_COLORS as readonly string[]).includes(value);
}
