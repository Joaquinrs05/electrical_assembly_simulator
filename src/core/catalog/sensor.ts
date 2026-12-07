import type { DeviceState, Link } from '../electrical';
import type { DeviceDef } from './device-def';

const SIZE = { width: 26, height: 64 };
const CONDUCTING: readonly Link[] = [['BN', 'BU']];

/**
 * Two-wire sensor, like the soil-moisture sensor of the irrigation exercise. It conducts between its
 * brown (BN) and blue (BU) wires while it detects; the user switches its detection by hand.
 */
export const SENSOR_2_WIRE: DeviceDef = {
  type: 'sensor-2w',
  name: 'Detector de 2 hilos (sensor)',
  model: 'Sensor de 2 hilos, 24 V (BN, BU)',
  labelPrefix: 'B',
  mounting: { kind: 'plate' },
  ...SIZE,
  terminals: [
    { id: 'BN', x: 8, y: SIZE.height - 5, side: 'bottom' },
    { id: 'BU', x: 18, y: SIZE.height - 5, side: 'bottom' },
  ],
  numbering: {
    source: 'Two-wire sensors name their wires by colour: brown (BN) and blue (BU).',
    verified: true,
  },
  actuators: [{ id: 'target', kind: 'latching', name: 'Detección' }],
  links: (state) => (state.actuated.includes('target') ? CONDUCTING : []),
};

const ELECTRONICS = 'BN-BU';
const OUTPUT_ON: readonly Link[] = [['BN', 'BK']];

/** A PNP output: BK takes the supply of BN while the sensor is powered and detects. */
function pnpOutput(state: DeviceState): readonly Link[] {
  return state.energized.includes(ELECTRONICS) && state.actuated.includes('target')
    ? OUTPUT_ON
    : [];
}

/**
 * Three-wire sensor, like the ones of the class panel: brown (BN) to +24 V and blue (BU) to 0 V
 * power its electronics, and its black output (BK) gives +24 V while it detects.
 */
export const SENSOR_3_WIRE: DeviceDef = {
  type: 'sensor-3w',
  name: 'Detector de 3 hilos (sensor)',
  model: 'Sensor PNP de 3 hilos, 24 V (BN, BU, BK)',
  labelPrefix: 'B',
  mounting: { kind: 'plate' },
  ...SIZE,
  terminals: [
    { id: 'BN', x: 6, y: SIZE.height - 5, side: 'bottom' },
    { id: 'BU', x: 13, y: SIZE.height - 5, side: 'bottom' },
    { id: 'BK', x: 20, y: SIZE.height - 5, side: 'bottom' },
  ],
  numbering: {
    source:
      'Three-wire sensors name their wires by colour (EN 60947-5-2): brown BN +, blue BU −, black BK output. A PNP output is assumed until the class sensor is checked.',
    verified: false,
  },
  actuators: [{ id: 'target', kind: 'latching', name: 'Detección' }],
  loads: [{ id: ELECTRONICS, kind: 'electronics', a: 'BN', b: 'BU', ratedV: 24 }],
  links: pnpOutput,
};
