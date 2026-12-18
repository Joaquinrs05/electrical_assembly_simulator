import { deviceDef } from './catalog';
import type { TimerMode } from './electrical';
import { fittedPanel, type PanelDef } from './geometry';
import { isValidLabel, labelNames } from './labels';
import { resolveMount, type MountError, type PlaceRequest } from './mounting';
import {
  fail,
  ok,
  type Assembly,
  type Device,
  type DeviceSettings,
  type Jumper,
  type Mount,
  type Result,
  type TerminalRef,
  type Wire,
  type WireColor,
} from './types';

/** More wires than this on one terminal is bad practice, and the review flags it. */
export const MAX_WIRES_PER_TERMINAL = 2;

/** An empty panel. */
export const EMPTY_ASSEMBLY: Assembly = { devices: [], wires: [], jumpers: [] };

/** The supply cable of the class panel, on the plate to the left of the upper rail. */
export const MAINS_FEED_DEVICE: Device = {
  id: 'feed',
  type: 'mains-feed',
  label: 'Red',
  mount: { kind: 'plate', x: 4, y: 72 },
};

/** The assembly with the mains feed, adding it if it is not there yet. */
export function withFeed(assembly: Assembly): Assembly {
  if (assembly.devices.some((device) => device.type === 'mains-feed')) {
    return assembly;
  }
  return { ...assembly, devices: [MAINS_FEED_DEVICE, ...assembly.devices] };
}

/** Why an operation on the assembly was refused. */
export type AssemblyError =
  | MountError
  | 'fixed-device'
  | 'unknown-device'
  | 'unknown-terminal'
  | 'same-terminal'
  | 'duplicate-wire'
  | 'unknown-wire'
  | 'not-terminal-blocks'
  | 'not-adjacent'
  | 'duplicate-jumper'
  | 'unknown-jumper'
  | 'not-a-timer'
  | 'not-a-logo'
  | 'delay-out-of-range'
  | 'invalid-label'
  | 'duplicate-label'
  | 'already-fitted'
  | 'not-fitted'
  | 'rail-in-use';

/** The assembly after adding something, and what was added. */
export interface Added<T> {
  readonly assembly: Assembly;
  readonly added: T;
}

/** A terminal that carries more wires than it should. */
export interface OverloadedTerminal {
  readonly ref: TerminalRef;
  readonly wires: number;
}

const ADJACENT_TOLERANCE = 0.05;

/** Shortest and longest delay a timer relay can be set to, in seconds. */
export const MIN_DELAY_S = 0.1;
export const MAX_DELAY_S = 600;

/** Adds a device where it was dropped: clipped into the nearest gap of a rail, or onto the plate. */
export function addDevice(
  assembly: Assembly,
  request: PlaceRequest,
  panel: PanelDef = fittedPanel(assembly.extras),
): Result<Added<Device>, AssemblyError> {
  if (deviceDef(request.type).fixed === true) {
    return fail('fixed-device');
  }
  const mount = resolveMount(assembly, request, { panel });
  if (!mount.ok) {
    return mount;
  }
  const labels = assembly.devices.flatMap((other) => labelNames(other.label));
  const device: Device = {
    id: firstFree(
      'd',
      assembly.devices.map((other) => other.id),
    ),
    type: request.type,
    label: firstFree(deviceDef(request.type).labelPrefix, labels),
    mount: mount.value,
  };
  return ok({ assembly: { ...assembly, devices: [...assembly.devices, device] }, added: device });
}

/** Moves a device; it keeps its wires, but jumpers to blocks that are no longer its neighbours come off. */
export function moveDevice(
  assembly: Assembly,
  id: string,
  at: Mount,
  panel: PanelDef = fittedPanel(assembly.extras),
): Result<Assembly, AssemblyError> {
  const device = assembly.devices.find((candidate) => candidate.id === id);
  if (device === undefined) {
    return fail('unknown-device');
  }
  if (deviceDef(device.type).fixed === true) {
    return fail('fixed-device');
  }
  const mount = resolveMount(assembly, { type: device.type, at }, { panel, ignore: id });
  if (!mount.ok) {
    return mount;
  }
  const devices = assembly.devices.map((other) =>
    other.id === id ? { ...other, mount: mount.value } : other,
  );
  const jumpers = assembly.jumpers.filter((jumper) => jumperFits(devices, jumper));
  return ok({ ...assembly, devices, jumpers });
}

/** Takes a device off the panel, together with its wires and jumpers. */
export function removeDevice(assembly: Assembly, id: string): Result<Assembly, AssemblyError> {
  const device = assembly.devices.find((candidate) => candidate.id === id);
  if (device === undefined) {
    return fail('unknown-device');
  }
  if (deviceDef(device.type).fixed === true) {
    return fail('fixed-device');
  }
  return ok({
    devices: assembly.devices.filter((device) => device.id !== id),
    wires: assembly.wires.filter((wire) => wire.from.device !== id && wire.to.device !== id),
    jumpers: assembly.jumpers.filter((jumper) => jumper.from !== id && jumper.to !== id),
  });
}

/** Runs a wire between two terminals. */
export function addWire(
  assembly: Assembly,
  from: TerminalRef,
  to: TerminalRef,
  color: WireColor,
): Result<Added<Wire>, AssemblyError> {
  if (!hasTerminal(assembly, from) || !hasTerminal(assembly, to)) {
    return fail('unknown-terminal');
  }
  if (sameTerminal(from, to)) {
    return fail('same-terminal');
  }
  if (assembly.wires.some((wire) => joins(wire, from, to))) {
    return fail('duplicate-wire');
  }
  const id = firstFree(
    'w',
    assembly.wires.map((other) => other.id),
  );
  const wire: Wire = { id, from, to, color };
  return ok({ assembly: { ...assembly, wires: [...assembly.wires, wire] }, added: wire });
}

/** Takes a wire away. */
export function removeWire(assembly: Assembly, id: string): Result<Assembly, AssemblyError> {
  if (!assembly.wires.some((wire) => wire.id === id)) {
    return fail('unknown-wire');
  }
  return ok({ ...assembly, wires: assembly.wires.filter((wire) => wire.id !== id) });
}

/** Plugs a jumper between two feed-through terminal blocks that sit side by side. */
export function addJumper(
  assembly: Assembly,
  from: string,
  to: string,
): Result<Added<Jumper>, AssemblyError> {
  const a = assembly.devices.find((device) => device.id === from);
  const b = assembly.devices.find((device) => device.id === to);
  if (a === undefined || b === undefined) {
    return fail('unknown-device');
  }
  if (a.type !== 'terminal-block' || b.type !== 'terminal-block') {
    return fail('not-terminal-blocks');
  }
  if (!areNeighbours(a, b)) {
    return fail('not-adjacent');
  }
  if (assembly.jumpers.some((jumper) => sameJumper(jumper, from, to))) {
    return fail('duplicate-jumper');
  }
  const id = firstFree(
    'j',
    assembly.jumpers.map((other) => other.id),
  );
  const jumper: Jumper = { id, from, to };
  return ok({ assembly: { ...assembly, jumpers: [...assembly.jumpers, jumper] }, added: jumper });
}

/** Takes a jumper away. */
export function removeJumper(assembly: Assembly, id: string): Result<Assembly, AssemblyError> {
  if (!assembly.jumpers.some((jumper) => jumper.id === id)) {
    return fail('unknown-jumper');
  }
  return ok({ ...assembly, jumpers: assembly.jumpers.filter((jumper) => jumper.id !== id) });
}

/** Sets the delay of a timer relay, to a tenth of a second. */
export function setDelay(
  assembly: Assembly,
  id: string,
  delayS: number,
): Result<Assembly, AssemblyError> {
  const rounded = Math.round(delayS * 10) / 10;
  if (!(rounded >= MIN_DELAY_S && rounded <= MAX_DELAY_S)) {
    return fail('delay-out-of-range');
  }
  return changeTimer(assembly, id, { delayS: rounded });
}

/** Turns the function dial of a timer relay: on-delay or off-delay. */
export function setTimerMode(
  assembly: Assembly,
  id: string,
  mode: TimerMode,
): Result<Assembly, AssemblyError> {
  return changeTimer(assembly, id, { mode });
}

function changeTimer(
  assembly: Assembly,
  id: string,
  change: DeviceSettings,
): Result<Assembly, AssemblyError> {
  const device = assembly.devices.find((candidate) => candidate.id === id);
  if (device === undefined) {
    return fail('unknown-device');
  }
  if (deviceDef(device.type).timer === undefined) {
    return fail('not-a-timer');
  }
  const devices = assembly.devices.map((other) =>
    other.id === id ? { ...other, settings: { ...other.settings, ...change } } : other,
  );
  return ok({ ...assembly, devices });
}

/**
 * Gives a device a new label, such as the one it has in the schematic. A label can hold several
 * names separated by «/»; none of them may be in use by another device.
 */
export function renameDevice(
  assembly: Assembly,
  id: string,
  label: string,
): Result<Assembly, AssemblyError> {
  const device = assembly.devices.find((candidate) => candidate.id === id);
  if (device === undefined) {
    return fail('unknown-device');
  }
  if (deviceDef(device.type).fixed === true) {
    return fail('fixed-device');
  }
  const trimmed = label.trim();
  if (!isValidLabel(trimmed)) {
    return fail('invalid-label');
  }
  const taken = new Set(
    assembly.devices.filter((other) => other.id !== id).flatMap((other) => labelNames(other.label)),
  );
  if (labelNames(trimmed).some((name) => taken.has(name))) {
    return fail('duplicate-label');
  }
  const devices = assembly.devices.map((other) =>
    other.id === id ? { ...other, label: trimmed } : other,
  );
  return ok({ ...assembly, devices });
}

/** The terminals with more than `MAX_WIRES_PER_TERMINAL` wires, in the order they were first wired. */
export function overloadedTerminals(assembly: Assembly): OverloadedTerminal[] {
  const counts = new Map<string, OverloadedTerminal>();
  for (const end of assembly.wires.flatMap((wire) => [wire.from, wire.to])) {
    const key = `${end.device}:${end.terminal}`;
    counts.set(key, { ref: end, wires: (counts.get(key)?.wires ?? 0) + 1 });
  }
  return [...counts.values()].filter((entry) => entry.wires > MAX_WIRES_PER_TERMINAL);
}

function hasTerminal(assembly: Assembly, ref: TerminalRef): boolean {
  const device = assembly.devices.find((candidate) => candidate.id === ref.device);
  return (
    device !== undefined &&
    deviceDef(device.type).terminals.some((terminal) => terminal.id === ref.terminal)
  );
}

function sameTerminal(a: TerminalRef, b: TerminalRef): boolean {
  return a.device === b.device && a.terminal === b.terminal;
}

function joins(wire: Wire, a: TerminalRef, b: TerminalRef): boolean {
  return (
    (sameTerminal(wire.from, a) && sameTerminal(wire.to, b)) ||
    (sameTerminal(wire.from, b) && sameTerminal(wire.to, a))
  );
}

function sameJumper(jumper: Jumper, a: string, b: string): boolean {
  return (jumper.from === a && jumper.to === b) || (jumper.from === b && jumper.to === a);
}

function areNeighbours(a: Device, b: Device): boolean {
  if (a.id === b.id || a.mount.kind !== 'rail' || b.mount.kind !== 'rail') {
    return false;
  }
  if (a.mount.rail !== b.mount.rail) {
    return false;
  }
  const aEnd = a.mount.x + deviceDef(a.type).width;
  const bEnd = b.mount.x + deviceDef(b.type).width;
  return (
    Math.abs(aEnd - b.mount.x) < ADJACENT_TOLERANCE ||
    Math.abs(bEnd - a.mount.x) < ADJACENT_TOLERANCE
  );
}

function jumperFits(devices: readonly Device[], jumper: Jumper): boolean {
  const a = devices.find((device) => device.id === jumper.from);
  const b = devices.find((device) => device.id === jumper.to);
  return a !== undefined && b !== undefined && areNeighbours(a, b);
}

/** The first `prefix` + n (n = 1, 2, …) not in `taken`, whatever its case. */
function firstFree(prefix: string, taken: readonly string[]): string {
  const used = new Set(taken.map((name) => name.toUpperCase()));
  let n = 1;
  while (used.has(`${prefix}${String(n)}`.toUpperCase())) {
    n += 1;
  }
  return `${prefix}${String(n)}`;
}
