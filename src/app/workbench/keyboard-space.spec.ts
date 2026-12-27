import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL, deviceDef } from '../../core';
import { AssemblyStore } from './assembly-store';
import { ASSEMBLY_STORAGE } from './browser-storage';
import { FRAME_SCHEDULER } from './frame-scheduler';
import { LogoEditorStore } from './logo-editor/logo-editor-store';
import { WorkbenchPage } from './workbench-page';

/** A height of the class panel with room for the parts screwed to the plate. */
const BELOW_DUCTS_Y = 440;

/**
 * The workbench with these parts side by side, named d1, d2 and so on: on the upper rail, or
 * below it for those screwed to the plate.
 */
async function render(...types: Parameters<AssemblyStore['startPlacing']>[0][]) {
  TestBed.configureTestingModule({
    imports: [WorkbenchPage],
    providers: [
      { provide: ASSEMBLY_STORAGE, useValue: null },
      { provide: FRAME_SCHEDULER, useValue: null },
    ],
  });
  const fixture = TestBed.createComponent(WorkbenchPage);
  const store = TestBed.inject(AssemblyStore);
  const y = CLASS_PANEL.rails[0]?.y ?? Number.NaN;
  types.forEach((type, index) => {
    store.startPlacing(type);
    store.placeAt({
      x: 100 + index * 110,
      y: deviceDef(type).mounting.kind === 'plate' ? BELOW_DUCTS_Y : y,
    });
  });
  // The mains feed is always there.
  expect(store.assembly().devices).toHaveLength(types.length + 1);
  store.select(null);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const found = (selector: string) => {
    const target = element.querySelector(selector);
    if (target === null) {
      throw new Error(`nothing matches ${selector}`);
    }
    return target;
  };
  const labelled = (label: string) =>
    found(`:is(app-panel, app-logo-editor) [aria-label^="${label}"]`);
  /** Presses Space on it; returns whether the page was kept from scrolling. */
  const space = async (target: Element) => {
    const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    await fixture.whenStable();
    return event.defaultPrevented;
  };
  const settle = () => fixture.whenStable();
  return { store, found, labelled, space, settle };
}

describe('Space on what has the role of a button', () => {
  it('picks a terminal and selects a wire', async () => {
    const { store, labelled, space } = await render('mcb-2p', 'mcb-2p');

    expect(await space(labelled('Borne Q1:1'))).toBe(true);
    expect(store.pending()?.kind).toBe('terminal');
    await space(labelled('Borne Q2:1'));
    const wire = store.assembly().wires[0];
    expect(wire).toBeDefined();

    store.select(null);
    expect(await space(labelled('Cable '))).toBe(true);
    expect(store.selection()?.kind).toBe('wire');
  });

  it('picks the slots of two terminal blocks and selects the jumper between them', async () => {
    const { store, labelled, space } = await render('terminal-block', 'terminal-block');
    store.moveTo('d2', { x: 106, y: CLASS_PANEL.rails[0]?.y ?? Number.NaN });

    expect(await space(labelled('Ranura de puente de X1'))).toBe(true);
    await space(labelled('Ranura de puente de X2'));
    expect(store.assembly().jumpers).toHaveLength(1);

    store.select(null);
    expect(await space(labelled('Puente '))).toBe(true);
    expect(store.selection()?.kind).toBe('jumper');
  });

  it('selects a rail and a duct', async () => {
    const { store, labelled, space } = await render();

    expect(await space(labelled('Carril DIN 1'))).toBe(true);
    expect(store.selection()).toEqual({ kind: 'rail', id: '0' });
    expect(await space(labelled('Canaleta 1'))).toBe(true);
    expect(store.selection()).toEqual({ kind: 'duct', id: '0' });
  });

  it('works the levers, selectors, sensors and the function switch', async () => {
    const { labelled, space } = await render('mcb-2p', 'selector-2p', 'selector-3p', 'sensor-2w');

    for (const label of ['Palanca de Q1', 'Selector S1', 'Girar S2 a I', 'Detección de B1']) {
      const before = labelled(label).outerHTML;
      expect(await space(labelled(label)), label).toBe(true);
      expect(labelled(label).outerHTML, label).not.toBe(before);
    }
  });

  it('latches the emergency stop and turns the timer to another function', async () => {
    const { labelled, space } = await render('push-button-station', 'timer');

    for (const label of ['Seta de emergencia', 'Función de KT1']) {
      const before = labelled(label).getAttribute('aria-label');
      expect(await space(labelled(label)), label).toBe(true);
      expect(labelled(label).getAttribute('aria-label'), label).not.toBe(before);
    }
  });

  it('selects a LOGO block and joins its pins', async () => {
    const { store, found, labelled, space, settle } = await render();
    store.startPlacing('logo-230rce');
    store.placeAt({ x: 200, y: CLASS_PANEL.rails[0]?.y ?? Number.NaN });
    const editor = TestBed.inject(LogoEditorStore);
    editor.openFor('d1');
    editor.add('input');
    editor.add('not');
    editor.selection.set(null);
    await settle();

    expect(await space(labelled('NOT B'))).toBe(true);
    expect(editor.selection()?.kind).toBe('block');
    expect(await space(labelled('Salida de I1'))).toBe(true);
    expect(editor.pending()).not.toBeNull();
    expect(await space(labelled('Entrada 1 de B'))).toBe(true);
    expect(editor.pending()).toBeNull();
    expect(found('app-logo-editor path.link')).toBeDefined();
  });
});
