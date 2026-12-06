import type { DeviceState, Link } from '../electrical';
import type { DeviceDef, TerminalDef } from './device-def';

const SIZE = { width: 70, height: 190 };

/** The three buttons of the station, from the top, with the height of their centres. */
export const STATION_BUTTONS = [
  { role: 'stop', y: 35 },
  { role: 'start', y: 95 },
  { role: 'emergency', y: 155 },
] as const;

const [STOP, START, EMERGENCY] = STATION_BUTTONS;
const TERMINAL_X = SIZE.width - 6;
const TERMINAL_GAP = 7;

function contactPair(ids: readonly [string, string], centreY: number): TerminalDef[] {
  return [
    { id: ids[0], x: TERMINAL_X, y: centreY - TERMINAL_GAP, side: 'right' },
    { id: ids[1], x: TERMINAL_X, y: centreY + TERMINAL_GAP, side: 'right' },
  ];
}

/** Stop and emergency are NC: closed unless operated. Start is NO: closed only while held. */
function links(state: DeviceState): readonly Link[] {
  const operated = (id: string): boolean => state.actuated.includes(id);
  const closed: Link[] = [];
  if (!operated(STOP.role)) {
    closed.push(['11', '12']);
  }
  if (operated(START.role)) {
    closed.push(['23', '24']);
  }
  if (!operated(EMERGENCY.role)) {
    closed.push(['31', '32']);
  }
  return closed;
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
    ...contactPair(['11', '12'], STOP.y),
    ...contactPair(['23', '24'], START.y),
    ...contactPair(['31', '32'], EMERGENCY.y),
  ],
  numbering: {
    source:
      'Contact blocks numbered by position: stop 11-12, start 23-24, emergency 31-32 (assumed); pending a photo.',
    verified: false,
  },
  actuators: [
    { id: STOP.role, kind: 'momentary', name: 'Paro' },
    { id: START.role, kind: 'momentary', name: 'Marcha' },
    { id: EMERGENCY.role, kind: 'latching', name: 'Seta de emergencia' },
  ],
  links,
};
