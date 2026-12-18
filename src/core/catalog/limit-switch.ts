import type { Link } from '../electrical';
import type { DeviceDef } from './device-def';

const SIZE = { width: 30, height: 56 };
const PRESSED: readonly Link[] = [['13', '14']];
const AT_REST: readonly Link[] = [['21', '22']];

/**
 * Limit switch with a roller lever, screwed onto the plate like the sensors: while something holds
 * its lever down, its NO contact 13-14 is closed and its NC contact 21-22 open.
 */
export const LIMIT_SWITCH: DeviceDef = {
  type: 'limit-switch',
  name: 'Final de carrera (NA + NC)',
  model: 'Final de carrera de palanca con rodillo, 1 NA + 1 NC (genérico)',
  labelPrefix: 'S',
  mounting: { kind: 'plate' },
  ...SIZE,
  terminals: ['13', '14', '21', '22'].map((id, index) => ({
    id,
    x: 4.5 + index * 7,
    y: SIZE.height - 5,
    side: 'bottom' as const,
  })),
  numbering: {
    source:
      'Usual numbering of a limit switch with one NO (13-14) and one NC (21-22) contact; no class limit switch seen yet.',
    verified: false,
  },
  actuators: [{ id: 'lever', kind: 'momentary', name: 'Palanca' }],
  links: (state) => (state.actuated.includes('lever') ? PRESSED : AT_REST),
};
