import { describe, expect, it } from 'vitest';
import { PARTS_BIN, deviceDef } from './catalog';
import { slotsOf } from './checker/slots';
import { simulate } from './simulator';
import { circuit, device, isLit, powered, press, release } from './test-circuits';
import type { Assembly } from './types';

/** H1 lights through the given contact of S1, from +24 V. */
function pilotThrough(type: Parameters<typeof device>[1], from: string, to: string): Assembly {
  return circuit(
    [device('S1', type), device('H1', 'nd9-24v')],
    ['V1:+V1', `S1:${from}`],
    [`S1:${to}`, 'H1:X1'],
    ['H1:X2', 'V1:-V1'],
  );
}

const lit = (assembly: Assembly, state: ReturnType<typeof powered>): boolean =>
  isLit(simulate(assembly, state), 'H1', 'X1-X2');

describe('selector switches', () => {
  it('a two-position selector stays where it is turned', () => {
    for (const type of ['selector-2p', 'selector-key'] as const) {
      const panel = pilotThrough(type, '13', '14');
      const on = powered(panel);
      expect(lit(panel, on)).toBe(false);
      const turned = release(panel, press(panel, on, 'S1', 'turn'), 'S1', 'turn');
      expect(lit(panel, turned)).toBe(true);
      expect(lit(panel, press(panel, turned, 'S1', 'turn'))).toBe(false);
    }
  });

  it('a three-position selector closes one side at a time, with 0 in the middle', () => {
    const left = pilotThrough('selector-3p', '13', '14');
    const right = pilotThrough('selector-3p', '23', '24');
    const atLeft = press(left, powered(left), 'S1', 'left');
    expect(lit(left, atLeft)).toBe(true);
    const atRight = press(left, atLeft, 'S1', 'right');
    expect(atRight.devices['S1']?.actuated).toEqual(['right']);
    expect(lit(left, atRight)).toBe(false);
    expect(lit(right, press(right, powered(right), 'S1', 'right'))).toBe(true);
    expect(lit(right, press(right, atRight, 'S1', 'right'))).toBe(false);
  });
});

describe('limit switch', () => {
  it('closes its NO contact and opens its NC contact while its lever is held down', () => {
    const no = pilotThrough('limit-switch', '13', '14');
    const nc = pilotThrough('limit-switch', '21', '22');
    expect(lit(no, powered(no))).toBe(false);
    expect(lit(nc, powered(nc))).toBe(true);
    expect(lit(no, press(no, powered(no), 'S1', 'lever'))).toBe(true);
    expect(lit(nc, press(nc, powered(nc), 'S1', 'lever'))).toBe(false);
    const letGo = release(no, press(no, powered(no), 'S1', 'lever'), 'S1', 'lever');
    expect(lit(no, letGo)).toBe(false);
  });
});

describe('the new devices in the catalog', () => {
  it('are in the parts bin, unverified until the class devices are seen', () => {
    for (const type of ['selector-2p', 'selector-3p', 'selector-key', 'limit-switch'] as const) {
      expect(PARTS_BIN).toContain(type);
      expect(deviceDef(type).numbering.verified).toBe(false);
    }
  });

  it('offer their contacts to the checker as buttons that are operated', () => {
    expect(slotsOf('selector-3p').map((slot) => [slot.kind, slot.actuator])).toEqual([
      ['button-no', 'left'],
      ['button-no', 'right'],
    ]);
    expect(slotsOf('limit-switch').map((slot) => [slot.kind, slot.terminals.join('-')])).toEqual([
      ['button-no', '13-14'],
      ['button-nc', '21-22'],
    ]);
  });
});
