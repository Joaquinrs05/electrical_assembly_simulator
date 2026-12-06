/**
 * Small builders for the simulator specs: devices, wires written as 'K1:A1', and the usual
 * supply wiring (mains feed → Q1 → power supply V1). Only the specs use this module.
 */
import { MAINS_FEED_DEVICE } from './assembly';
import { INITIAL_SIM, actuate, plugIn, type SimState, type Simulation } from './simulator';
import type { Assembly, Device, DeviceSettings, DeviceType, TerminalRef, Wire } from './types';

/** The id of the mains feed, for wires written as text. */
export const FEED = MAINS_FEED_DEVICE.id;

/** Mains → Q1 → power supply V1, as at the start of every relay exercise. */
export const SUPPLY_WIRING: readonly (readonly [string, string])[] = [
  [`${FEED}:L`, 'Q1:1'],
  [`${FEED}:N`, 'Q1:3'],
  ['Q1:2', 'V1:L'],
  ['Q1:4', 'V1:N'],
];

/** A device whose id is also its label; its position does not matter to the simulation. */
export function device(id: string, type: DeviceType, settings?: DeviceSettings): Device {
  const placed: Device = { id, type, label: id, mount: { kind: 'rail', rail: 0, x: 0 } };
  return settings === undefined ? placed : { ...placed, settings };
}

/** A terminal written as 'device:terminal'. */
export function ref(text: string): TerminalRef {
  const [deviceId = '', terminal = ''] = text.split(':');
  return { device: deviceId, terminal };
}

/** Wires w1, w2… between terminals written as text. */
export function wires(...pairs: readonly (readonly [string, string])[]): Wire[] {
  return pairs.map(([from, to], index) => ({
    id: `w${String(index + 1)}`,
    from: ref(from),
    to: ref(to),
    color: 'black',
  }));
}

/** A circuit: the mains feed, Q1 and V1, the given devices, the supply wiring and the given wires. */
export function circuit(
  devices: readonly Device[],
  ...pairs: readonly (readonly [string, string])[]
): Assembly {
  return {
    devices: [MAINS_FEED_DEVICE, device('Q1', 'mcb-2p'), device('V1', 'psu-24v'), ...devices],
    wires: wires(...SUPPLY_WIRING, ...pairs),
    jumpers: [],
  };
}

/** The assembly with more wires, named x1, x2… */
export function withWires(
  assembly: Assembly,
  ...pairs: readonly (readonly [string, string])[]
): Assembly {
  const extra = wires(...pairs).map((wire, index) => ({ ...wire, id: `x${String(index + 1)}` }));
  return { ...assembly, wires: [...assembly.wires, ...extra] };
}

export function press(
  assembly: Assembly,
  state: SimState,
  deviceId: string,
  actuator: string,
): SimState {
  return actuate(assembly, state, { device: deviceId, actuator, action: 'press' });
}

export function release(
  assembly: Assembly,
  state: SimState,
  deviceId: string,
  actuator: string,
): SimState {
  return actuate(assembly, state, { device: deviceId, actuator, action: 'release' });
}

/** Plugged in, with the breaker Q1 switched on. */
export function powered(assembly: Assembly): SimState {
  return press(assembly, plugIn(INITIAL_SIM), 'Q1', 'lever');
}

export function isLit(simulation: Simulation, deviceId: string, load: string): boolean {
  return simulation.lit.some((entry) => entry.device === deviceId && entry.load === load);
}

export function isEnergized(simulation: Simulation, deviceId: string, load: string): boolean {
  return simulation.energized.some((entry) => entry.device === deviceId && entry.load === load);
}
