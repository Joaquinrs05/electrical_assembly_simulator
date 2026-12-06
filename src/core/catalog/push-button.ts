import type { Link, LoadDef } from '../electrical';
import { modularTerminals, type DeviceDef } from './device-def';

const SIZE = { width: 18, height: 82 };
const NUMBERING = {
  source:
    'Usual contact numbering (NO 13-14, NC 11-12) and a 24 V light X1-X2; pending a photo of the NP9.',
  verified: false,
};
const LIGHT: readonly LoadDef[] = [{ id: 'X1-X2', kind: 'lamp', a: 'X1', b: 'X2', ratedV: 24 }];
const BUTTON = [{ id: 'button', kind: 'momentary', name: 'Pulsador' }] as const;
const NO_CONTACT: readonly Link[] = [['13', '14']];
const NC_CONTACT: readonly Link[] = [['11', '12']];

/** Modular green push button with a built-in light: an NO contact and an independent pilot light. */
export const PUSH_BUTTON_GREEN: DeviceDef = {
  type: 'np9-green',
  name: 'Pulsador luminoso verde (NA)',
  model: 'CHNT NP9',
  labelPrefix: 'S',
  mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
  ...SIZE,
  terminals: modularTerminals(SIZE, ['13', 'X1'], ['14', 'X2']),
  numbering: NUMBERING,
  actuators: BUTTON,
  links: (state) => (state.actuated.includes('button') ? NO_CONTACT : []),
  loads: LIGHT,
};

/** Modular red push button with a built-in light: an NC contact and an independent pilot light. */
export const PUSH_BUTTON_RED: DeviceDef = {
  ...PUSH_BUTTON_GREEN,
  type: 'np9-red',
  name: 'Pulsador luminoso rojo (NC)',
  terminals: modularTerminals(SIZE, ['11', 'X1'], ['12', 'X2']),
  links: (state) => (state.actuated.includes('button') ? [] : NC_CONTACT),
};
