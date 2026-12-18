import { describe, expect, it } from 'vitest';
import { measure } from './multimeter';
import { INITIAL_SIM, simulate } from './simulator';
import { circuit, device, powered, press, ref } from './test-circuits';
import type { SimState } from './sim-state';
import type { Assembly } from './types';

/** S1 (NO) lights H1 at 24 V: wires w5 V1:+V1 → S1:13, w6 S1:14 → H1:X1, w7 H1:X2 → V1:−V1. */
const PILOT: Assembly = circuit(
  [device('S1', 'np9-green'), device('H1', 'nd9-24v')],
  ['V1:+V1', 'S1:13'],
  ['S1:14', 'H1:X1'],
  ['H1:X2', 'V1:-V1'],
);

function read(state: SimState, red: string, black: string, mode: 'volts' | 'continuity') {
  return measure(PILOT, simulate(PILOT, state), { red: ref(red), black: ref(black) }, mode);
}

describe('measure: volts', () => {
  const on = powered(PILOT);

  it('reads 230 V AC between line and neutral, either way round', () => {
    expect(read(on, 'Q1:2', 'Q1:4', 'volts')).toEqual({ kind: 'volts', volts: 230, ac: true });
    expect(read(on, 'Q1:4', 'Q1:2', 'volts')).toEqual({ kind: 'volts', volts: 230, ac: true });
  });

  it('reads 24 V DC with its sign, as a real meter does', () => {
    expect(read(on, 'V1:+V1', 'V1:-V1', 'volts')).toEqual({ kind: 'volts', volts: 24, ac: false });
    expect(read(on, 'V1:-V1', 'V1:+V1', 'volts')).toEqual({
      kind: 'volts',
      volts: -24,
      ac: false,
    });
  });

  it('reads 0 V on one net, on a dead net and with the panel unplugged', () => {
    expect(read(on, 'V1:+V1', 'S1:13', 'volts')).toEqual({ kind: 'volts', volts: 0, ac: false });
    expect(read(on, 'S1:14', 'V1:-V1', 'volts')).toEqual({ kind: 'volts', volts: 0, ac: false });
    expect(read(INITIAL_SIM, 'Q1:2', 'Q1:4', 'volts')).toEqual({
      kind: 'volts',
      volts: 0,
      ac: false,
    });
  });

  it('finds where a wire is cut: the voltage stops at the break', () => {
    const held = { ...press(PILOT, on, 'S1', 'button'), breakdowns: [] };
    expect(read(held, 'H1:X1', 'V1:-V1', 'volts')).toMatchObject({ volts: 24 });
    const cut = { ...held, breakdowns: [{ kind: 'open-wire', wire: 'w6' } as const] };
    expect(read(cut, 'S1:14', 'V1:-V1', 'volts')).toMatchObject({ volts: 24 });
    expect(read(cut, 'H1:X1', 'V1:-V1', 'volts')).toMatchObject({ volts: 0 });
  });
});

describe('measure: continuity', () => {
  it('will not measure with the panel plugged in', () => {
    expect(read(powered(PILOT), 'S1:13', 'S1:14', 'continuity')).toEqual({ kind: 'live' });
  });

  it('beeps across a wire or a closed contact, and reads open across an open one', () => {
    expect(read(INITIAL_SIM, 'V1:+V1', 'S1:13', 'continuity')).toEqual({
      kind: 'continuity',
      result: 'closed',
    });
    expect(read(INITIAL_SIM, 'S1:13', 'S1:14', 'continuity')).toEqual({
      kind: 'continuity',
      result: 'open',
    });
    const held = press(PILOT, INITIAL_SIM, 'S1', 'button');
    expect(read(held, 'S1:13', 'S1:14', 'continuity')).toMatchObject({ result: 'closed' });
  });

  it('reads the resistance of a lamp or a coil, unless it is open or burnt', () => {
    expect(read(INITIAL_SIM, 'S1:14', 'V1:-V1', 'continuity')).toMatchObject({ result: 'load' });
    const open = {
      ...INITIAL_SIM,
      breakdowns: [{ kind: 'open-load', device: 'H1', load: 'X1-X2' } as const],
    };
    expect(read(open, 'H1:X1', 'H1:X2', 'continuity')).toMatchObject({ result: 'open' });
    const burnt: SimState = {
      ...INITIAL_SIM,
      devices: { H1: { ...emptyDevice(), burnt: ['X1-X2'] } },
    };
    expect(read(burnt, 'H1:X1', 'H1:X2', 'continuity')).toMatchObject({ result: 'open' });
  });

  it('reads open on a terminal the panel does not have', () => {
    expect(read(INITIAL_SIM, 'S9:13', 'S1:14', 'continuity')).toMatchObject({ result: 'open' });
  });

  it('finds a cut wire: no continuity from end to end', () => {
    const cut = { ...INITIAL_SIM, breakdowns: [{ kind: 'open-wire', wire: 'w5' } as const] };
    expect(read(cut, 'V1:+V1', 'S1:13', 'continuity')).toMatchObject({ result: 'open' });
  });
});

function emptyDevice() {
  return {
    actuated: [],
    tripped: false,
    burnt: [],
    energized: [],
    sinceS: Number.POSITIVE_INFINITY,
    previous: [],
  };
}
