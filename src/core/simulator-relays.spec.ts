import { describe, expect, it } from 'vitest';
import { INITIAL_SIM, advance, resetSimulation, simulate, type SimState } from './simulator';
import { circuit, device, isEnergized, isLit, powered, press, release } from './test-circuits';
import type { Assembly } from './types';

/** Settles the circuit, then returns the settled state and what it does. */
function settle(assembly: Assembly, state: SimState) {
  const simulation = simulate(assembly, state);
  return { state: simulation.state, simulation };
}

describe('test 4: start-stop with self-holding', () => {
  /** S1 (NO) starts K1, S2 (NC) stops it, and K1 11-14 holds it in; K1 21-24 lights H1. */
  const startStop = circuit(
    [
      device('S1', 'np9-green'),
      device('S2', 'np9-red'),
      device('K1', 'relay-3co'),
      device('H1', 'nd9'),
    ],
    ['V1:+V1', 'S2:11'],
    ['S2:12', 'S1:13'],
    ['S1:14', 'K1:A1'],
    ['K1:A2', 'V1:-V1'],
    ['S2:12', 'K1:11'],
    ['K1:14', 'K1:A1'],
    ['V1:+V2', 'K1:21'],
    ['K1:24', 'H1:X1'],
    ['H1:X2', 'V1:-V2'],
  );

  it('keeps K1 on after S1 is released, and drops it with S2', () => {
    let { state, simulation } = settle(startStop, powered(startStop));
    expect(isEnergized(simulation, 'K1', 'A1-A2')).toBe(false);
    ({ state, simulation } = settle(startStop, press(startStop, state, 'S1', 'button')));
    expect(isEnergized(simulation, 'K1', 'A1-A2')).toBe(true);
    expect(isLit(simulation, 'H1', 'X1-X2')).toBe(true);
    ({ state, simulation } = settle(startStop, release(startStop, state, 'S1', 'button')));
    expect(isEnergized(simulation, 'K1', 'A1-A2')).toBe(true);
    ({ state, simulation } = settle(startStop, press(startStop, state, 'S2', 'button')));
    expect(isEnergized(simulation, 'K1', 'A1-A2')).toBe(false);
    ({ simulation } = settle(startStop, release(startStop, state, 'S2', 'button')));
    expect(isEnergized(simulation, 'K1', 'A1-A2')).toBe(false);
    expect(isLit(simulation, 'H1', 'X1-X2')).toBe(false);
  });
});

describe('test 5: the multifunction timer relay', () => {
  /** On-delay: S1 feeds KT1 through A1, and KT1's 15-18 contact lights H1. */
  function onDelay(delayS?: number): Assembly {
    const settings = delayS === undefined ? undefined : { delayS };
    return circuit(
      [device('S1', 'np9-green'), device('KT1', 'timer', settings), device('H1', 'nd9')],
      ['V1:+V1', 'S1:13'],
      ['S1:14', 'KT1:A1'],
      ['KT1:A2', 'V1:-V1'],
      ['V1:+V2', 'KT1:15'],
      ['KT1:18', 'H1:X1'],
      ['H1:X2', 'V1:-V2'],
    );
  }

  /** Off-delay, as in class: KT1 always powered on A1-A2, and S1 sends the signal to S. */
  const offDelay = circuit(
    [device('S1', 'np9-green'), device('KT1', 'timer', { mode: 'off-delay' }), device('H1', 'nd9')],
    ['V1:+V1', 'S1:13'],
    ['V1:+V1', 'KT1:A1'],
    ['S1:14', 'KT1:S'],
    ['KT1:A2', 'V1:-V1'],
    ['V1:+V2', 'KT1:15'],
    ['KT1:18', 'H1:X1'],
    ['H1:X2', 'V1:-V2'],
  );

  it('switches on-delay, its default function, 3 s after A1 is powered, and drops at once', () => {
    const assembly = onDelay();
    let { state, simulation } = settle(
      assembly,
      press(assembly, powered(assembly), 'S1', 'button'),
    );
    expect(isEnergized(simulation, 'KT1', 'A1-A2')).toBe(true);
    expect(isLit(simulation, 'H1', 'X1-X2')).toBe(false);
    simulation = advance(assembly, state, 2.9);
    state = simulation.state;
    expect(isLit(simulation, 'H1', 'X1-X2')).toBe(false);
    simulation = advance(assembly, state, 0.2);
    state = simulation.state;
    expect(isLit(simulation, 'H1', 'X1-X2')).toBe(true);
    ({ simulation } = settle(assembly, release(assembly, state, 'S1', 'button')));
    expect(isLit(simulation, 'H1', 'X1-X2')).toBe(false);
  });

  it('switches off-delay at once with a signal on S, and back the delay after it goes', () => {
    let { state, simulation } = settle(offDelay, powered(offDelay));
    expect(isEnergized(simulation, 'KT1', 'A1-A2')).toBe(true);
    expect(isLit(simulation, 'H1', 'X1-X2')).toBe(false);
    ({ state, simulation } = settle(offDelay, press(offDelay, state, 'S1', 'button')));
    expect(isLit(simulation, 'H1', 'X1-X2')).toBe(true);
    ({ state, simulation } = settle(offDelay, release(offDelay, state, 'S1', 'button')));
    expect(isLit(simulation, 'H1', 'X1-X2')).toBe(true);
    simulation = advance(offDelay, state, 2.9);
    expect(isLit(simulation, 'H1', 'X1-X2')).toBe(true);
    simulation = advance(offDelay, simulation.state, 0.2);
    expect(isLit(simulation, 'H1', 'X1-X2')).toBe(false);
  });

  it('does nothing off-delay when the signal goes to A1 instead of S', () => {
    const wrong = {
      ...onDelay(),
      devices: onDelay().devices.map((placed) =>
        placed.id === 'KT1' ? { ...placed, settings: { mode: 'off-delay' as const } } : placed,
      ),
    };
    const { state } = settle(wrong, press(wrong, powered(wrong), 'S1', 'button'));
    const released = settle(wrong, release(wrong, state, 'S1', 'button'));
    expect(isLit(released.simulation, 'H1', 'X1-X2')).toBe(false);
    expect(isLit(advance(wrong, released.state, 1), 'H1', 'X1-X2')).toBe(false);
  });

  it('does not switch off-delay just because it is powered', () => {
    expect(isLit(advance(offDelay, powered(offDelay), 10), 'H1', 'X1-X2')).toBe(false);
  });

  it('uses the delay set on the timer', () => {
    const assembly = onDelay(5);
    const { state } = settle(assembly, press(assembly, powered(assembly), 'S1', 'button'));
    expect(isLit(advance(assembly, state, 4.9), 'H1', 'X1-X2')).toBe(false);
    expect(isLit(advance(assembly, state, 5), 'H1', 'X1-X2')).toBe(true);
  });
});

describe('test 6: a relay that cuts its own coil', () => {
  it('warns that the relay chatters', () => {
    const chattering = circuit(
      [device('K1', 'relay-3co')],
      ['V1:+V1', 'K1:11'],
      ['K1:12', 'K1:A1'],
      ['K1:A2', 'V1:-V1'],
    );
    const simulation = simulate(chattering, powered(chattering));
    expect(simulation.events).toContainEqual({ kind: 'chatter', devices: ['K1'] });
  });
});

describe('relays, contactor and sensor', () => {
  it('switches the 8-pin relay from common 9 to NO 5', () => {
    const assembly = circuit(
      [device('S1', 'np9-green'), device('K1', 'relay-2co'), device('H1', 'nd9')],
      ['V1:+V1', 'S1:13'],
      ['S1:14', 'K1:13'],
      ['K1:14', 'V1:-V1'],
      ['V1:+V2', 'K1:9'],
      ['K1:5', 'H1:X1'],
      ['K1:1', 'H1:X3'],
      ['H1:X2', 'V1:-V2'],
      ['H1:X4', 'V1:-V2'],
    );
    const atRest = settle(assembly, powered(assembly));
    expect(isLit(atRest.simulation, 'H1', 'X3-X4')).toBe(true);
    const pulled = settle(assembly, press(assembly, atRest.state, 'S1', 'button'));
    expect(isLit(pulled.simulation, 'H1', 'X1-X2')).toBe(true);
    expect(isLit(pulled.simulation, 'H1', 'X3-X4')).toBe(false);
  });

  it('holds in a 230 V contactor and lights a 230 V pilot through a main contact', () => {
    const assembly = circuit(
      [device('S1', 'np9-green'), device('KM1', 'contactor'), device('H2', 'nd9')],
      ['Q1:2', 'S1:13'],
      ['S1:14', 'KM1:A1'],
      ['KM1:A2', 'Q1:4'],
      ['Q1:2', 'KM1:13'],
      ['KM1:14', 'KM1:A1'],
      ['Q1:2', 'KM1:1'],
      ['KM1:2', 'H2:X1'],
      ['H2:X2', 'Q1:4'],
    );
    const started = settle(assembly, press(assembly, powered(assembly), 'S1', 'button'));
    const held = settle(assembly, release(assembly, started.state, 'S1', 'button'));
    expect(isEnergized(held.simulation, 'KM1', 'A1-A2')).toBe(true);
    expect(isLit(held.simulation, 'H2', 'X1-X2')).toBe(true);
  });

  it('burns out a 24 V relay coil connected to 230 V', () => {
    const assembly = circuit([device('K1', 'relay-2co')], ['Q1:2', 'K1:13'], ['Q1:4', 'K1:14']);
    const simulation = simulate(assembly, powered(assembly));
    expect(simulation.events).toContainEqual({
      kind: 'burnt',
      device: 'K1',
      load: '13-14',
      loadKind: 'coil',
      volts: 230,
      ratedV: 24,
    });
    expect(isEnergized(simulation, 'K1', '13-14')).toBe(false);
  });

  it('keeps a coil burnt after the mistake is fixed, until the simulation is reset', () => {
    const wrong = circuit([device('K1', 'relay-2co')], ['Q1:2', 'K1:13'], ['Q1:4', 'K1:14']);
    const burnt = simulate(wrong, powered(wrong)).state;
    const fixed = circuit([device('K1', 'relay-2co')], ['V1:+V1', 'K1:13'], ['V1:-V1', 'K1:14']);
    expect(isEnergized(simulate(fixed, burnt), 'K1', '13-14')).toBe(false);
    expect(isEnergized(simulate(fixed, powered(fixed)), 'K1', '13-14')).toBe(true);
    expect(resetSimulation()).toEqual(INITIAL_SIM);
  });

  it('lets current through the two-wire sensor while it detects', () => {
    const assembly = circuit(
      [device('B1', 'sensor-2w'), device('H1', 'nd9')],
      ['V1:+V1', 'B1:BN'],
      ['B1:BU', 'H1:X1'],
      ['H1:X2', 'V1:-V1'],
    );
    const idle = settle(assembly, powered(assembly));
    expect(isLit(idle.simulation, 'H1', 'X1-X2')).toBe(false);
    const detecting = settle(assembly, press(assembly, idle.state, 'B1', 'target'));
    expect(isLit(detecting.simulation, 'H1', 'X1-X2')).toBe(true);
  });

  it('switches the three-wire sensor output BK to +24 while it is powered and detects', () => {
    const assembly = circuit(
      [device('B1', 'sensor-3w'), device('H1', 'nd9')],
      ['V1:+V1', 'B1:BN'],
      ['B1:BU', 'V1:-V1'],
      ['B1:BK', 'H1:X1'],
      ['H1:X2', 'V1:-V2'],
    );
    const idle = settle(assembly, powered(assembly));
    expect(isEnergized(idle.simulation, 'B1', 'BN-BU')).toBe(true);
    expect(isLit(idle.simulation, 'H1', 'X1-X2')).toBe(false);
    const detecting = settle(assembly, press(assembly, idle.state, 'B1', 'target'));
    expect(isLit(detecting.simulation, 'H1', 'X1-X2')).toBe(true);
  });

  it('gives no output from a three-wire sensor without its 0 V', () => {
    const assembly = circuit(
      [device('B1', 'sensor-3w'), device('H1', 'nd9')],
      ['V1:+V1', 'B1:BN'],
      ['B1:BK', 'H1:X1'],
      ['H1:X2', 'V1:-V2'],
    );
    const idle = settle(assembly, powered(assembly));
    const detecting = settle(assembly, press(assembly, idle.state, 'B1', 'target'));
    expect(isLit(detecting.simulation, 'H1', 'X1-X2')).toBe(false);
  });
});
