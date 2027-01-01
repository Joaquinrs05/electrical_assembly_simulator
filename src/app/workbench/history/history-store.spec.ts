import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL, serializeAssembly, type Point } from '../../../core';
import { AssemblyStore, STORAGE_KEY } from '../assembly-store';
import { FRAME_SCHEDULER } from '../frame-scheduler';
import { ASSEMBLY_STORAGE } from '../browser-storage';
import { BreakdownStore } from '../multimeter/breakdown-store';
import { MemoryStorage } from '../multimeter/test-panel';
import { LayoutEditor } from '../panel/layout-editor';
import { SimulationStore } from '../simulation-store';
import { HistoryStore } from './history-store';

const RAIL_Y = CLASS_PANEL.rails[0]?.y ?? Number.NaN;

function at(x: number): Point {
  return { x, y: RAIL_Y };
}

/** A breaker (d1, Q1), a green push button (d2, S1) and a wire (w1) between them, as three steps. */
function setup() {
  const storage = new MemoryStorage();
  TestBed.configureTestingModule({
    providers: [
      { provide: ASSEMBLY_STORAGE, useValue: storage },
      { provide: FRAME_SCHEDULER, useValue: null },
    ],
  });
  const store = TestBed.inject(AssemblyStore);
  const history = TestBed.inject(HistoryStore);
  const simulation = TestBed.inject(SimulationStore);
  store.startPlacing('mcb-2p');
  store.placeAt(at(80));
  store.startPlacing('np9-green');
  store.placeAt(at(200));
  store.pickTerminal({ device: 'd2', terminal: '14' });
  store.pickTerminal({ device: 'd1', terminal: '2' });
  return { store, history, simulation, storage };
}

function remove(store: AssemblyStore, kind: 'device' | 'wire', id: string): void {
  store.select({ kind, id });
  store.deleteSelected();
}

describe('HistoryStore', () => {
  it('brings a deleted device back with its wire, saves it, and deletes them again', () => {
    const { store, history, storage } = setup();
    const before = store.assembly();
    remove(store, 'device', 'd2');
    expect(store.assembly().wires).toHaveLength(0);
    history.undo();
    expect(store.assembly()).toBe(before);
    expect(storage.getItem(STORAGE_KEY)).toBe(serializeAssembly(before));
    history.redo();
    expect(store.assembly().devices.map((device) => device.id)).not.toContain('d2');
    expect(store.assembly().wires).toHaveLength(0);
  });

  it('goes back to an empty panel and forward again', () => {
    const { store, history } = setup();
    const built = store.assembly();
    for (let i = 0; i < 3; i++) {
      history.undo();
    }
    expect(store.empty()).toBe(true);
    expect(history.canUndo()).toBe(false);
    const empty = store.assembly();
    history.undo();
    expect(store.assembly()).toBe(empty);
    for (let i = 0; i < 3; i++) {
      history.redo();
    }
    expect(store.assembly()).toBe(built);
    expect(history.canRedo()).toBe(false);
  });

  it('leaves nothing to redo after a new change', () => {
    const { store, history } = setup();
    history.undo();
    store.startPlacing('mcb-2p');
    store.placeAt(at(400));
    expect(history.canRedo()).toBe(false);
  });

  it('takes no step for a device dropped where it was', () => {
    const { store, history } = setup();
    store.moveTo('d2', at(200));
    history.undo();
    expect(store.assembly().wires).toHaveLength(0);
  });

  it('leaves nothing selected', () => {
    const { store, history } = setup();
    store.select({ kind: 'device', id: 'd1' });
    history.undo();
    expect(store.selection()).toBeNull();
  });

  it('only lets go of a wire half done', () => {
    const { store, history } = setup();
    store.pickTerminal({ device: 'd1', terminal: '4' });
    history.undo();
    expect(store.pending()).toBeNull();
    expect(store.assembly().wires).toHaveLength(1);
  });

  it('does nothing with the power on, and says why', () => {
    const { store, history, simulation } = setup();
    const built = store.assembly();
    simulation.togglePower();
    expect(history.canUndo()).toBe(false);
    history.undo();
    expect(store.assembly()).toBe(built);
    expect(store.notice()?.tone).toBe('error');
    simulation.togglePower();
    expect(history.canUndo()).toBe(true);
  });

  it('undoes a label changed with the power on once it is off', () => {
    const { store, history, simulation } = setup();
    simulation.togglePower();
    store.rename('d1', 'Q9');
    simulation.togglePower();
    history.undo();
    expect(store.labelOf('d1')).toBe('Q1');
  });

  it('brings a device back with its lever down', () => {
    const { store, history, simulation } = setup();
    simulation.operate('d1', 'lever', 'press');
    remove(store, 'device', 'd1');
    history.undo();
    expect(simulation.stateOf('d1').actuated).toEqual([]);
  });

  it('brings everything back after the panel is emptied', () => {
    const { store, history } = setup();
    const built = store.assembly();
    store.clearAll();
    history.undo();
    expect(store.assembly()).toBe(built);
  });

  it('lets go of a rail being dragged, which would bring back what was undone', () => {
    const { store, history } = setup();
    const layout = TestBed.inject(LayoutEditor);
    layout.start({ kind: 'rail', index: 0, part: 'body' }, { x: 100, y: RAIL_Y });
    layout.move({ x: 100, y: RAIL_Y + 20 });
    history.undo();
    layout.end();
    expect(store.assembly().wires).toHaveLength(0);
  });

  it('brings a wire back but not the fault hunt that ended with it', () => {
    const { store, history } = setup();
    const breakdowns = TestBed.inject(BreakdownStore);
    breakdowns.start(1);
    expect(breakdowns.session()).not.toBeNull();
    remove(store, 'wire', 'w1');
    remove(store, 'device', 'd1');
    remove(store, 'device', 'd2');
    for (let i = 0; i < 3; i++) {
      history.undo();
    }
    expect(store.assembly().wires.map((wire) => wire.id)).toEqual(['w1']);
    expect(breakdowns.session()).toBeNull();
  });

  it('undoes an import as another panel, whose devices inherit nothing', () => {
    const { store, simulation, history } = setup();
    const mine = store.assembly();
    store.importJson(store.exportJson().replace('"Q1"', '"Q7"'));
    simulation.operate('d1', 'lever', 'press');
    history.undo();
    expect(store.assembly()).toBe(mine);
    expect(simulation.stateOf('d1').actuated).toEqual([]);
  });
});
