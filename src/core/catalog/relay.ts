import type { DeviceState, Link } from '../electrical';
import { modularTerminals, type DeviceDef } from './device-def';

/** Changeover contacts of a relay: the common goes to NC at rest and to NO with the coil energized. */
interface Changeover {
  readonly common: string;
  readonly nc: string;
  readonly no: string;
}

function changeoverLinks(coil: string, poles: readonly Changeover[]) {
  return (state: DeviceState): readonly Link[] => {
    const pulled = state.energized.includes(coil);
    return poles.map((pole): Link => [pole.common, pulled ? pole.no : pole.nc]);
  };
}

const SIZE_2CO = { width: 28, height: 78 };
const COIL_2CO = '13-14';

/** Plug-in relay with two changeover contacts on an 8-pin socket (MY2 type), 24 V DC coil. */
export const RELAY_2CO: DeviceDef = {
  type: 'relay-2co',
  name: 'Relé 2 conmutados con zócalo',
  model: 'CNAOMI (tipo MY2), zócalo de 8 patillas, bobina 24 V',
  labelPrefix: 'K',
  mounting: { kind: 'rail', railOffset: SIZE_2CO.height / 2 },
  ...SIZE_2CO,
  terminals: modularTerminals(SIZE_2CO, ['13', '9', '5', '1'], ['14', '12', '8', '4']),
  numbering: {
    source:
      'MY2-type 8-pin socket: coil 13-14, commons 9 and 12, NO 5 and 8, NC 1 and 4; layout pending a photo of the class relay.',
    verified: false,
  },
  loads: [{ id: COIL_2CO, kind: 'coil', a: '13', b: '14', ratedV: 24 }],
  links: changeoverLinks(COIL_2CO, [
    { common: '9', nc: '1', no: '5' },
    { common: '12', nc: '4', no: '8' },
  ]),
};

const SIZE_3CO = { width: 31, height: 78 };
const COIL_3CO = 'A1-A2';

/** Plug-in relay with three changeover contacts (Schrack PT), 24 V DC coil. */
export const RELAY_3CO: DeviceDef = {
  type: 'relay-3co',
  name: 'Relé 3 conmutados con zócalo',
  model: 'Schrack PT, bobina 24 V',
  labelPrefix: 'K',
  mounting: { kind: 'rail', railOffset: SIZE_3CO.height / 2 },
  ...SIZE_3CO,
  terminals: modularTerminals(
    SIZE_3CO,
    ['34', '32', '24', '22', '14', '12'],
    ['A2', '31', '21', '11', 'A1'],
  ),
  numbering: {
    source:
      'Read on the class photo of the Schrack socket (practice 3.2): 34 32 24 22 12 14 above, A2 31 21 11 A1 below; order to be checked.',
    verified: false,
  },
  loads: [{ id: COIL_3CO, kind: 'coil', a: 'A1', b: 'A2', ratedV: 24 }],
  links: changeoverLinks(COIL_3CO, [
    { common: '11', nc: '12', no: '14' },
    { common: '21', nc: '22', no: '24' },
    { common: '31', nc: '32', no: '34' },
  ]),
};
