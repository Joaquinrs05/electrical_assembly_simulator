import type { Link } from '../electrical';
import { modularTerminals, type DeviceDef } from './device-def';

const SIZE = { width: 36, height: 81 };
const CLOSED: readonly Link[] = [
  ['1', '2'],
  ['3', '4'],
];

/** Two-pole circuit breaker that feeds the panel: L through 1-2 and N through 3-4. */
export const CIRCUIT_BREAKER_2P: DeviceDef = {
  type: 'mcb-2p',
  name: 'Magnetotérmico bipolar',
  model: 'Merlin Gerin K60N C10',
  labelPrefix: 'Q',
  mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
  ...SIZE,
  terminals: modularTerminals(SIZE, ['1', '3'], ['2', '4']),
  numbering: {
    source: 'Usual numbering of two-pole breakers (1-2, 3-4); pending a photo of the class device.',
    verified: false,
  },
  actuators: [{ id: 'lever', kind: 'toggle', name: 'Palanca' }],
  links: (state) => (state.actuated.includes('lever') ? CLOSED : []),
  breaker: { lever: 'lever' },
};
