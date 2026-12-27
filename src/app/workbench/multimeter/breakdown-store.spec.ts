import { CLASS_PANEL, type Breakdown, type BreakdownGuess } from '../../../core';
import { BREAKDOWN_KEY } from './breakdown-store';
import { at, buildPilotCircuit, setup, MemoryStorage } from './test-panel';
import { TestBed } from '@angular/core/testing';

/** Where the fault is. */
function rightGuess(breakdown: Breakdown): BreakdownGuess {
  return breakdown.kind === 'open-wire'
    ? { kind: 'wire', id: breakdown.wire }
    : { kind: 'device', id: breakdown.device };
}

/** Somewhere the fault is not. */
function wrongGuess(breakdown: Breakdown): BreakdownGuess {
  return breakdown.kind === 'open-wire' ? { kind: 'device', id: 'd4' } : { kind: 'wire', id: 'x' };
}

describe('BreakdownStore', () => {
  it('says there is nothing to break on an empty panel', () => {
    const { assembly, breakdowns } = setup();
    breakdowns.start(1);
    expect(breakdowns.session()).toBeNull();
    expect(assembly.notice()?.tone).toBe('error');
  });

  it('hides a fault, counts guesses and measurements, and ends when it is found', () => {
    const { assembly, meter, breakdowns, simulation } = setup();
    buildPilotCircuit(assembly);
    breakdowns.start(5);
    const session = breakdowns.session();
    if (session === null) {
      throw new Error('Expected a breakdown');
    }
    expect(simulation.simulation().state.breakdowns).toEqual([session.breakdown]);
    meter.toggle();
    meter.probe(at('d2:+V1'));
    meter.probe(at('d2:-V1'));
    expect(breakdowns.session()?.measurements).toBe(1);
    breakdowns.guessing.set(true);
    breakdowns.guess(wrongGuess(session.breakdown));
    expect(breakdowns.guessing()).toBe(false);
    expect(breakdowns.session()?.attempts).toBe(1);
    expect(assembly.notice()?.text).toBe('Ahí no está la avería. Sigue midiendo.');
    breakdowns.guess(rightGuess(session.breakdown));
    expect(breakdowns.session()).toBeNull();
    expect(assembly.notice()?.text).toMatch(
      /^¡Encontrada! Era .+\. Te ha llevado 1 medida y 2 intentos\.$/,
    );
    expect(simulation.simulation().state.breakdowns).toEqual([]);
  });

  it('keeps the hunt in this browser and finds it again', () => {
    const storage = new MemoryStorage();
    const first = setup(storage);
    buildPilotCircuit(first.assembly);
    first.breakdowns.start(9);
    const session = first.breakdowns.session();
    expect(storage.getItem(BREAKDOWN_KEY)).toContain('"version":1');
    TestBed.resetTestingModule();
    const again = setup(storage);
    expect(again.breakdowns.session()).toEqual(session);
    expect(again.simulation.simulation().state.breakdowns).toEqual([session?.breakdown]);
  });

  it('tells where the fault was when the user gives up', () => {
    const { assembly, breakdowns } = setup();
    buildPilotCircuit(assembly);
    breakdowns.start(3);
    breakdowns.giveUp();
    expect(breakdowns.session()).toBeNull();
    expect(assembly.notice()?.text).toMatch(
      /^La avería era (el cable|la lámpara|la bobina|el contacto)/,
    );
  });

  it('ends when the faulty wire leaves the panel', () => {
    const { assembly, breakdowns } = setup();
    buildPilotCircuit(assembly);
    let seed = 0;
    breakdowns.start(seed);
    while (breakdowns.session()?.breakdown.kind !== 'open-wire') {
      seed += 1;
      breakdowns.start(seed);
    }
    const breakdown = breakdowns.session()?.breakdown;
    assembly.select({ kind: 'wire', id: breakdown?.kind === 'open-wire' ? breakdown.wire : '' });
    assembly.deleteSelected();
    expect(breakdowns.session()).toBeNull();
  });

  it('is repaired by running a new wire in place of the broken one', () => {
    const { assembly, breakdowns, simulation } = setup();
    assembly.startPlacing('mcb-2p');
    assembly.placeAt({ x: 80, y: CLASS_PANEL.rails[0]?.y ?? Number.NaN });
    assembly.pickTerminal(at('feed:L'));
    assembly.pickTerminal(at('d1:1'));
    breakdowns.start(1);
    expect(breakdowns.session()?.breakdown).toEqual({ kind: 'open-wire', wire: 'w1' });
    assembly.select({ kind: 'wire', id: 'w1' });
    assembly.deleteSelected();
    expect(breakdowns.session()).toBeNull();
    expect(assembly.notice()?.text).toBe(
      'La avería estaba en lo que acabas de quitar: ya no está en el panel.',
    );
    assembly.pickTerminal(at('feed:L'));
    assembly.pickTerminal(at('d1:1'));
    expect(breakdowns.session()).toBeNull();
    expect(simulation.simulation().state.breakdowns).toEqual([]);
  });

  it("forgets the hunt when another panel takes this one's place", () => {
    const { assembly, breakdowns } = setup();
    buildPilotCircuit(assembly);
    const file = assembly.exportJson();
    breakdowns.start(3);
    assembly.importJson(file);
    expect(breakdowns.session()).toBeNull();
  });
});
