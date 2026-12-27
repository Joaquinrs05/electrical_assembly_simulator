import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { ASSEMBLY_STORAGE } from '../browser-storage';
import { FRAME_SCHEDULER } from '../frame-scheduler';
import { brokenFile, choose, textFile } from '../test-files';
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
  const element = fixture.nativeElement as HTMLElement;
  return { store, input: () => element.querySelector<HTMLInputElement>('input[type=file]') };
}

describe('LogoEditorComponent: files', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks before an import replaces the program being edited', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { store, input } = await render();
    store.add('and');
    const before = store.program();
    const empty = textFile(
      'programa.json',
      store.exportJson().replace(/"blocks":.*\]/s, '"blocks": []'),
    );
    await choose(input(), empty);
    expect(confirm).toHaveBeenCalledWith('¿Importar el programa? Sustituye al que estás editando.');
    expect(store.program()).toBe(before);
    confirm.mockReturnValue(true);
    await choose(input(), empty);
    expect(store.program().blocks).toHaveLength(0);
  });

  it('says when the file cannot be read', async () => {
    const { store, input } = await render();
    await choose(input(), brokenFile('perdido.json'));
    expect(store.message()).toBe('No se ha podido leer el archivo.');
  });
});

describe('LogoEditorComponent: leaving the page', () => {
  function leave(): boolean {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }

  it('warns only while the program has unsaved changes', async () => {
    const { store } = await render();
    expect(leave()).toBe(false);
    store.add('and');
    expect(leave()).toBe(true);
    store.save();
    expect(leave()).toBe(false);
  });
});
