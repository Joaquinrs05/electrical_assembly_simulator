import type { Link } from '../electrical';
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
