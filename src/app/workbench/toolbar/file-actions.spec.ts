import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL } from '../../../core';
import { AssemblyStore, STORAGE_KEY, UNREADABLE_KEY } from '../assembly-store';
import { ASSEMBLY_STORAGE } from '../browser-storage';
import { MemoryStorage } from '../multimeter/test-panel';
import { NoticeBoard } from '../notice-board';
import { brokenFile, choose, textFile } from '../test-files';
import { FileActionsComponent } from './file-actions';

const RESCUE = 'Descargar el montaje que no se pudo leer';

async function render(saved?: string) {
  const storage = new MemoryStorage();
  if (saved !== undefined) {
    storage.setItem(STORAGE_KEY, saved);
  }
  TestBed.configureTestingModule({
    imports: [FileActionsComponent],
    providers: [{ provide: ASSEMBLY_STORAGE, useValue: storage }],
  });
  const fixture = TestBed.createComponent(FileActionsComponent);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  return {
    element,
    storage,
    store: TestBed.inject(AssemblyStore),
    button: (name: string) =>
      [...element.querySelectorAll('button')].find((button) => button.textContent.trim() === name),
    refresh: () => fixture.whenStable(),
  };
}

describe('FileActionsComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('offers nothing to rescue when the saved panel was read', async () => {
    const { button } = await render();
    expect(button(RESCUE)).toBeUndefined();
  });

  it('downloads the save that could not be read, once', async () => {
    const downloads: string[] = [];
    URL.createObjectURL = () => 'blob:saved';
    URL.revokeObjectURL = () => undefined;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
    const { button, storage, refresh } = await render('{"version":999}');
    button(RESCUE)?.click();
    await refresh();
    expect(downloads).toEqual(['montaje-sin-leer.json']);
    expect(storage.getItem(UNREADABLE_KEY)).toBe('');
    expect(button(RESCUE)).toBeUndefined();
  });
});

describe('FileActionsComponent: files chosen', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const IMPORT = 'input[accept=".json,application/json"]';
  const EMPTY = '{"version":10,"devices":[],"wires":[],"jumpers":[]}';

  async function withBreaker() {
    const rendered = await render();
    rendered.store.startPlacing('mcb-2p');
    rendered.store.placeAt({ x: 100, y: CLASS_PANEL.rails[0]?.y ?? Number.NaN });
    return rendered;
  }

  it('asks before an import replaces the panel, and leaves it if refused', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { element, store } = await withBreaker();
    const before = store.assembly();
    await choose(element.querySelector(IMPORT), textFile('montaje.json', EMPTY));
    expect(confirm).toHaveBeenCalledWith('¿Importar el montaje? Sustituye al que hay en el panel.');
    expect(store.assembly()).toBe(before);
    confirm.mockReturnValue(true);
    await choose(element.querySelector(IMPORT), textFile('montaje.json', EMPTY));
    expect(store.empty()).toBe(true);
  });

  it('does not ask when the panel is empty', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    const { element } = await render();
    await choose(element.querySelector(IMPORT), textFile('montaje.json', EMPTY));
    expect(confirm).not.toHaveBeenCalled();
  });

  it.each([IMPORT, 'input[accept=".cad"]'])(
    'says when the file of %s cannot be read',
    async (q) => {
      const { element } = await render();
      await choose(element.querySelector(q), brokenFile('perdido'));
      expect(TestBed.inject(NoticeBoard).notice()).toEqual({
        text: 'No se ha podido leer el archivo.',
        tone: 'error',
      });
    },
  );
});
