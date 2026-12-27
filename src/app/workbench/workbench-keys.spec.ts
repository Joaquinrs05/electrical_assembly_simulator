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
  const press = async (selector: string, key: string) => {
    element
      .querySelector(selector)
      ?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    await fixture.whenStable();
  };
  return { store, press };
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
});
