import type { LoadDef } from '../electrical';
import { modularTerminals, type DeviceDef } from './device-def';

const SIZE = { width: 18, height: 82 };

/**
 * A lamp between two terminals. The owner wants every light of the simulator to work at 24 V and at
 * 230 V alike; the real ones are made for one voltage.
 */
export function lampLoad(a: string, b: string): LoadDef {
  return { id: `${a}-${b}`, kind: 'lamp', a, b, ratedV: 230, minV: 24 };
}

/** Modular double pilot light (red and green). */
export const PILOT_LIGHT_DOUBLE: DeviceDef = {
  type: 'nd9',
  name: 'Piloto doble (rojo y verde)',
  model: 'CHNT ND9',
  labelPrefix: 'H',
  mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
  ...SIZE,
  terminals: modularTerminals(SIZE, ['X1', 'X2'], ['X3', 'X4']),
  numbering: {
    source:
      'Photo of the class ND9 and the owner: the upper (red) light between the two top terminals, the lower (green) light between the two bottom ones. The names X1-X2 and X3-X4 are assumed.',
    verified: false,
  },
  loads: [lampLoad('X1', 'X2'), lampLoad('X3', 'X4')],
};

/** Single amber pilot light of the class panel. */
export const PILOT_LIGHT_AMBER: DeviceDef = {
  type: 'jd9',
  name: 'Piloto ámbar',
  model: 'JJ EIB JD9',
  labelPrefix: 'H',
  mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
  ...SIZE,
  terminals: modularTerminals(SIZE, ['X1'], ['X2']),
  numbering: {
    source:
      'Photo of the class JD9 (230 V~ 30 mA, one amber light); one terminal above and one below, named X1 and X2, assumed.',
    verified: false,
  },
  loads: [lampLoad('X1', 'X2')],
};
