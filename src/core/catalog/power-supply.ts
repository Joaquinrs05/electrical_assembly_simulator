import type { Link } from '../electrical';
import { TERMINAL_INSET, terminalRow, type DeviceDef } from './device-def';

const SIZE = { width: 97, height: 130 };
const OUTPUT_BUSES: readonly Link[] = [
  ['+V1', '+V2'],
  ['-V1', '-V2'],
];

/**
 * Switched-mode power supply, 230 V AC in and 24 V DC out. The output has two +V and two −V
 * terminals; it gives 24 V when L and N reach its input, and protects itself if +V and −V are joined.
 */
export const POWER_SUPPLY_24V: DeviceDef = {
  type: 'psu-24v',
  name: 'Fuente de alimentación 24 V',
  model: 'Omron S8FS-G10024C',
  labelPrefix: 'V',
  mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
  ...SIZE,
  terminals: terminalRow(['L', 'N', 'PE', '-V1', '-V2', '+V1', '+V2'], {
    width: SIZE.width,
    y: TERMINAL_INSET,
    side: 'top',
  }),
  numbering: {
    source: 'Omron S8FS-G terminal names (L, N, PE, −V, +V); order and size pending a photo.',
    verified: false,
  },
  links: () => OUTPUT_BUSES,
  source: {
    kind: 'converter',
    inputs: ['L', 'N'],
    needs: ['L', 'N'],
    outputs: [
      { terminal: '+V1', potential: '+24' },
      { terminal: '-V1', potential: '0V' },
    ],
  },
};
