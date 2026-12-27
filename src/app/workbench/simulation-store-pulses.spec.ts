import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL } from '../../core';
import { AssemblyStore } from './assembly-store';
import { ASSEMBLY_STORAGE } from './browser-storage';
import { FRAME_SCHEDULER } from './frame-scheduler';
import { PULSE_COUNTER } from './logo-editor/test-pulses';
import { SimulationStore } from './simulation-store';

/** A LOGO 230RCE on the mains, counting pulses, with the panel plugged in. */
function setup(): SimulationStore {
  TestBed.configureTestingModule({
    providers: [
      { provide: ASSEMBLY_STORAGE, useValue: null },
      { provide: FRAME_SCHEDULER, useValue: null },
    ],
  });
  const assembly = TestBed.inject(AssemblyStore);
  assembly.startPlacing('logo-230rce');
  assembly.placeAt({ x: 200, y: CLASS_PANEL.rails[0]?.y ?? Number.NaN });
  for (const [from, to] of [
    ['L', 'L1'],
    ['N', 'N'],
  ] as const) {
    assembly.pickTerminal({ device: 'feed', terminal: from });
    assembly.pickTerminal({ device: 'd1', terminal: to });
  }
  const simulation = TestBed.inject(SimulationStore);
  simulation.loadProgram('d1', PULSE_COUNTER);
  simulation.togglePower();
  return simulation;
}

describe('SimulationStore: a long frame', () => {
  it('still sees every pulse of 0.1 s', () => {
    const simulation = setup();
    simulation.advanceBy(1.9);
    expect(simulation.stateOf('d1').logo?.outputs.slice(0, 2)).toEqual([true, false]);
  });
});
