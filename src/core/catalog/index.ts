import type { DeviceType } from '../types';
import { CIRCUIT_BREAKER_2P } from './circuit-breaker';
import type { DeviceDef } from './device-def';
import { MAINS_FEED } from './mains-feed';
import { PILOT_LIGHT_230V, PILOT_LIGHT_24V } from './pilot-light';
import { POWER_SUPPLY_24V } from './power-supply';
import { PUSH_BUTTON_GREEN, PUSH_BUTTON_RED } from './push-button';
import { PUSH_BUTTON_STATION } from './push-button-station';
import { EARTH_TERMINAL_BLOCK, TERMINAL_BLOCK } from './terminal-block';

export { STATION_BUTTONS } from './push-button-station';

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
  'push-button-station',
];

/** The definition of a kind of device. */
export function deviceDef(type: DeviceType): DeviceDef {
  return CATALOG[type];
}

/** Whether `type` names a device in the catalog. */
export function isDeviceType(type: string): type is DeviceType {
  return Object.hasOwn(CATALOG, type);
}
