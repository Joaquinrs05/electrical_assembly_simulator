import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL } from '../../core';
import { AssemblyStore } from './assembly-store';
import { ASSEMBLY_STORAGE } from './browser-storage';
import { FRAME_SCHEDULER } from './frame-scheduler';
import { LogoEditorComponent } from './logo-editor/logo-editor';
import { LogoEditorStore } from './logo-editor/logo-editor-store';
import { PanelComponent } from './panel/panel';
import { fakeScreen, pointer } from './test-screen';

async function render<T>(component: Type<T>) {
  const fixture = TestBed.createComponent(component);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  return {
    find: (selector: string): Element => {
      const found = element.querySelector(selector);
      if (found === null) {
        throw new Error(`Nothing matches ${selector}`);
      }
      return found;
    },
    refresh: () => fixture.whenStable(),
  };
}

/** Presses on an element, moves 20 down and ends the gesture with `end`. */
async function drag(
  view: Awaited<ReturnType<typeof render>>,
  selector: string,
  end: 'pointerup' | 'pointercancel',
) {
  pointer(view.find(selector), 'pointerdown', 100, 140);
  pointer(window, 'pointermove', 100, 160);
  pointer(window, end, 100, 160);
  await view.refresh();
}

describe('a cancelled gesture', () => {
  let removeScreen: () => void;

  beforeEach(() => {
    removeScreen = fakeScreen();
    TestBed.configureTestingModule({
      providers: [
        { provide: ASSEMBLY_STORAGE, useValue: null },
        { provide: FRAME_SCHEDULER, useValue: null },
      ],
    });
  });

  afterEach(() => {
    removeScreen();
  });

  it.each([
    ['pointerup', 160],
    ['pointercancel', CLASS_PANEL.rails[0]?.y ?? Number.NaN],
  ] as const)('a rail ending in %s is left at y %i', async (end, y) => {
    const store = TestBed.inject(AssemblyStore);
    store.select({ kind: 'rail', id: '0' });
    await drag(await render(PanelComponent), '.rail', end);
    expect(store.layout().rails[0]?.y).toBe(y);
  });

  it.each([
    ['pointerup', 20],
    ['pointercancel', 0],
  ] as const)('a LOGO block ending in %s moves %i down', async (end, down) => {
    const assembly = TestBed.inject(AssemblyStore);
    assembly.startPlacing('logo-230rce');
    assembly.placeAt({ x: 200, y: CLASS_PANEL.rails[0]?.y ?? Number.NaN });
    const editor = TestBed.inject(LogoEditorStore);
    editor.openFor('d1');
    editor.add('and');
    const before = editor.program().blocks[0]?.at.y ?? Number.NaN;
    await drag(await render(LogoEditorComponent), '.block .body', end);
    expect((editor.program().blocks[0]?.at.y ?? Number.NaN) - before).toBeCloseTo(down, 0);
  });
});
