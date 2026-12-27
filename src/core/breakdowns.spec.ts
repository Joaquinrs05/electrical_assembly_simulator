import { describe, expect, it } from 'vitest';
import {
  breakdownApplies,
  breakdownCandidates,
  isBreakdownAt,
  parseBreakdownSession,
  pickBreakdown,
  serializeBreakdownSession,
  type Breakdown,
} from './breakdowns';
import { simulate, unplug } from './simulator';
import { circuit, device, isLit, powered, press } from './test-circuits';
import type { Assembly } from './types';

/** S1 (NO) lights H1 at 24 V: wires w5 V1:+V1 → S1:13, w6 S1:14 → H1:X1, w7 H1:X2 → V1:−V1. */
const PILOT: Assembly = circuit(
  [device('S1', 'np9-green'), device('H1', 'nd9')],
  ['V1:+V1', 'S1:13'],
  ['S1:14', 'H1:X1'],
  ['H1:X2', 'V1:-V1'],
);

/** Whether H1 lights with these breakdowns, S1 held down or left alone. */
function lit(breakdowns: readonly Breakdown[], s1: 'held' | 'left'): boolean {
  const on = { ...powered(PILOT), breakdowns };
  const state = s1 === 'held' ? press(PILOT, on, 'S1', 'button') : on;
  return isLit(simulate(PILOT, state), 'H1', 'X1-X2');
}

describe('breakdowns in the simulation', () => {
  it('works as usual with no breakdown', () => {
    expect(lit([], 'held')).toBe(true);
    expect(lit([], 'left')).toBe(false);
  });

  it('cuts a wire inside its insulation', () => {
    expect(lit([{ kind: 'open-wire', wire: 'w6' }], 'held')).toBe(false);
  });

  it('leaves a lamp or a coil open, so it never works nor burns', () => {
    expect(lit([{ kind: 'open-load', device: 'H1', load: 'X1-X2' }], 'held')).toBe(false);
  });

  it('keeps a contact from closing, or welds it closed', () => {
    const link = ['14', '13'] as const;
    expect(lit([{ kind: 'contact-open', device: 'S1', link }], 'held')).toBe(false);
    expect(lit([{ kind: 'contact-welded', device: 'S1', link }], 'left')).toBe(true);
  });

  it('stays in the state while the panel is unplugged and plugged in again', () => {
    const state = { ...powered(PILOT), breakdowns: [{ kind: 'open-wire', wire: 'w6' } as const] };
    expect(simulate(PILOT, unplug(state)).state.breakdowns).toEqual(state.breakdowns);
  });
});

describe('breakdownCandidates', () => {
  const candidates = breakdownCandidates(PILOT);

  it('offers every wire, but not the earth', () => {
    const withEarth = circuit([device('H1', 'nd9')], ['V1:PE', 'H1:X1']);
    expect(candidates).toContainEqual({ kind: 'open-wire', wire: 'w6' });
    expect(breakdownCandidates(withEarth)).not.toContainEqual({ kind: 'open-wire', wire: 'w5' });
  });

  it('leaves out the wires with another path beside them, as cutting one shows nothing', () => {
    const doubled = circuit([], ['Q1:2', 'V1:L'], ['Q1:2', 'V1:L']);
    const cut = breakdownCandidates(doubled).flatMap((item) =>
      item.kind === 'open-wire' ? [item.wire] : [],
    );
    expect(doubled.wires).toHaveLength(6);
    expect(cut).toEqual(['w1', 'w2', 'w4']);
  });

  it('offers the loads and the switched contacts that are wired, and nothing unwired', () => {
    expect(candidates).toContainEqual({ kind: 'open-load', device: 'H1', load: 'X1-X2' });
    expect(candidates).toContainEqual({ kind: 'contact-open', device: 'S1', link: ['13', '14'] });
    expect(candidates).toContainEqual({ kind: 'contact-welded', device: 'S1', link: ['13', '14'] });
    expect(candidates).not.toContainEqual({ kind: 'open-load', device: 'S1', load: 'X1-X2' });
    expect(candidates).not.toContainEqual({ kind: 'open-load', device: 'H1', load: 'X3-X4' });
  });

  it('offers an NC contact that does not make, but never a joint that is always there', () => {
    const red = circuit([device('S0', 'np9-red')], ['V1:+V1', 'S0:11'], ['S0:12', 'V1:-V2']);
    const found = breakdownCandidates(red);
    expect(found).toContainEqual({ kind: 'contact-open', device: 'S0', link: ['11', '12'] });
    expect(found).not.toContainEqual({ kind: 'contact-welded', device: 'S0', link: ['11', '12'] });
    expect(found.some((item) => 'device' in item && item.device === 'V1')).toBe(false);
  });
});

describe('pickBreakdown', () => {
  it('chooses the same breakdown for the same seed, and others for other seeds', () => {
    expect(pickBreakdown(PILOT, 7)).toEqual(pickBreakdown(PILOT, 7));
    const seen = new Set(
      Array.from({ length: 40 }, (_, seed) => JSON.stringify(pickBreakdown(PILOT, seed))),
    );
    expect(seen.size).toBeGreaterThan(5);
  });

  it('has nothing to break on an empty panel', () => {
    expect(pickBreakdown(circuit([]), 3)).not.toBeNull();
    expect(pickBreakdown({ devices: [], wires: [], jumpers: [] }, 3)).toBeNull();
  });
});

describe('finding a breakdown', () => {
  const wire: Breakdown = { kind: 'open-wire', wire: 'w6' };
  const lamp: Breakdown = { kind: 'open-load', device: 'H1', load: 'X1-X2' };

  it('is found on its wire, or on its device', () => {
    expect(isBreakdownAt(wire, { kind: 'wire', id: 'w6' })).toBe(true);
    expect(isBreakdownAt(wire, { kind: 'wire', id: 'w5' })).toBe(false);
    expect(isBreakdownAt(wire, { kind: 'device', id: 'H1' })).toBe(false);
    expect(isBreakdownAt(lamp, { kind: 'device', id: 'H1' })).toBe(true);
    expect(isBreakdownAt(lamp, { kind: 'wire', id: 'w6' })).toBe(false);
  });

  it('stops applying when its wire or device leaves the panel', () => {
    expect(breakdownApplies(PILOT, wire)).toBe(true);
    expect(breakdownApplies(PILOT, lamp)).toBe(true);
    const rewired = { ...PILOT, wires: PILOT.wires.filter((item) => item.id !== 'w6') };
    expect(breakdownApplies(rewired, wire)).toBe(false);
    const emptied = { ...PILOT, devices: PILOT.devices.filter((item) => item.id !== 'H1') };
    expect(breakdownApplies(emptied, lamp)).toBe(false);
  });
});

describe('breakdown sessions', () => {
  it('are saved with a version and read back', () => {
    const session = {
      breakdown: { kind: 'contact-open', device: 'S1', link: ['13', '14'] } as const,
      measurements: 4,
      attempts: 1,
    };
    const text = serializeBreakdownSession(session);
    expect(JSON.parse(text)).toMatchObject({ version: 1 });
    expect(parseBreakdownSession(text)).toEqual(session);
  });

  it('refuses what is not a session', () => {
    expect(parseBreakdownSession('nope')).toBeNull();
    expect(parseBreakdownSession('{"version":2}')).toBeNull();
    const bad = { version: 1, breakdown: { kind: 'open-wire' }, measurements: 0, attempts: 0 };
    expect(parseBreakdownSession(JSON.stringify(bad))).toBeNull();
    const negative = {
      version: 1,
      breakdown: { kind: 'open-wire', wire: 'w1' },
      measurements: -1,
      attempts: 0,
    };
    expect(parseBreakdownSession(JSON.stringify(negative))).toBeNull();
    const flat = { version: 1, breakdown: 'w1', measurements: 0, attempts: 0 };
    expect(parseBreakdownSession(JSON.stringify(flat))).toBeNull();
    const link = { kind: 'contact-open', device: 'S1', link: ['13'] };
    const short = { version: 1, breakdown: link, measurements: 0, attempts: 0 };
    expect(parseBreakdownSession(JSON.stringify(short))).toBeNull();
    const odd = { version: 1, breakdown: { kind: 'melted' }, measurements: 0, attempts: 0 };
    expect(parseBreakdownSession(JSON.stringify(odd))).toBeNull();
  });
});
