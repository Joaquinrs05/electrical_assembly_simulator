import { TestBed } from '@angular/core/testing';
import { AssemblyStore } from '../assembly-store';
import { ASSEMBLY_STORAGE } from '../browser-storage';
import { FRAME_SCHEDULER } from '../frame-scheduler';
import { PanelComponent } from '../panel/panel';

/** Presses on the first rail and lets go `moved` pixels away; returns what ends up selected. */
async function tapRail(pointerType: 'mouse' | 'touch', moved: number) {
  TestBed.configureTestingModule({
    providers: [
      { provide: ASSEMBLY_STORAGE, useValue: null },
      { provide: FRAME_SCHEDULER, useValue: null },
    ],
  });
  const store = TestBed.inject(AssemblyStore);
  const fixture = TestBed.createComponent(PanelComponent);
  await fixture.whenStable();
  const rail = (fixture.nativeElement as HTMLElement).querySelector('.rail');
  const at = (type: string, x: number) =>
    rail?.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerType, clientX: x, clientY: 0 }),
    );
  at('pointerdown', 100);
  at('click', 100 + moved);
  return store.selection();
}

describe('PlateComponent: tapping a rail', () => {
  it('takes a finger that slid 7 px as a tap', async () => {
    expect(await tapRail('touch', 7)).toEqual({ kind: 'rail', id: '0' });
  });

  it('takes a mouse that moved 7 px as the end of a drag', async () => {
    expect(await tapRail('mouse', 7)).toBeNull();
  });
});
