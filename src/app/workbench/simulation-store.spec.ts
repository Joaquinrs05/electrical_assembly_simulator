import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL, type Point } from '../../core';
import { ASSEMBLY_STORAGE, AssemblyStore } from './assembly-store';
import { SimulationStore } from './simulation-store';

const RAIL_Y = CLASS_PANEL.rails[0]?.y ?? Number.NaN;

function at(x: number): Point {
  return { x, y: RAIL_Y };
}

function setup(): { assembly: AssemblyStore; simulation: SimulationStore } {
  TestBed.configureTestingModule({ providers: [{ provide: ASSEMBLY_STORAGE, useValue: null }] });
  return { assembly: TestBed.inject(AssemblyStore), simulation: TestBed.inject(SimulationStore) };
}

function wire(assembly: AssemblyStore, from: string, to: string): void {
  const [fromDevice = '', fromTerminal = ''] = from.split(':');
  const [toDevice = '', toTerminal = ''] = to.split(':');
  assembly.pickTerminal({ device: fromDevice, terminal: fromTerminal });
  assembly.pickTerminal({ device: toDevice, terminal: toTerminal });
}

/** Q1 (d1), V1 (d2), S1 (d3) and H1 (d4): the push button lights the red light of H1. */
function buildPilotCircuit(assembly: AssemblyStore): void {
  for (const [type, x] of [
    ['mcb-2p', 80],
    ['psu-24v', 200],
    ['np9-green', 300],
    ['nd9-24v', 330],
  ] as const) {
    assembly.startPlacing(type);
    assembly.placeAt(at(x));
  }
  wire(assembly, 'feed:L', 'd1:1');
  wire(assembly, 'feed:N', 'd1:3');
  wire(assembly, 'd1:2', 'd2:L');
  wire(assembly, 'd1:4', 'd2:N');
  wire(assembly, 'd2:+V1', 'd3:13');
  wire(assembly, 'd3:14', 'd4:X1');
  wire(assembly, 'd4:X2', 'd2:-V1');
}

describe('SimulationStore', () => {
  it('locks the assembly while the panel has power', () => {
    const { assembly, simulation } = setup();
    simulation.togglePower();
    expect(simulation.powered()).toBe(true);
    expect(assembly.locked()).toBe(true);
    simulation.togglePower();
    expect(assembly.locked()).toBe(false);
  });

  it('lights the pilot while the push button is held, once the breaker is on', () => {
    const { assembly, simulation } = setup();
    buildPilotCircuit(assembly);
    simulation.togglePower();
    simulation.operate('d3', 'button', 'press');
    expect(simulation.simulation().lit).toEqual([]);
    simulation.operate('d1', 'lever', 'press');
    expect(simulation.simulation().lit).toEqual([{ device: 'd4', load: 'X1-X2' }]);
    expect(simulation.potentialAt({ device: 'd3', terminal: '14' })).toBe('+24');
    simulation.operate('d3', 'button', 'release');
    expect(simulation.simulation().lit).toEqual([]);
  });

  it('says which breaker tripped and why', () => {
    const { assembly, simulation } = setup();
    buildPilotCircuit(assembly);
    wire(assembly, 'd1:2', 'd1:4');
    simulation.togglePower();
    simulation.operate('d1', 'lever', 'press');
    expect(simulation.stateOf('d1').tripped).toBe(true);
    expect(assembly.notice()?.text).toContain(
      'Ha saltado Q1: hay un cortocircuito entre fase L y neutro N',
    );
  });

  it('replaces burnt pilot lights', () => {
    const { assembly, simulation } = setup();
    buildPilotCircuit(assembly);
    wire(assembly, 'd1:2', 'd4:X3');
    wire(assembly, 'd1:4', 'd4:X4');
    simulation.togglePower();
    simulation.operate('d1', 'lever', 'press');
    expect(simulation.anyBurnt()).toBe(true);
    expect(assembly.notice()?.text).toBe(
      'Se ha fundido el piloto X3-X4 de H1: le llegan 230 V y es de 24 V.',
    );
    simulation.togglePower();
    simulation.replaceBurnt();
    expect(simulation.anyBurnt()).toBe(false);
  });
});

describe('SimulationStore: a short before every breaker', () => {
  it('cuts the supply, says so once and shows it on the mains feed', () => {
    const { assembly, simulation } = setup();
    assembly.startPlacing('terminal-block');
    assembly.placeAt(at(120));
    wire(assembly, 'feed:L', 'd1:1');
    wire(assembly, 'feed:N', 'd1:2');
    simulation.togglePower();
    expect(simulation.supply()).toBe('cut');
    expect(assembly.notice()?.text).toBe(
      'Ha saltado la protección del aula: hay un cortocircuito entre fase L y neutro N antes del magnetotérmico (Red:L, Red:N, X1:1, X1:2). Quita la tensión y arréglalo.',
    );
    simulation.togglePower();
    expect(simulation.supply()).toBe('off');
  });

  it('shows the supply as on when the panel is plugged in and healthy', () => {
    const { simulation } = setup();
    simulation.togglePower();
    expect(simulation.supply()).toBe('on');
  });
});
