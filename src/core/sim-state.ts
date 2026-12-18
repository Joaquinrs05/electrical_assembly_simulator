import type { Breakdown } from './breakdowns';
import { DEFAULT_DEVICE_STATE, type DeviceState } from './electrical';

/** Everything the user has done to the devices: plugged in or not, buttons, levers, what burnt out. */
export interface SimState {
  /** The panel's plug is in the socket. */
  readonly supply: boolean;
  readonly devices: Readonly<Record<string, DeviceState>>;
  /** Hidden faults put into the panel for the user to find; none if absent. */
  readonly breakdowns?: readonly Breakdown[];
}

/** Unplugged, with every device untouched. */
export const INITIAL_SIM: SimState = { supply: false, devices: {} };

/** The state of one device, or the untouched state if nobody has operated it. */
export function deviceState(state: SimState, id: string): DeviceState {
  return state.devices[id] ?? DEFAULT_DEVICE_STATE;
}

/** The state with one device's state replaced. */
export function withDevice(state: SimState, id: string, device: DeviceState): SimState {
  return { ...state, devices: { ...state.devices, [id]: device } };
}

/** Puts the panel's plug into the socket. */
export function plugIn(state: SimState): SimState {
  return { ...state, supply: true };
}

/** Pulls the panel's plug out. */
export function unplug(state: SimState): SimState {
  return { ...state, supply: false };
}

/** Unplugged, levers down, nothing pressed and burnt lamps replaced. */
export function resetSimulation(): SimState {
  return INITIAL_SIM;
}
