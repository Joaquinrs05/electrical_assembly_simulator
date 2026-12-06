import { modularTerminals, type DeviceDef } from './device-def';

const SIZE = { width: 18, height: 82 };
const NUMBERING = {
  source:
    'Usual contact numbering (NO 13-14, NC 11-12) and light X1-X2; pending a photo of the NP9.',
  verified: false,
};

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
};

/** Modular red push button with a built-in light: an NC contact and an independent pilot light. */
export const PUSH_BUTTON_RED: DeviceDef = {
  ...PUSH_BUTTON_GREEN,
  type: 'np9-red',
  name: 'Pulsador luminoso rojo (NC)',
  terminals: modularTerminals(SIZE, ['11', 'X1'], ['12', 'X2']),
};
