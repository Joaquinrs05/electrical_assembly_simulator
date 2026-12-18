import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL, programOf } from '../../../core';
import { ASSEMBLY_STORAGE, AssemblyStore } from '../assembly-store';
import { FRAME_SCHEDULER } from '../frame-scheduler';
import { WorkbenchPage } from '../workbench-page';

/** The workbench with a LOGO 230RCE on the upper rail, selected. */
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
  store.startPlacing('logo-230rce');
  store.placeAt({ x: 200, y: CLASS_PANEL.rails[0]?.y ?? Number.NaN });
  store.select({ kind: 'device', id: 'd1' });
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const click = async (target: Element | null | undefined, type = 'click') => {
    target?.dispatchEvent(new Event(type, { bubbles: true }));
    await fixture.whenStable();
  };
  const button = (text: string) =>
    [...element.querySelectorAll('button')].find((item) => item.textContent.trim() === text);
  const labelled = (label: string) => element.querySelector(`[aria-label="${label}"]`);
  return { element, store, click, button, labelled };
}

describe('LogoEditorComponent', () => {
  it('draws the LOGO with its screen, and opens its program from «Programar»', async () => {
    const { element, click, button } = await render();
    expect(element.querySelectorAll('app-panel .logo-bit')).toHaveLength(12);
    await click(button('Programar U1'));
    expect(element.querySelector('app-logo-editor h2')?.textContent).toContain('Programa de U1');
  });

  it('builds a program with the palette and the pins, tries it out and loads it', async () => {
    const { element, store, click, button, labelled } = await render();
    await click(button('Programar U1'));
    await click(button('Entrada (I)'));
    await click(button('NOT'));
    await click(button('Salida (Q)'));
    expect(
      [...element.querySelectorAll('app-logo-editor .block .name')].map((t) => t.textContent),
    ).toEqual(['I1', 'B002', 'Q1']);
    await click(labelled('Salida de I1'), 'pointerdown');
    await click(labelled('Entrada 1 de B002'), 'pointerdown');
    await click(labelled('Salida de B002'), 'pointerdown');
    await click(labelled('Entrada 1 de Q1'), 'pointerdown');
    expect(element.querySelectorAll('app-logo-editor path.link')).toHaveLength(2);
    await click(button('Simular'));
    expect(element.querySelector('app-logo-editor .lamp')?.classList.contains('on')).toBe(true);
    await click(button('I1'));
    expect(element.querySelector('app-logo-editor .lamp')?.classList.contains('on')).toBe(false);
    expect(element.querySelectorAll('app-logo-editor path.link.on')).toHaveLength(1);
    await click(button('Guardar en el LOGO'));
    expect(programOf(store.assembly(), 'd1').blocks).toHaveLength(3);
    await click(button('Cerrar'));
    expect(element.querySelector('app-logo-editor')).toBeNull();
  });

  it('edits the parameters of the selected block and deletes it with the key', async () => {
    const { element, click, button, labelled } = await render();
    await click(button('Programar U1'));
    await click(button('Retardo a la conexión'));
    const field = element.querySelector<HTMLInputElement>('app-logo-editor .side input');
    if (field === null) {
      throw new Error('no field');
    }
    field.value = '7,5';
    await click(field, 'change');
    expect(element.querySelector('app-logo-editor .params')?.textContent).toContain('7,5 s');
    field.value = '-1';
    await click(field, 'change');
    expect(element.querySelector('app-logo-editor .message')?.textContent).toContain(
      'fuera de rango',
    );
    expect(labelled('Retardo a la conexión B001')).not.toBeNull();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
    await click(null);
    expect(element.querySelectorAll('app-logo-editor .block')).toHaveLength(0);
    expect(element.querySelector('app-panel g[app-device]')).not.toBeNull();
  });

  it('fills the screen and zooms the canvas with its buttons and with Ctrl and the wheel', async () => {
    const { element, click, button } = await render();
    await click(button('Programar U1'));
    const zoomIn = element.querySelector('app-logo-editor [aria-label="Acercar"]');
    const svg = element.querySelector('app-logo-editor svg');
    const width = () => Number(svg?.getAttribute('width'));
    const start = width();
    expect(button('100 %')).toBeDefined();
    await click(zoomIn);
    expect(button('125 %')).toBeDefined();
    expect(width()).toBeGreaterThan(start);
    await click(button('125 %'));
    expect(width()).toBe(start);
    const scroller = element.querySelector('app-logo-editor .scroller');
    scroller?.dispatchEvent(
      new WheelEvent('wheel', { deltaY: 100, ctrlKey: true, cancelable: true }),
    );
    await click(null);
    expect(width()).toBeLessThan(start);
    scroller?.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, cancelable: true }));
    await click(null);
    expect(button('80 %')).toBeDefined();
  });
});
