import type { DeviceState, Link, TimerDef, TimerMode } from '../electrical';
import type { DeviceSettings } from '../types';
import { modularTerminals, type DeviceDef } from './device-def';

const SIZE = { width: 18, height: 86 };
const COIL = 'A1-A2';
const SWITCHED: readonly Link[] = [['15', '18']];
const AT_REST: readonly Link[] = [['15', '16']];

/** Default delay of a timer relay, as in the class exercises. */
export const DEFAULT_DELAY_S = 3;

/**
 * Whether a timer's contacts are switched. On-delay: once the coil has been energized for the
 * delay. Off-delay: while the coil is energized, and for the delay after it is released.
 */
export function timerSwitched(timer: TimerDef, state: DeviceState, delayS: number): boolean {
  const energized = state.energized.includes(timer.coil);
  return timer.mode === 'on-delay'
    ? energized && state.sinceS >= delayS
    : energized || state.sinceS < delayS;
}

/** The delay set on a timer, or its default. */
export function delayOf(timer: TimerDef, settings: DeviceSettings | undefined): number {
  return settings?.delayS ?? timer.defaultDelayS;
}

function timerRelay(mode: TimerMode, name: string): DeviceDef {
  const timer: TimerDef = { mode, coil: COIL, defaultDelayS: DEFAULT_DELAY_S };
  return {
    type: mode === 'on-delay' ? 'timer-on' : 'timer-off',
    name,
    model: 'WENGART TBT7-A1, multifunción, 12-240 V AC/DC, 1 conmutado',
    labelPrefix: 'KT',
    mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
    ...SIZE,
    terminals: modularTerminals(SIZE, ['A1', 'S', 'A2'], ['15', '16', '18']),
    numbering: {
      source:
        'Photo of the class timer, WENGART TBT7-A1: A1, S, A2 above; changeover 15 (common), 16 (NC), 18 (NO) below. S is the control input of some of its functions and is not simulated yet.',
      verified: true,
    },
    loads: [{ id: COIL, kind: 'coil', a: 'A1', b: 'A2', ratedV: 240, minV: 12 }],
    links: (state, settings) =>
      timerSwitched(timer, state, delayOf(timer, settings)) ? SWITCHED : AT_REST,
    timer,
  };
}

/** On-delay timer relay: switches T s after its coil is energized. */
export const TIMER_ON_DELAY = timerRelay('on-delay', 'Temporizador a la conexión');

/** Off-delay timer relay: switches at once and comes back T s after its coil is released. */
export const TIMER_OFF_DELAY = timerRelay('off-delay', 'Temporizador a la desconexión');
