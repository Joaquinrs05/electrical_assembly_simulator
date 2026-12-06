import type { LoadDef } from '../electrical';
import { modularTerminals, type DeviceDef } from './device-def';

const SIZE = { width: 18, height: 82 };
const NUMBERING = {
  source: 'Red light X1-X2 and green light X3-X4 (assumed); pending a photo of the ND9.',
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
  terminals: modularTerminals(SIZE, ['X1', 'X3'], ['X2', 'X4']),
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
