import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL } from '../../core';
import { AssemblyStore } from './assembly-store';
import { ASSEMBLY_STORAGE } from './browser-storage';
import { FRAME_SCHEDULER } from './frame-scheduler';
import { WorkbenchPage } from './workbench-page';

/** The workbench with a timer relay on the upper rail, selected. */
async function render() {
  TestBed.configureTestingModule({
    imports: [WorkbenchPage],
    providers: [
      { provide: ASSEMBLY_STORAGE, useValue: null },
      { provide: FRAME_SCHEDULER, useValue: null },
    ],
  });
  const fixture = TestBed.createComponent(WorkbenchPage);
  const store = TestBed.inject(AssemblyStore);
  store.startPlacing('timer');
  store.placeAt({ x: 200, y: CLASS_PANEL.rails[0]?.y ?? Number.NaN });
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  /** Presses a key, with the ones held down, and tells whether the page took it for itself. */
  const press = async (selector: string, key: string, held: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...held });
    element.querySelector(selector)?.dispatchEvent(event);
    await fixture.whenStable();
    return event.defaultPrevented;
  };
  const click = async (label: string) => {
    element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)?.click();
    await fixture.whenStable();
  };
  return { store, press, click };
}

describe('WorkbenchPage: keys', () => {
  it('leaves the timer in place when Delete is pressed in its function list', async () => {
    const { store, press } = await render();
    await press('.status .mode-setting select', 'Delete');
    expect(store.assembly().devices).toHaveLength(2);
  });

  it('removes the selected device with Delete from anywhere else', async () => {
    const { store, press } = await render();
    await press('.status', 'Delete');
    expect(store.assembly().devices).toHaveLength(1);
  });

  it('undoes with Ctrl+Z and does it again with Ctrl+Shift+Z', async () => {
    const { store, press } = await render();
    expect(await press('.status', 'z', { ctrlKey: true })).toBe(true);
    expect(store.assembly().devices).toHaveLength(1);
    await press('.status', 'Z', { ctrlKey: true, shiftKey: true });
    expect(store.assembly().devices).toHaveLength(2);
  });

  it('leaves Ctrl+Z to the field where the label is written', async () => {
    const { store, press } = await render();
    expect(await press('.status .label-setting input', 'z', { ctrlKey: true })).toBe(false);
    expect(store.assembly().devices).toHaveLength(2);
  });

  it('does the same with the buttons on the panel', async () => {
    const { store, click } = await render();
    await click('Deshacer');
    expect(store.assembly().devices).toHaveLength(1);
    await click('Rehacer');
    expect(store.assembly().devices).toHaveLength(2);
  });
});
