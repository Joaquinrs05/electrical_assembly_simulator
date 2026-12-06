import type { Link } from '../electrical';
import { modularTerminals, type DeviceDef } from './device-def';

const SIZE = { width: 45, height: 82 };
const COIL = 'A1-A2';
const PULLED_IN: readonly Link[] = [
  ['1', '2'],
  ['3', '4'],
  ['5', '6'],
  ['13', '14'],
];
const AT_REST: readonly Link[] = [['21', '22']];

/** Three-pole contactor with a 230 V AC coil and one NO and one NC auxiliary contact. */
export const CONTACTOR: DeviceDef = {
  type: 'contactor',
  name: 'Contactor',
  model: 'Contactor tripolar, bobina 230 V, 1 NA + 1 NC',
  labelPrefix: 'KM',
  mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
  ...SIZE,
  terminals: modularTerminals(
    SIZE,
    ['A1', '1', '3', '5', '13', '21'],
    ['A2', '2', '4', '6', '14', '22'],
  ),
  numbering: {
    source:
      'Usual contactor numbering: main 1-2, 3-4, 5-6; auxiliary NO 13-14 and NC 21-22; coil A1-A2. Model pending.',
    verified: false,
  },
  loads: [{ id: COIL, kind: 'coil', a: 'A1', b: 'A2', ratedV: 230 }],
  links: (state) => (state.energized.includes(COIL) ? PULLED_IN : AT_REST),
};
