import type { Link } from '../electrical';
import { modularTerminals, type DeviceDef } from './device-def';

/** As wide and tall as the NP9 push buttons, which modular selectors match. */
const SIZE = { width: 18, height: 82 };
const ONE_CONTACT: readonly Link[] = [['13', '14']];
const LEFT: readonly Link[] = [['13', '14']];
const RIGHT: readonly Link[] = [['23', '24']];

/**
 * Two-position selector (0-I): turned to I it closes its NO contact, and it stays there until it is
 * turned back. No class selector has been seen yet, so its numbering is the usual one.
 */
export const SELECTOR_2P: DeviceDef = {
  type: 'selector-2p',
  name: 'Selector 2 posiciones (0-I)',
  model: 'Selector modular 0-I, 1 NA (genérico)',
  labelPrefix: 'S',
  mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
  ...SIZE,
  terminals: modularTerminals(SIZE, ['13'], ['14']),
  numbering: {
    source: 'Usual numbering of a selector contact block (NO 13-14); no class selector seen yet.',
    verified: false,
  },
  actuators: [{ id: 'turn', kind: 'toggle', name: 'Selector' }],
  links: (state) => (state.actuated.includes('turn') ? ONE_CONTACT : []),
};

/** The same selector, turned with a key. */
export const SELECTOR_KEY: DeviceDef = {
  ...SELECTOR_2P,
  type: 'selector-key',
  name: 'Selector de llave (0-I)',
  model: 'Selector modular de llave 0-I, 1 NA (genérico)',
  actuators: [{ id: 'turn', kind: 'toggle', name: 'Llave' }],
};

/**
 * Three-position selector (I-0-II): to the left it closes 13-14, to the right 23-24, and in the
 * middle neither. It stays where it is turned; turning it to a side it is already on brings it to 0.
 */
export const SELECTOR_3P: DeviceDef = {
  type: 'selector-3p',
  name: 'Selector 3 posiciones (I-0-II)',
  model: 'Selector modular I-0-II, 2 NA (genérico)',
  labelPrefix: 'S',
  mounting: { kind: 'rail', railOffset: SIZE.height / 2 },
  ...SIZE,
  terminals: modularTerminals(SIZE, ['13', '23'], ['14', '24']),
  numbering: {
    source:
      'Usual numbering of a selector with two contact blocks (NO 13-14 and 23-24); no class selector seen yet.',
    verified: false,
  },
  actuators: [
    { id: 'left', kind: 'toggle', name: 'Posición I', group: 'position' },
    { id: 'right', kind: 'toggle', name: 'Posición II', group: 'position' },
  ],
  links: (state) => [
    ...(state.actuated.includes('left') ? LEFT : []),
    ...(state.actuated.includes('right') ? RIGHT : []),
  ],
};
