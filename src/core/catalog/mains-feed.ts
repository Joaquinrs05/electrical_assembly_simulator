import type { DeviceDef } from './device-def';

const SIZE = { width: 30, height: 54 };
const TERMINAL_X = SIZE.width - 5;

/**
 * Where the panel's supply cable comes in: the three conductors of the plug, L, N and PE, ready to
 * be wired to the breaker and the earth block. It is always on the panel and cannot be moved.
 */
export const MAINS_FEED: DeviceDef = {
  type: 'mains-feed',
  name: 'Entrada de red 230 V',
  model: 'Manguera con enchufe (L, N, PE)',
  labelPrefix: 'Red',
  mounting: { kind: 'plate' },
  ...SIZE,
  terminals: [
    { id: 'L', x: TERMINAL_X, y: 14, side: 'right' },
    { id: 'N', x: TERMINAL_X, y: 27, side: 'right' },
    { id: 'PE', x: TERMINAL_X, y: 40, side: 'right' },
  ],
  numbering: {
    source: 'The three conductors of a single-phase supply cable: L, N and PE.',
    verified: true,
  },
  fixed: true,
  source: {
    kind: 'fixed',
    outputs: [
      { terminal: 'L', potential: 'L' },
      { terminal: 'N', potential: 'N' },
      { terminal: 'PE', potential: 'PE' },
    ],
  },
};
