import type { DeviceType } from '../types';
import { CIRCUIT_BREAKER_2P } from './circuit-breaker';
import { CONTACTOR } from './contactor';
import type { DeviceDef } from './device-def';
import { MAINS_FEED } from './mains-feed';
import { PILOT_LIGHT_230V, PILOT_LIGHT_24V } from './pilot-light';
import { POWER_SUPPLY_24V } from './power-supply';
import { PUSH_BUTTON_GREEN, PUSH_BUTTON_RED } from './push-button';
import { PUSH_BUTTON_STATION } from './push-button-station';
import { RELAY_2CO, RELAY_3CO } from './relay';
import { SENSOR_2_WIRE, SENSOR_3_WIRE } from './sensor';
import { EARTH_TERMINAL_BLOCK, TERMINAL_BLOCK } from './terminal-block';
import { TIMER_OFF_DELAY, TIMER_ON_DELAY } from './timer-relay';

export { STATION_BUTTONS } from './push-button-station';
export { DEFAULT_DELAY_S, delayOf, timerSwitched } from './timer-relay';

export type {
  DeviceDef,
  Numbering,
  PlateMounting,
  RailMounting,
  TerminalDef,
  TerminalSide,
} from './device-def';

/** Every kind of device the simulator knows, by type. */
export const CATALOG: Readonly<Record<DeviceType, DeviceDef>> = {
  'mcb-2p': CIRCUIT_BREAKER_2P,
  'psu-24v': POWER_SUPPLY_24V,
  'terminal-block': TERMINAL_BLOCK,
  'terminal-block-pe': EARTH_TERMINAL_BLOCK,
  'np9-green': PUSH_BUTTON_GREEN,
  'np9-red': PUSH_BUTTON_RED,
  'nd9-24v': PILOT_LIGHT_24V,
  'nd9-230v': PILOT_LIGHT_230V,
  'push-button-station': PUSH_BUTTON_STATION,
  'mains-feed': MAINS_FEED,
  'relay-2co': RELAY_2CO,
  'relay-3co': RELAY_3CO,
  contactor: CONTACTOR,
  'timer-on': TIMER_ON_DELAY,
  'timer-off': TIMER_OFF_DELAY,
  'sensor-2w': SENSOR_2_WIRE,
  'sensor-3w': SENSOR_3_WIRE,
};

/** The order in which the parts bin lists the devices. Fixed devices, like the mains feed, are not in it. */
export const PARTS_BIN: readonly DeviceType[] = [
  'mcb-2p',
  'psu-24v',
  'terminal-block',
  'terminal-block-pe',
  'np9-green',
  'np9-red',
  'nd9-24v',
  'nd9-230v',
  'relay-2co',
  'relay-3co',
  'contactor',
  'timer-on',
  'timer-off',
  'push-button-station',
  'sensor-2w',
  'sensor-3w',
];

/** The definition of a kind of device. */
export function deviceDef(type: DeviceType): DeviceDef {
  return CATALOG[type];
}

/** Whether `type` names a device in the catalog. */
export function isDeviceType(type: string): type is DeviceType {
  return Object.hasOwn(CATALOG, type);
}
