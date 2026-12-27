import { TestBed } from '@angular/core/testing';
import { AssemblyStore, STORAGE_KEY, UNREADABLE_KEY } from '../assembly-store';
import { ASSEMBLY_STORAGE } from '../browser-storage';
import { MemoryStorage } from '../multimeter/test-panel';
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
