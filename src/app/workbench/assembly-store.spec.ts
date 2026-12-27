import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL, serializeAssembly, withFeed, type Assembly, type Point } from '../../core';
import { AssemblyStore, STORAGE_KEY, UNREADABLE_KEY } from './assembly-store';
import { ASSEMBLY_STORAGE, type AssemblyStorage, BrowserStorage } from './browser-storage';
import { ASSEMBLY_ERROR_TEXT, PARSE_ERROR_TEXT } from './texts';

class MemoryStorage implements AssemblyStorage {
  readonly items = new Map<string, string>();

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
}

const UPPER_RAIL_Y = CLASS_PANEL.rails[0]?.y ?? Number.NaN;

function onUpperRail(x: number): Point {
  return { x, y: UPPER_RAIL_Y };
}

function setup(saved?: string): { store: AssemblyStore; storage: MemoryStorage } {
  const storage = new MemoryStorage();
  if (saved !== undefined) {
    storage.setItem(STORAGE_KEY, saved);
  }
  TestBed.configureTestingModule({ providers: [{ provide: ASSEMBLY_STORAGE, useValue: storage }] });
  return { store: TestBed.inject(AssemblyStore), storage };
}

/** A breaker (Q1) and a green push button (S1) on the upper rail. */
function withBreakerAndButton(store: AssemblyStore): void {
  store.startPlacing('mcb-2p');
  store.placeAt(onUpperRail(80));
  store.startPlacing('np9-green');
  store.placeAt(onUpperRail(200));
}

describe('AssemblyStore', () => {
  it('places a device dropped on a rail, selects it and saves the assembly', () => {
    const { store, storage } = setup();
    store.startPlacing('mcb-2p');
    store.placeAt(onUpperRail(100));
    expect(store.assembly().devices.map((device) => device.label)).toEqual(['Red', 'Q1']);
    expect(store.placing()).toBeNull();
    expect(store.selection()).toEqual({ kind: 'device', id: 'd1' });
    expect(storage.getItem(STORAGE_KEY)).toBe(serializeAssembly(store.assembly()));
  });

  it('keeps the device in hand and explains when it is dropped away from the rails', () => {
    const { store } = setup();
    store.startPlacing('mcb-2p');
    store.placeAt({ x: 100, y: 590 });
    expect(store.empty()).toBe(true);
    expect(store.placing()).toBe('mcb-2p');
    expect(store.notice()).toEqual({ text: 'Suelta la pieza sobre un carril DIN.', tone: 'error' });
  });

  it('previews where a device would go without placing it', () => {
    const { store } = setup();
    store.startPlacing('np9-green');
    expect(store.previewPlacement(onUpperRail(60))?.mount.kind).toBe('rail');
    expect(store.previewPlacement({ x: 60, y: 590 })).toBeNull();
    expect(store.empty()).toBe(true);
  });

  it('moves a device along the rail', () => {
    const { store } = setup();
    withBreakerAndButton(store);
    store.moveTo('d2', onUpperRail(400));
    const button = store.assembly().devices.find((device) => device.id === 'd2');
    expect(button?.mount).toEqual({ kind: 'rail', rail: 0, x: 400 - 40 - 9 });
  });

  it('runs a wire of the chosen colour with two clicks on two terminals', () => {
    const { store } = setup();
    withBreakerAndButton(store);
    store.wireColor.set('brown');
    store.pickTerminal({ device: 'd1', terminal: '2' });
    expect(store.pending()).toEqual({ kind: 'terminal', ref: { device: 'd1', terminal: '2' } });
    store.pickTerminal({ device: 'd2', terminal: '13' });
    expect(store.pending()).toBeNull();
    expect(store.assembly().wires).toEqual([
      {
        id: 'w1',
        from: { device: 'd1', terminal: '2' },
        to: { device: 'd2', terminal: '13' },
        color: 'brown',
      },
    ]);
  });

  it('cancels a wire when the same terminal is clicked twice', () => {
    const { store } = setup();
    withBreakerAndButton(store);
    store.pickTerminal({ device: 'd1', terminal: '2' });
    store.pickTerminal({ device: 'd1', terminal: '2' });
    expect(store.pending()).toBeNull();
    expect(store.assembly().wires).toEqual([]);
  });

  it('explains why a wire is refused', () => {
    const { store } = setup();
    withBreakerAndButton(store);
    for (let attempt = 0; attempt < 2; attempt++) {
      store.pickTerminal({ device: 'd1', terminal: '2' });
      store.pickTerminal({ device: 'd2', terminal: '13' });
    }
    expect(store.assembly().wires).toHaveLength(1);
    expect(store.notice()).toEqual({ text: ASSEMBLY_ERROR_TEXT['duplicate-wire'], tone: 'error' });
  });

  it('plugs a jumper between two neighbouring blocks with two slot clicks', () => {
    const { store } = setup();
    store.startPlacing('terminal-block');
    store.placeAt(onUpperRail(100));
    store.startPlacing('terminal-block');
    store.placeAt(onUpperRail(107));
    store.pickSlot('d1');
    store.pickSlot('d2');
    expect(store.assembly().jumpers).toEqual([{ id: 'j1', from: 'd1', to: 'd2' }]);
  });

  it('deletes the selected device together with its wires', () => {
    const { store } = setup();
    withBreakerAndButton(store);
    store.pickTerminal({ device: 'd1', terminal: '2' });
    store.pickTerminal({ device: 'd2', terminal: '13' });
    store.select({ kind: 'device', id: 'd1' });
    store.deleteSelected();
    expect(store.assembly().devices.map((device) => device.id)).toEqual(['feed', 'd2']);
    expect(store.assembly().wires).toEqual([]);
    expect(store.selection()).toBeNull();
  });

  it('names terminals by their device label', () => {
    const { store } = setup();
    withBreakerAndButton(store);
    expect(store.describe({ device: 'd1', terminal: '2' })).toBe('Q1:2');
  });

  it('restores the assembly saved on a previous visit', () => {
    const saved: Assembly = {
      devices: [{ id: 'd1', type: 'mcb-2p', label: 'Q1', mount: { kind: 'rail', rail: 0, x: 0 } }],
      wires: [],
      jumpers: [],
    };
    const { store } = setup(serializeAssembly(saved));
    expect(store.assembly()).toEqual(withFeed(saved));
  });

  it('starts empty and says so when the saved assembly is damaged', () => {
    const { store } = setup('{ broken');
    expect(store.empty()).toBe(true);
    expect(store.notice()?.tone).toBe('error');
  });

  it('puts a save it cannot read aside, where the next change does not lose it', () => {
    const { store, storage } = setup('{"version":999}');
    store.startPlacing('mcb-2p');
    store.placeAt(onUpperRail(100));
    expect(storage.getItem(UNREADABLE_KEY)).toBe('{"version":999}');
    expect(store.unreadable()).toBe('{"version":999}');
    store.forgetUnreadable();
    expect(storage.getItem(UNREADABLE_KEY)).toBe('');
    expect(store.unreadable()).toBeNull();
  });

  it('imports a valid file and refuses an invalid one', () => {
    const { store } = setup();
    withBreakerAndButton(store);
    const file = store.exportJson();
    store.clearAll();
    expect(store.empty()).toBe(true);
    store.importJson(file);
    expect(store.assembly().devices).toHaveLength(3);
    store.importJson('[]');
    expect(store.assembly().devices).toHaveLength(3);
    expect(store.notice()).toEqual({ text: PARSE_ERROR_TEXT['invalid-shape'], tone: 'error' });
  });

  it('forgets a wire half done when another panel is imported', () => {
    const { store } = setup();
    withBreakerAndButton(store);
    const file = store.exportJson();
    store.pickTerminal({ device: 'd1', terminal: '2' });
    store.importJson(file);
    expect(store.pending()).toBeNull();
  });

  it('refuses every change while it is locked, and says why', () => {
    const { store } = setup();
    withBreakerAndButton(store);
    store.lock('Quita la tensión antes de tocar el montaje.');
    store.startPlacing('np9-red');
    expect(store.placing()).toBeNull();
    expect(store.notice()).toEqual({
      text: 'Quita la tensión antes de tocar el montaje.',
      tone: 'error',
    });
    store.pickTerminal({ device: 'd1', terminal: '2' });
    store.select({ kind: 'device', id: 'd1' });
    store.deleteSelected();
    expect(store.pending()).toBeNull();
    expect(store.assembly().devices).toHaveLength(3);
    store.unlock();
    store.deleteSelected();
    expect(store.assembly().devices).toHaveLength(2);
  });

  it('goes on working when the browser cannot save, and says so', () => {
    const { store, storage } = setup();
    storage.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
    store.startPlacing('mcb-2p');
    store.placeAt(onUpperRail(100));
    expect(store.assembly().devices).toHaveLength(2);
    expect(store.placing()).toBeNull();
    expect(TestBed.inject(BrowserStorage).failed()).toBe(true);
  });

  it('keeps the mains feed when the panel is cleared', () => {
    const { store } = setup();
    withBreakerAndButton(store);
    store.clearAll();
    expect(store.assembly().devices.map((device) => device.type)).toEqual(['mains-feed']);
  });
});
