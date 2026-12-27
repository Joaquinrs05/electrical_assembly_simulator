import type { DeviceState, Link, TimerDef, TimerMode } from '../electrical';
import type { DeviceSettings } from '../types';
import { modularTerminals, type DeviceDef } from './device-def';

const SIZE = { width: 18, height: 86 };
const SWITCHED: readonly Link[] = [['15', '18']];
const AT_REST: readonly Link[] = [['15', '16']];

/** Many small steps of time add up to a hair less than the delay they make. */
const ROUNDING_S = 1e-9;

/** Default delay of a timer relay, as in the class exercises. */
export const DEFAULT_DELAY_S = 3;

const TIMER: TimerDef = {
  supply: 'A1-A2',
  trigger: 'S-A2',
  defaultMode: 'on-delay',
  defaultDelayS: DEFAULT_DELAY_S,
};

/** The delay set on a timer, or its default. */
export function delayOf(timer: TimerDef, settings: DeviceSettings | undefined): number {
  return settings?.delayS ?? timer.defaultDelayS;
}

/** The function the timer's dial is set to, or its default. */
export function modeOf(timer: TimerDef, settings: DeviceSettings | undefined): TimerMode {
  return settings?.mode ?? timer.defaultMode;
}

/**
 * Whether a timer's contacts are switched. On-delay: once it has been powered on A1-A2 for the
 * delay. Off-delay: while it is powered, from the moment S gets a signal until the delay after the
 * signal goes; a timer just powered, with no signal before, stays at rest.
 */
export function timerSwitched(
  timer: TimerDef,
  state: DeviceState,
  settings: DeviceSettings | undefined,
): boolean {
  const powered = state.energized.includes(timer.supply);
  const delayS = delayOf(timer, settings);
  if (modeOf(timer, settings) === 'on-delay') {
    return powered && state.sinceS >= delayS - ROUNDING_S;
  }
  const signal = state.energized.includes(timer.trigger);
  const fading = state.sinceS < delayS - ROUNDING_S && state.previous.includes(timer.trigger);
  return powered && (signal || fading);
}

/**
 * The multifunction timer relay of the class panel. Its dial sets the function: on-delay, started
 * by powering A1-A2, or off-delay, powered for good and started by a signal on S. It takes any
 * supply from 12 to 240 V, AC or DC.
 */
export const TIMER_RELAY: DeviceDef = {
  type: 'timer',
  name: 'Relé temporizado multifunción',
  model: 'WENGART TBT7-A1, 12-240 V AC/DC, 1 conmutado',
  labelPrefix: 'KT',
  mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
  ...SIZE,
  terminals: modularTerminals(SIZE, ['A1', 'S', 'A2'], ['15', '16', '18']),
  numbering: {
    source:
      'Photo of the class timer, WENGART TBT7-A1: A1, S, A2 above; changeover 15 (common), 16 (NC), 18 (NO) below. In class the on-delay is started on A1 and the off-delay on S.',
    verified: true,
  },
  loads: [
    { id: TIMER.supply, kind: 'coil', a: 'A1', b: 'A2', ratedV: 240, minV: 12 },
    { id: TIMER.trigger, kind: 'electronics', a: 'S', b: 'A2', ratedV: 240, minV: 12 },
  ],
  links: (state, settings) => (timerSwitched(TIMER, state, settings) ? SWITCHED : AT_REST),
  timer: TIMER,
};
