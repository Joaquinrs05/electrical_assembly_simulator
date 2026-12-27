/**
 * A LOGO program that counts fast pulses, for specs: a generator of 0.1 s on and 0.1 s off
 * clocks two counters. Q1 comes on with the 10th pulse and Q2 with the 11th. Only the specs use
 * this module.
 */
import type { LogoProgram } from '../../../core';
import { block } from '../../../core/logo/test-logo';

export const PULSE_COUNTER: LogoProgram = {
  blocks: [
    block('B001', 'hi'),
    block('B002', 'pulse-generator', ['B001'], { onS: 0.1, offS: 0.1 }),
    block('B003', 'counter', [null, 'B002'], { on: 10, off: 10 }),
    block('B004', 'output', ['B003'], { number: 1 }),
    block('B005', 'counter', [null, 'B002'], { on: 11, off: 11 }),
    block('B006', 'output', ['B005'], { number: 2 }),
  ],
};
