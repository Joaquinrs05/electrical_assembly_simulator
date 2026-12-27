import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL } from '../../../core';
import { START_STOP } from '../../../core/cade-simu/test-cad';
import { AssemblyStore } from '../assembly-store';
import { ASSEMBLY_STORAGE, type AssemblyStorage } from '../browser-storage';
import { PROGRESS_KEY, WORK_ORDER_KEY, WorkOrderStore } from './work-order-store';

class MemoryStorage implements AssemblyStorage {
  readonly items = new Map<string, string>();

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
}

function setup(storage: MemoryStorage = new MemoryStorage()) {
  TestBed.configureTestingModule({ providers: [{ provide: ASSEMBLY_STORAGE, useValue: storage }] });
  return {
    orders: TestBed.inject(WorkOrderStore),
    assembly: TestBed.inject(AssemblyStore),
    storage,
  };
}

const RAIL_Y = CLASS_PANEL.rails[0]?.y ?? Number.NaN;

describe('WorkOrderStore', () => {
  it('opens a schematic, keeps it in this browser and finds it again', () => {
    const { orders, storage } = setup();
    expect(orders.openText('Marcha-paro.cad', START_STOP)).toBe(true);
    expect(orders.order()?.name).toBe('Marcha-paro');
    expect(storage.getItem(WORK_ORDER_KEY)).toContain('Marcha-paro');
    TestBed.resetTestingModule();
    const again = setup(storage);
    expect(again.orders.order()?.name).toBe('Marcha-paro');
  });

  it('says why a file cannot be opened', () => {
    const { orders, assembly } = setup();
    expect(orders.openText('notas.cad', 'hello')).toBe(false);
    expect(orders.order()).toBeNull();
    expect(assembly.notice()?.text).toBe('Ese archivo no es un esquema de CADe_SIMU (.cad).');
  });

  it('checks the panel, looks at the first issue and goes stale when the panel changes', () => {
    const { orders, assembly } = setup();
    orders.openText('Marcha-paro.cad', START_STOP);
    orders.check();
    expect(orders.result()?.verdict).toBe('incomplete');
    expect(orders.focus()).toBe(0);
    expect(orders.highlight().elements.size).toBeGreaterThan(0);
    expect(orders.stale()).toBe(false);
    assembly.startPlacing('np9-green');
    assembly.placeAt({ x: 200, y: RAIL_Y });
    expect(orders.stale()).toBe(true);
  });

  it('marks the panel terminals of a wiring issue', () => {
    const { orders, assembly } = setup();
    orders.openText('Marcha-paro.cad', START_STOP);
    assembly.startPlacing('mcb-2p');
    assembly.placeAt({ x: 80, y: RAIL_Y });
    orders.check();
    const missing = orders.result()?.issues.findIndex((issue) => issue.kind === 'missing-join');
    orders.focus.set(missing ?? null);
    expect(orders.flaggedOn('d1').length).toBeGreaterThan(0);
    expect(orders.flaggedOn('nobody')).toEqual([]);
  });

  it('switches to exam mode and back, and forgets the check when closed', () => {
    const { orders, storage } = setup();
    orders.openText('Marcha-paro.cad', START_STOP);
    orders.setMode('exam');
    expect(orders.mode()).toBe('exam');
    expect(storage.getItem(WORK_ORDER_KEY)).toContain('"exam"');
    orders.check();
    orders.close();
    expect([orders.order(), orders.result(), orders.mode()]).toEqual([null, null, 'practice']);
  });

  it('guides step by step: first the devices that are missing, marked on the schematic', () => {
    const { orders } = setup();
    orders.openText('Marcha-paro.cad', START_STOP);
    expect(orders.hint()).toBeNull();
    orders.guided.set(true);
    expect(orders.hint()?.kind).toBe('missing-device');
    expect(orders.highlight().elements.size).toBeGreaterThan(0);
  });

  it('keeps the best result of each exercise in this browser', () => {
    const { orders, storage } = setup();
    orders.openText('Marcha-paro.cad', START_STOP);
    orders.check();
    expect(orders.best()).toBe('incomplete');
    expect(storage.getItem(PROGRESS_KEY)).toContain('Marcha-paro');
    TestBed.resetTestingModule();
    const again = setup(storage);
    expect(again.orders.best()).toBe('incomplete');
  });
});
