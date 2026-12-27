import { deviceDef } from './catalog';
import { DEFAULT_DEVICE_STATE, type DeviceState, type Link } from './electrical';
import { buildNets, sameNet } from './nets';
import type { Assembly, Device, Wire } from './types';

/**
 * A hidden fault put into a panel to be found with the multimeter: a wire cut inside its
 * insulation, a lamp or coil open, a contact that never closes or one welded closed. It lives in
 * the simulation state, not in the assembly, so the panel looks and saves as it was built.
 */
export type Breakdown =
  | { readonly kind: 'open-wire'; readonly wire: string }
  | { readonly kind: 'open-load'; readonly device: string; readonly load: string }
  | { readonly kind: 'contact-open'; readonly device: string; readonly link: Link }
  | { readonly kind: 'contact-welded'; readonly device: string; readonly link: Link };

/** Where the user says the fault is: a wire, or a device. */
export type BreakdownGuess =
  { readonly kind: 'wire'; readonly id: string } | { readonly kind: 'device'; readonly id: string };

/** A fault hunt in progress, kept between visits. */
export interface BreakdownSession {
  readonly breakdown: Breakdown;
  readonly measurements: number;
  readonly attempts: number;
}

const SESSION_VERSION = 1;

/** The assembly without the wires the breakdowns cut. */
export function withoutCutWires(assembly: Assembly, breakdowns: readonly Breakdown[]): Assembly {
  const cut = new Set(breakdowns.flatMap((item) => (item.kind === 'open-wire' ? [item.wire] : [])));
  return cut.size === 0
    ? assembly
    : { ...assembly, wires: assembly.wires.filter((wire) => !cut.has(wire.id)) };
}

/** What a device joins inside, with its contacts that never close taken out and its welded ones put in. */
export function brokenLinks(
  device: string,
  links: readonly Link[],
  breakdowns: readonly Breakdown[],
): readonly Link[] {
  const own = breakdowns.filter((item) => 'device' in item && item.device === device);
  if (own.length === 0) {
    return links;
  }
  const open = own.flatMap((item) => (item.kind === 'contact-open' ? [item.link] : []));
  const welded = own.flatMap((item) => (item.kind === 'contact-welded' ? [item.link] : []));
  return [...links.filter((link) => !open.some((other) => sameLink(link, other))), ...welded];
}

/** Whether a breakdown leaves a load of a device open. */
export function loadOpen(breakdowns: readonly Breakdown[], device: string, load: string): boolean {
  return breakdowns.some(
    (item) => item.kind === 'open-load' && item.device === device && item.load === load,
  );
}

/**
 * Every fault that would show on this panel: each wire but the earth, each lamp and coil whose
 * two ends are wired, and each switched contact whose two ends are wired. A contact that closes
 * when operated can fail to close or weld; one that opens when operated can fail to make.
 */
export function breakdownCandidates(assembly: Assembly): Breakdown[] {
  const wired = wiredTerminals(assembly);
  const wires = assembly.wires
    .filter((wire) => wire.from.terminal !== 'PE' && wire.to.terminal !== 'PE')
    .filter((wire) => !hasOtherPath(assembly, wire))
    .map((wire): Breakdown => ({ kind: 'open-wire', wire: wire.id }));
  const inDevices = assembly.devices.flatMap((device) => {
    const isWired = (terminal: string): boolean => wired.has(`${device.id}:${terminal}`);
    return deviceBreakdowns(device).filter((item) =>
      item.kind === 'open-load'
        ? loadEnds(device, item.load).every(isWired)
        : 'link' in item && item.link.every(isWired),
    );
  });
  return [...wires, ...inDevices];
}

/** One breakdown for this panel, chosen by a seed; `null` if nothing can break. */
export function pickBreakdown(assembly: Assembly, seed: number): Breakdown | null {
  const candidates = breakdownCandidates(assembly);
  const index = Math.abs(Math.floor(scramble(seed))) % Math.max(candidates.length, 1);
  return candidates[index] ?? null;
}

/** Whether the user points at the breakdown: its wire, or the device it is in. */
export function isBreakdownAt(breakdown: Breakdown, guess: BreakdownGuess): boolean {
  if (breakdown.kind === 'open-wire') {
    return guess.kind === 'wire' && guess.id === breakdown.wire;
  }
  return guess.kind === 'device' && guess.id === breakdown.device;
}

/** Whether the breakdown is still in the panel: its wire or its device has not been removed. */
export function breakdownApplies(assembly: Assembly, breakdown: Breakdown): boolean {
  return breakdown.kind === 'open-wire'
    ? assembly.wires.some((wire) => wire.id === breakdown.wire)
    : assembly.devices.some((device) => device.id === breakdown.device);
}

export function serializeBreakdownSession(session: BreakdownSession): string {
  return JSON.stringify({ version: SESSION_VERSION, ...session });
}

/** A saved fault hunt, or `null` if the text is not one. */
export function parseBreakdownSession(text: string): BreakdownSession | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(data) || data['version'] !== SESSION_VERSION) {
    return null;
  }
  const { breakdown, measurements, attempts } = data;
  return isBreakdown(breakdown) && isCount(measurements) && isCount(attempts)
    ? { breakdown, measurements, attempts }
    : null;
}

/** The loads, and the contacts that switch, of one device. */
function deviceBreakdowns(device: Device): Breakdown[] {
  const def = deviceDef(device.type);
  const loads = (def.loads ?? []).map((load): Breakdown => ({
    kind: 'open-load',
    device: device.id,
    load: load.id,
  }));
  const settings = device.settings ?? {};
  const atRest = def.links?.(DEFAULT_DEVICE_STATE, settings) ?? [];
  const operated = def.links?.(operatedState(device), settings) ?? [];
  const closing = operated.filter((link) => !atRest.some((other) => sameLink(link, other)));
  const opening = atRest.filter((link) => !operated.some((other) => sameLink(link, other)));
  return [
    ...loads,
    ...closing.flatMap((link): Breakdown[] => [
      { kind: 'contact-open', device: device.id, link },
      { kind: 'contact-welded', device: device.id, link },
    ]),
    ...opening.map((link): Breakdown => ({ kind: 'contact-open', device: device.id, link })),
  ];
}

/** Whether the two ends of a wire stay joined without it, by other wires, jumpers or devices. */
function hasOtherPath(assembly: Assembly, wire: Wire): boolean {
  const wires = assembly.wires.filter((other) => other !== wire);
  const graph = buildNets({ ...assembly, wires }, (device) => deviceDef(device.type).bridges ?? []);
  return sameNet(graph, wire.from, wire.to);
}

/** A device with every actuator operated and every coil energized for long enough. */
function operatedState(device: Device): DeviceState {
  const def = deviceDef(device.type);
  return {
    ...DEFAULT_DEVICE_STATE,
    actuated: (def.actuators ?? []).map((actuator) => actuator.id),
    energized: (def.loads ?? []).map((load) => load.id),
  };
}

function loadEnds(device: Device, load: string): string[] {
  const found = deviceDef(device.type).loads?.find((item) => item.id === load);
  return found === undefined ? [] : [found.a, found.b];
}

function wiredTerminals(assembly: Assembly): Set<string> {
  const ends = assembly.wires.flatMap((wire) => [wire.from, wire.to]);
  const jumped = assembly.jumpers.flatMap((jumper) => [`${jumper.from}:1`, `${jumper.to}:1`]);
  return new Set([...ends.map((ref) => `${ref.device}:${ref.terminal}`), ...jumped]);
}

function sameLink(a: Link, b: Link): boolean {
  return (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);
}

/** Spreads neighbouring seeds over the candidates (an integer hash). */
function scramble(seed: number): number {
  let value = Math.floor(seed) | 0;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return value ^ (value >>> 16);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isLink(value: unknown): value is Link {
  return (
    Array.isArray(value) && value.length === 2 && value.every((end) => typeof end === 'string')
  );
}

function isBreakdown(value: unknown): value is Breakdown {
  if (!isRecord(value)) {
    return false;
  }
  const text = (key: string): boolean => typeof value[key] === 'string';
  switch (value['kind']) {
    case 'open-wire':
      return text('wire');
    case 'open-load':
      return text('device') && text('load');
    case 'contact-open':
    case 'contact-welded':
      return text('device') && isLink(value['link']);
    default:
      return false;
  }
}
