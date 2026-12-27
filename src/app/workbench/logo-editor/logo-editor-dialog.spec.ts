import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { ASSEMBLY_STORAGE } from '../browser-storage';
import { FRAME_SCHEDULER } from '../frame-scheduler';
import { LogoEditorComponent } from './logo-editor';
import { LogoEditorStore } from './logo-editor-store';

/** The editor open on the program of a LOGO on the upper rail. */
async function render() {
  TestBed.configureTestingModule({
    imports: [LogoEditorComponent],
    providers: [
      { provide: ASSEMBLY_STORAGE, useValue: null },
      { provide: FRAME_SCHEDULER, useValue: null },
    ],
  });
  const assemblies = TestBed.inject(AssemblyStore);
  assemblies.startPlacing('logo-230rce');
  assemblies.placeAt({ x: 200, y: CLASS_PANEL.rails[0]?.y ?? Number.NaN });
  const store = TestBed.inject(LogoEditorStore);
  store.openFor('d1');
  const fixture = TestBed.createComponent(LogoEditorComponent);
  await fixture.whenStable();
  const dialog = () => (fixture.nativeElement as HTMLElement).querySelector('dialog');
  /** Presses Escape; returns whether the browser was kept from closing the dialog by itself. */
  const escape = async (target: Element | null = dialog()) => {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    target?.dispatchEvent(event);
    await fixture.whenStable();
    return event.defaultPrevented;
  };
  /** What the browser sends for the back gesture of a phone, and when it closes all the same. */
  const send = async (type: 'cancel' | 'close') => {
    const event = new Event(type, { cancelable: true });
    dialog()?.dispatchEvent(event);
    await fixture.whenStable();
    return event.defaultPrevented;
  };
  return { store, dialog, escape, send };
}

describe('LogoEditorComponent: as a dialog', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is an open dialog', async () => {
    const { dialog } = await render();
    expect(dialog()?.open).toBe(true);
  });

  it('stays open when the file picker of «Importar» is cancelled', async () => {
    const { store, dialog } = await render();
    dialog()
      ?.querySelector('input[type=file]')
      ?.dispatchEvent(new Event('cancel', { bubbles: true }));
    expect(store.isOpen()).toBe(true);
  });

  it('drops the selection on the first Escape, and closes on the next one', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { store, escape } = await render();
    store.add('and');
    store.select(store.program().blocks[0]?.id ?? '');
    store.dirty.set(false);

    expect(await escape()).toBe(true);
    expect(store.selection()).toBeNull();
    expect(store.isOpen()).toBe(true);

    await escape();
    expect(store.isOpen()).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('gives up a half-made join on Escape before closing', async () => {
    const { store, escape } = await render();
    store.add('and');
    store.selection.set(null);
    store.pending.set(store.program().blocks[0]?.id ?? '');

    await escape();
    expect(store.pending()).toBeNull();
    expect(store.isOpen()).toBe(true);
  });

  it('asks on Escape when there are unsaved changes', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { store, escape } = await render();
    store.add('and');
    store.selection.set(null);

    expect(await escape()).toBe(true);
    expect(confirm).toHaveBeenCalledOnce();
    expect(store.isOpen()).toBe(true);
  });

  it('does the same on the back gesture of a phone', async () => {
    const { store, send } = await render();
    store.add('and');
    store.select(store.program().blocks[0]?.id ?? '');

    expect(await send('cancel')).toBe(true);
    expect(store.selection()).toBeNull();
    expect(store.isOpen()).toBe(true);
  });

  it('opens again if the browser closes it all the same', async () => {
    const { dialog, send } = await render();
    dialog()?.removeAttribute('open');

    await send('close');
    expect(dialog()?.open).toBe(true);
  });

  it('leaves Escape to a search box with something written, which empties it', async () => {
    const { store, dialog, escape } = await render();
    const search = dialog()?.querySelector<HTMLInputElement>('input[type=search]') ?? null;
    if (search !== null) {
      search.value = 'and';
    }

    expect(await escape(search)).toBe(false);
    expect(store.isOpen()).toBe(true);
  });
});
