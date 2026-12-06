import type { Link } from '../electrical';
import { modularTerminals, type DeviceDef } from './device-def';

const SIZE = { width: 6.2, height: 47 };
const NUMBERING = {
  source: 'Top clamp 1 and bottom clamp 2 are the same point; pending a photo of the class blocks.',
  verified: false,
};
const ONE_POINT: readonly Link[] = [['1', '2']];

/** Grey feed-through terminal block: its top and bottom clamps are the same point. */
export const TERMINAL_BLOCK: DeviceDef = {
  type: 'terminal-block',
  name: 'Borna de paso',
  model: 'Borna de tornillo gris, 2,5 mm²',
  labelPrefix: 'X',
  mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
  ...SIZE,
  terminals: modularTerminals(SIZE, ['1'], ['2']),
  numbering: NUMBERING,
  links: () => ONE_POINT,
};

/** Green-yellow earth terminal block, for the protective earth (PE). */
export const EARTH_TERMINAL_BLOCK: DeviceDef = {
  ...TERMINAL_BLOCK,
  type: 'terminal-block-pe',
  name: 'Borna de tierra',
  model: 'Borna de tierra verde-amarilla, 2,5 mm²',
};
