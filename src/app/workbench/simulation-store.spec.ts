import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL, parseProgram, type Point } from '../../core';
import { AssemblyStore } from './assembly-store';
import { ASSEMBLY_STORAGE } from './browser-storage';
import { FRAME_SCHEDULER, type FrameScheduler } from './frame-scheduler';
import { SimulationStore } from './simulation-store';

const RAIL_Y = CLASS_PANEL.rails[0]?.y ?? Number.NaN;

function at(x: number): Point {
  return { x, y: RAIL_Y };
}

function setup(): { assembly: AssemblyStore; simulation: SimulationStore } {
  TestBed.configureTestingModule({
    providers: [
      { provide: ASSEMBLY_STORAGE, useValue: null },
      { provide: FRAME_SCHEDULER, useValue: null },
    ],
  });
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
    ['nd9', 330],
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
  it.each([
    [
      'deleted',
      (assembly: AssemblyStore) => {
        assembly.select({ kind: 'device', id: 'd1' });
        assembly.deleteSelected();
      },
    ],
    [
      'cleared away',
      (assembly: AssemblyStore) => {
        assembly.clearAll();
      },
    ],
  ])('gives a new breaker untouched after the raised one was %s', (_how, remove) => {
    const { assembly, simulation } = setup();
    assembly.startPlacing('mcb-2p');
    assembly.placeAt(at(80));
    simulation.operate('d1', 'lever', 'press');
    expect(simulation.stateOf('d1').actuated).toEqual(['lever']);
    remove(assembly);
    assembly.startPlacing('mcb-2p');
    assembly.placeAt(at(80));
    expect(simulation.stateOf('d1').actuated).toEqual([]);
    simulation.togglePower();
    expect(simulation.stateOf('d1').actuated).toEqual([]);
  });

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

  it('replaces what has burnt out', () => {
    const { assembly, simulation } = setup();
    buildPilotCircuit(assembly);
    assembly.startPlacing('relay-2co');
    assembly.placeAt(at(400));
    wire(assembly, 'd1:2', 'd5:13');
    wire(assembly, 'd1:4', 'd5:14');
    simulation.togglePower();
    simulation.operate('d1', 'lever', 'press');
    expect(simulation.anyBurnt()).toBe(true);
    expect(assembly.notice()?.text).toBe(
      'Se ha quemado la bobina 13-14 de K1: le llegan 230 V y es de 24 V.',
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
      'Ha saltado la protección del aula: hay un cortocircuito entre fase L y neutro N antes del magnetotérmico (Red:L, Red:N, X1:1, X1:3…). Quita la tensión y arréglalo.',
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

/** Q1, V1, S1, the on-delay timer KT1 and H1: S1 starts KT1, whose 15-18 contact lights H1. */
function buildTimerCircuit(assembly: AssemblyStore): void {
  for (const [type, x] of [
    ['mcb-2p', 80],
    ['psu-24v', 200],
    ['np9-green', 300],
    ['timer', 330],
    ['nd9', 360],
  ] as const) {
    assembly.startPlacing(type);
    assembly.placeAt(at(x));
  }
  for (const [from, to] of [
    ['feed:L', 'd1:1'],
    ['feed:N', 'd1:3'],
    ['d1:2', 'd2:L'],
    ['d1:4', 'd2:N'],
    ['d2:+V1', 'd3:13'],
    ['d3:14', 'd4:A1'],
    ['d4:A2', 'd2:-V1'],
    ['d2:+V2', 'd4:15'],
    ['d4:18', 'd5:X1'],
    ['d5:X2', 'd2:-V2'],
  ] as const) {
    wire(assembly, from, to);
  }
}

describe('SimulationStore: relays and timers', () => {
  it('lights H1 three seconds after S1 starts the on-delay timer', () => {
    const { assembly, simulation } = setup();
    buildTimerCircuit(assembly);
    simulation.togglePower();
    simulation.operate('d1', 'lever', 'press');
    simulation.operate('d3', 'button', 'press');
    expect(simulation.stateOf('d4').energized).toEqual(['A1-A2']);
    simulation.advanceBy(2.9);
    expect(simulation.simulation().lit).toEqual([]);
    simulation.advanceBy(0.2);
    expect(simulation.simulation().lit).toEqual([{ device: 'd5', load: 'X1-X2' }]);
  });

  it('lets the delay be turned with the power on', () => {
    const { assembly, simulation } = setup();
    buildTimerCircuit(assembly);
    simulation.togglePower();
    simulation.operate('d1', 'lever', 'press');
    simulation.operate('d3', 'button', 'press');
    simulation.advanceBy(3.5);
    simulation.adjustDelay('d4', 10);
    expect(assembly.assembly().devices.find((device) => device.id === 'd4')?.settings).toEqual({
      delayS: 10,
    });
    expect(simulation.simulation().lit).toEqual([]);
  });

  it('says when a relay chatters', () => {
    const { assembly, simulation } = setup();
    for (const [type, x] of [
      ['mcb-2p', 80],
      ['psu-24v', 200],
      ['relay-3co', 300],
    ] as const) {
      assembly.startPlacing(type);
      assembly.placeAt(at(x));
    }
    for (const [from, to] of [
      ['feed:L', 'd1:1'],
      ['feed:N', 'd1:3'],
      ['d1:2', 'd2:L'],
      ['d1:4', 'd2:N'],
      ['d2:+V1', 'd3:11'],
      ['d3:12', 'd3:A1'],
      ['d3:A2', 'd2:-V1'],
    ] as const) {
      wire(assembly, from, to);
    }
    simulation.togglePower();
    simulation.operate('d1', 'lever', 'press');
    expect(assembly.notice()?.text).toBe(
      'K1 vibra: un contacto corta su propia bobina, así que no para de conectar y desconectar.',
    );
  });
});

/** A LOGO 230RCE (d2) fed through Q1 (d1): its Q1 comes on 3 s after it starts. */
function buildLogoCircuit(assembly: AssemblyStore): void {
  for (const [type, x] of [
    ['mcb-2p', 80],
    ['logo-230rce', 300],
  ] as const) {
    assembly.startPlacing(type);
    assembly.placeAt(at(x));
  }
  wire(assembly, 'feed:L', 'd1:1');
  wire(assembly, 'feed:N', 'd1:3');
  wire(assembly, 'd1:2', 'd2:L1');
  wire(assembly, 'd1:4', 'd2:N');
  const program = parseProgram({
    blocks: [
      { id: 'B001', kind: 'hi', inputs: [], params: {}, at: { x: 0, y: 0 } },
      { id: 'B002', kind: 'on-delay', inputs: ['B001'], params: { delayS: 3 }, at: { x: 0, y: 0 } },
      { id: 'B003', kind: 'output', inputs: ['B002'], params: { number: 1 }, at: { x: 0, y: 0 } },
    ],
  });
  if (program === null) {
    throw new Error('no program');
  }
  assembly.loadProgram('d2', program);
}

describe('SimulationStore: a LOGO on its own', () => {
  it('lets time run for its program with no timer relay on the panel, and shows its outputs', () => {
    let next: ((timeMs: number) => void) | null = null;
    const scheduler: FrameScheduler = {
      request: (callback) => {
        next = callback;
        return 1;
      },
      cancel: () => {
        next = null;
      },
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ASSEMBLY_STORAGE, useValue: null },
        { provide: FRAME_SCHEDULER, useValue: scheduler },
      ],
    });
    const assembly = TestBed.inject(AssemblyStore);
    const simulation = TestBed.inject(SimulationStore);
    buildLogoCircuit(assembly);
    simulation.togglePower();
    simulation.operate('d1', 'lever', 'press');
    const outputs = () => simulation.stateOf('d2').logo?.outputs;
    expect(outputs()).toEqual([false, false, false, false]);
    for (let frame = 0; frame <= 16; frame++) {
      (next as ((timeMs: number) => void) | null)?.(frame * 200);
    }
    expect(outputs()).toEqual([true, false, false, false]);
  });
});
