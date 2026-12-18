import type { DeviceType } from '../types';

/** What a place on a class device can take from a schematic. */
export type SlotKind =
  | 'line'
  | 'neutral'
  | 'pole'
  | 'power-supply'
  | 'coil'
  | 'trigger'
  | 'changeover'
  | 'no'
  | 'nc'
  | 'button-no'
  | 'button-nc'
  | 'lamp'
  | 'sensor-2w'
  | 'sensor-3w'
  | 'logo-cpu'
  | 'logo-output';

/**
 * One place of a class device where a part of the schematic can go. Terminals keep a fixed order:
 * a coil A1 A2; a timer's control input S A2, and A1 for its supply; a changeover its common, its
 * NC and its NO; a power supply L N +V −V; a three-wire sensor + − output; the rest their two ends.
 */
export interface Slot {
  readonly kind: SlotKind;
  readonly terminals: readonly string[];
  /** The load it lights or pulls in, for lamps and coils. */
  readonly load?: string;
  readonly ratedV?: number;
  /** What the user operates on it, for buttons and sensors. */
  readonly actuator?: string;
  /** A timer relay's changeover, which switches with the delay. */
  readonly timed?: boolean;
  /** A LOGO's relay output: Q1, Q2… */
  readonly output?: string;
}

function changeover(common: string, nc: string, no: string): Slot {
  return { kind: 'changeover', terminals: [common, nc, no] };
}

function coil(a: string, b: string, ratedV: number): Slot {
  return { kind: 'coil', terminals: [a, b], load: `${a}-${b}`, ratedV };
}

function lamp(a: string, b: string, ratedV: number): Slot {
  return { kind: 'lamp', terminals: [a, b], load: `${a}-${b}`, ratedV };
}

/** The timer: powered on A1-A2 when on-delay, started on S when off-delay; one timed changeover. */
const TIMER: readonly Slot[] = [
  coil('A1', 'A2', 240),
  { kind: 'trigger', terminals: ['S', 'A2', 'A1'], load: 'S-A2', ratedV: 240 },
  { ...changeover('15', '16', '18'), timed: true },
];

/**
 * A LOGO: its CPU (the two supply terminals, then I1-I8) and each relay output, which takes only
 * the output of the same number.
 */
function logoSlots(plus: string, minus: string): Slot[] {
  const inputs = Array.from({ length: 8 }, (_, index) => `I${String(index + 1)}`);
  const outputs = Array.from({ length: 4 }, (_, index): Slot => {
    const q = `Q${String(index + 1)}`;
    return { kind: 'logo-output', terminals: [`${q}.1`, `${q}.2`], output: q };
  });
  return [{ kind: 'logo-cpu', terminals: [plus, minus, ...inputs] }, ...outputs];
}

/** The slots of each class device, as their terminals are numbered in the catalog. */
const SLOTS: Readonly<Record<DeviceType, readonly Slot[]>> = {
  'mains-feed': [
    { kind: 'line', terminals: ['L'] },
    { kind: 'neutral', terminals: ['N'] },
  ],
  'mcb-2p': [
    { kind: 'pole', terminals: ['1', '2'] },
    { kind: 'pole', terminals: ['3', '4'] },
  ],
  'psu-24v': [{ kind: 'power-supply', terminals: ['L', 'N', '+V1', '-V1'] }],
  'terminal-block': [],
  'terminal-block-pe': [],
  'relay-2co': [coil('13', '14', 24), changeover('9', '1', '5'), changeover('12', '4', '8')],
  'relay-3co': [
    coil('A1', 'A2', 24),
    changeover('11', '12', '14'),
    changeover('21', '22', '24'),
    changeover('31', '32', '34'),
  ],
  contactor: [
    coil('A1', 'A2', 230),
    { kind: 'no', terminals: ['1', '2'] },
    { kind: 'no', terminals: ['3', '4'] },
    { kind: 'no', terminals: ['5', '6'] },
    { kind: 'no', terminals: ['13', '14'] },
    { kind: 'nc', terminals: ['21', '22'] },
  ],
  timer: TIMER,
  'np9-green': [
    { kind: 'button-no', terminals: ['13', '14'], actuator: 'button' },
    lamp('X1', 'X2', 24),
  ],
  'np9-red': [
    { kind: 'button-nc', terminals: ['11', '12'], actuator: 'button' },
    lamp('X1', 'X2', 24),
  ],
  'selector-2p': [{ kind: 'button-no', terminals: ['13', '14'], actuator: 'turn' }],
  'selector-key': [{ kind: 'button-no', terminals: ['13', '14'], actuator: 'turn' }],
  'selector-3p': [
    { kind: 'button-no', terminals: ['13', '14'], actuator: 'left' },
    { kind: 'button-no', terminals: ['23', '24'], actuator: 'right' },
  ],
  'limit-switch': [
    { kind: 'button-no', terminals: ['13', '14'], actuator: 'lever' },
    { kind: 'button-nc', terminals: ['21', '22'], actuator: 'lever' },
  ],
  'push-button-station': [
    { kind: 'button-nc', terminals: ['11', '12'], actuator: 'stop' },
    { kind: 'button-no', terminals: ['23', '24'], actuator: 'start' },
    { kind: 'button-nc', terminals: ['31', '32'], actuator: 'emergency' },
  ],
  'nd9-24v': [lamp('X1', 'X2', 24), lamp('X3', 'X4', 24)],
  'nd9-230v': [lamp('X1', 'X2', 230), lamp('X3', 'X4', 230)],
  'jd9-230v': [lamp('X1', 'X2', 230)],
  'sensor-2w': [{ kind: 'sensor-2w', terminals: ['BN', 'BU'], actuator: 'target' }],
  'sensor-3w': [{ kind: 'sensor-3w', terminals: ['BN', 'BU', 'BK'], actuator: 'target' }],
  'logo-230rce': logoSlots('L1', 'N'),
  'logo-12-24rce': logoSlots('L+', 'M'),
};

/** The slots of a class device. */
export function slotsOf(type: DeviceType): readonly Slot[] {
  return SLOTS[type];
}
