import type { LoadDef } from '../electrical';
import { modularTerminals, type DeviceDef } from './device-def';

const SIZE = { width: 18, height: 82 };
const NUMBERING = {
  source:
    'Photo of the class ND9 and the owner: the upper (red) light between the two top terminals, the lower (green) light between the two bottom ones. The names X1-X2 and X3-X4 are assumed.',
  verified: false,
};

function lights(ratedV: number): readonly LoadDef[] {
  return [
    { id: 'X1-X2', kind: 'lamp', a: 'X1', b: 'X2', ratedV },
    { id: 'X3-X4', kind: 'lamp', a: 'X3', b: 'X4', ratedV },
  ];
}

/** Modular double pilot light (red and green) for 24 V. */
export const PILOT_LIGHT_24V: DeviceDef = {
  type: 'nd9-24v',
  name: 'Piloto doble 24 V (rojo y verde)',
  model: 'CHNT ND9',
  labelPrefix: 'H',
  mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
  ...SIZE,
  terminals: modularTerminals(SIZE, ['X1', 'X2'], ['X3', 'X4']),
  numbering: NUMBERING,
  loads: lights(24),
};

/** The same double pilot light for 230 V, as used in the contactor circuit. */
export const PILOT_LIGHT_230V: DeviceDef = {
  ...PILOT_LIGHT_24V,
  type: 'nd9-230v',
  name: 'Piloto doble 230 V (rojo y verde)',
  loads: lights(230),
};

/** Single amber pilot light of the class panel, for 230 V. */
export const PILOT_LIGHT_AMBER: DeviceDef = {
  type: 'jd9-230v',
  name: 'Piloto ámbar 230 V',
  model: 'JJ EIB JD9, 230 V~ 30 mA',
  labelPrefix: 'H',
  mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
  ...SIZE,
  terminals: modularTerminals(SIZE, ['X1'], ['X2']),
  numbering: {
    source:
      'Photo of the class JD9 (230 V~ 30 mA, one amber light); one terminal above and one below, named X1 and X2, assumed.',
    verified: false,
  },
  loads: [{ id: 'X1-X2', kind: 'lamp', a: 'X1', b: 'X2', ratedV: 230 }],
};
