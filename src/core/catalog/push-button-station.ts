import type { DeviceDef, TerminalDef } from './device-def';

const SIZE = { width: 70, height: 190 };

/** Vertical centres of the three buttons, from the top: stop, start, emergency stop. */
const BUTTON_Y = { stop: 35, start: 95, emergency: 155 };
const TERMINAL_X = SIZE.width - 6;
const TERMINAL_GAP = 7;

function contactPair(ids: readonly [string, string], centreY: number): TerminalDef[] {
  return [
    { id: ids[0], x: TERMINAL_X, y: centreY - TERMINAL_GAP, side: 'right' },
    { id: ids[1], x: TERMINAL_X, y: centreY + TERMINAL_GAP, side: 'right' },
  ];
}

/** Box with three buttons screwed onto the plate: stop (NC), start (NO) and a latching emergency stop (NC). */
export const PUSH_BUTTON_STATION: DeviceDef = {
  type: 'push-button-station',
  name: 'Botonera (paro, marcha y seta)',
  model: 'Caja de 3 pulsadores',
  labelPrefix: 'S',
  mounting: { kind: 'plate' },
  ...SIZE,
  terminals: [
    ...contactPair(['11', '12'], BUTTON_Y.stop),
    ...contactPair(['23', '24'], BUTTON_Y.start),
    ...contactPair(['31', '32'], BUTTON_Y.emergency),
  ],
  numbering: {
    source:
      'Contact blocks numbered by position: stop 11-12, start 23-24, emergency 31-32 (assumed); pending a photo.',
    verified: false,
  },
};
