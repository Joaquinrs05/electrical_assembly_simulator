/**
 * The pilot circuit built through the stores, for the multimeter and fault mode specs: Q1 (d1),
 * V1 (d2), S1 (d3) and H1 (d4); S1 lights the red light of H1. Only the specs use this module.
 */
import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { ASSEMBLY_STORAGE, type AssemblyStorage } from '../browser-storage';
import { FRAME_SCHEDULER } from '../frame-scheduler';
import { SimulationStore } from '../simulation-store';
import { BreakdownStore } from './breakdown-store';
import { MultimeterStore } from './multimeter-store';

export class MemoryStorage implements AssemblyStorage {
  readonly items = new Map<string, string>();

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
}

export function setup(storage: MemoryStorage = new MemoryStorage()) {
  TestBed.configureTestingModule({
    providers: [
      { provide: ASSEMBLY_STORAGE, useValue: storage },
      { provide: FRAME_SCHEDULER, useValue: null },
    ],
  });
  return {
    assembly: TestBed.inject(AssemblyStore),
    simulation: TestBed.inject(SimulationStore),
    meter: TestBed.inject(MultimeterStore),
    breakdowns: TestBed.inject(BreakdownStore),
    storage,
  };
}

const RAIL_Y = CLASS_PANEL.rails[0]?.y ?? Number.NaN;

function wire(assembly: AssemblyStore, from: string, to: string): void {
  const [fromDevice = '', fromTerminal = ''] = from.split(':');
  const [toDevice = '', toTerminal = ''] = to.split(':');
  assembly.pickTerminal({ device: fromDevice, terminal: fromTerminal });
  assembly.pickTerminal({ device: toDevice, terminal: toTerminal });
}

export function buildPilotCircuit(assembly: AssemblyStore): void {
  for (const [type, x] of [
    ['mcb-2p', 80],
    ['psu-24v', 200],
    ['np9-green', 300],
    ['nd9', 330],
  ] as const) {
    assembly.startPlacing(type);
    assembly.placeAt({ x, y: RAIL_Y });
  }
  wire(assembly, 'feed:L', 'd1:1');
  wire(assembly, 'feed:N', 'd1:3');
  wire(assembly, 'd1:2', 'd2:L');
  wire(assembly, 'd1:4', 'd2:N');
  wire(assembly, 'd2:+V1', 'd3:13');
  wire(assembly, 'd3:14', 'd4:X1');
  wire(assembly, 'd4:X2', 'd2:-V1');
}

/** A terminal written as 'device:terminal'. */
export function at(text: string) {
  const [device = '', terminal = ''] = text.split(':');
  return { device, terminal };
}
