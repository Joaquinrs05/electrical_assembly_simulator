import type { Link } from '../electrical';
import type { DeviceDef, TerminalDef } from './device-def';

const SIZE = { width: 6.2, height: 60 };
const MIDDLE = SIZE.width / 2;
const NUMBERING = {
  source:
    'The owner: the class blocks have four clamps, two at each end one behind the other, all one point. Clamps 1 and 2 are the outer ones; pending a photo.',
  verified: false,
};
/** The four clamps are one point. */
const ONE_POINT: readonly Link[] = [
  ['1', '2'],
  ['1', '3'],
  ['2', '4'],
];

/** Two clamps at each end, one behind the other along the block: 1 and 2 outside, 3 and 4 inside. */
const CLAMPS: readonly TerminalDef[] = [
  { id: '1', x: MIDDLE, y: 5, side: 'top' },
  { id: '3', x: MIDDLE, y: 13, side: 'top' },
  { id: '4', x: MIDDLE, y: SIZE.height - 13, side: 'bottom' },
  { id: '2', x: MIDDLE, y: SIZE.height - 5, side: 'bottom' },
];

/** Grey feed-through terminal block with four clamps, all the same point. */
export const TERMINAL_BLOCK: DeviceDef = {
  type: 'terminal-block',
  name: 'Borna de paso',
  model: 'Borna de tornillo gris de 4 bornes, 2,5 mm²',
  labelPrefix: 'X',
  mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
  ...SIZE,
  terminals: CLAMPS,
  numbering: NUMBERING,
  bridges: ONE_POINT,
};

/** Green-yellow earth terminal block, for the protective earth (PE). */
export const EARTH_TERMINAL_BLOCK: DeviceDef = {
  ...TERMINAL_BLOCK,
  type: 'terminal-block-pe',
  name: 'Borna de tierra',
  model: 'Borna de tierra verde-amarilla de 4 bornes, 2,5 mm²',
};
