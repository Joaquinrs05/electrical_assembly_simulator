import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL, programOf } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { ASSEMBLY_STORAGE } from '../browser-storage';
import { FRAME_SCHEDULER } from '../frame-scheduler';
import { WorkbenchPage } from '../workbench-page';
import { LogoEditorStore } from './logo-editor-store';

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

  it('explains a block when it is added or selected: what it does, its letters and its pins', async () => {
    const { element, click, button } = await render();
    await click(button('Programar U1'));
    const help = () => element.querySelector('.block-help')?.textContent ?? '';
    expect(button('Estado 0 (lo)')?.title).toContain('Vale siempre 0');
    await click(button('Estado 0 (lo)'));
    expect(help()).toContain('lo = low');
    expect(help()).toContain('Vale siempre 0');
    await click(button('Relé autoenclavador (RS)'));
    expect(help()).toContain('R = Reset');
    const pins = [...element.querySelectorAll('.block-help dt')].map((pin) => pin.textContent);
    expect(pins).toEqual(['S', 'R']);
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

  it('lists the 63 blocks of LOGO!Soft, and finds one by part of its name without accents', async () => {
    const { element, click, button } = await render();
    await click(button('Programar U1'));
    const blocks = () => element.querySelectorAll('app-logo-editor .palette button').length;
    expect(blocks()).toBe(63);
    const search = element.querySelector<HTMLInputElement>('app-logo-editor .palette input');
    if (search === null) {
      throw new Error('no search');
    }
    search.value = 'cronometro';
    await click(search, 'input');
    expect(blocks()).toBe(1);
    search.value = 'nada de nada';
    await click(search, 'input');
    expect(element.querySelector('app-logo-editor .palette')?.textContent).toContain(
      'Ningún bloque se llama así',
    );
  });

  it('adds every block, draws it and shows its parameters', async () => {
    const { element, click, button } = await render();
    await click(button('Programar U1'));
    for (const item of element.querySelectorAll('app-logo-editor .palette button')) {
      await click(item);
      expect(element.querySelector('app-logo-editor .side h3')?.textContent).toContain(
        item.textContent.trim(),
      );
    }
    expect(element.querySelectorAll('app-logo-editor .block')).toHaveLength(63);
    expect(element.querySelectorAll('app-logo-editor .pin.output')).toHaveLength(59);
    await click(button('Simular'));
    expect(element.querySelector('app-logo-test .screen')).not.toBeNull();
  });

  it('edits days, times, choices and the block a value comes from', async () => {
    const { element, click, button, labelled } = await render();
    await click(button('Programar U1'));
    await click(button('Temporizador semanal'));
    const field = (index: number) =>
      element.querySelectorAll<HTMLInputElement | HTMLSelectElement>(
        'app-logo-params input, app-logo-params select',
      )[index];
    const write = async (index: number, value: string) => {
      const input = field(index);
      if (input !== undefined) {
        input.value = value;
        await click(input, 'change');
      }
    };
    await click(labelled('Días de la Leva 1')?.querySelector('button'));
    await write(0, '08:30');
    await write(1, '15:00');
    const summary = () =>
      [...element.querySelectorAll('app-logo-editor .params')].map((text) =>
        text.textContent.trim(),
      );
    expect(summary()).toEqual(['L 08:30-15:00']);
    await click(button('Contador adelante/atrás'));
    await click(button('Instrucción aritmética'));
    expect(summary()[2]).toBe('((0+0)+0)+0');
    const source = labelled('De dónde sale V1') as HTMLSelectElement | null;
    if (source === null) {
      throw new Error('no source');
    }
    source.value = 'B002';
    await click(source, 'change');
    expect(summary()[2]).toBe('((B002+0)+0)+0');
    const refused = element.querySelector<HTMLInputElement>('app-logo-params input');
    if (refused === null) {
      throw new Error('no input');
    }
    refused.value = 'muchos';
    await click(refused, 'change');
    expect(element.querySelector('app-logo-editor .message')?.textContent).toContain(
      'fuera de rango',
    );
    expect(refused.value).toBe('0');
  });

  it('tries analog inputs, keys and messages out, and skips time ahead', async () => {
    const { element, click, button, labelled } = await render();
    await click(button('Programar U1'));
    for (const name of ['Entrada analógica (AI)', 'Conmutador analógico de valor umbral']) {
      await click(button(name));
    }
    await click(button('Texto de aviso'));
    const text = element.querySelector('textarea');
    if (text === null) {
      throw new Error('no text');
    }
    text.value = 'Nivel {B001}';
    await click(text, 'change');
    await click(labelled('Salida de AI1'), 'pointerdown');
    await click(labelled('Entrada Ax de B002'), 'pointerdown');
    await click(labelled('Salida de B002'), 'pointerdown');
    await click(labelled('Entrada En de B003'), 'pointerdown');
    expect(element.querySelector('app-logo-editor path.link.analog')).not.toBeNull();
    await click(button('Tecla de cursor (C)'));
    await click(button('Temporizador anual'));
    await click(button('Simular'));
    const slider = element.querySelector<HTMLInputElement>('app-logo-test input[type=range]');
    if (slider === null) {
      throw new Error('no slider');
    }
    slider.value = '345';
    await click(slider, 'input');
    expect(element.querySelector('app-logo-test')?.textContent).toContain('3,45 V');
    expect(element.querySelector('app-logo-test .screen')?.textContent).toBe('Nivel 345');
    expect(element.querySelector('app-logo-test')?.textContent).toContain('2026-01-05 08:00:00');
    await click(button('+1 h'));
    expect(element.querySelector('app-logo-test')?.textContent).toContain('2026-01-05 09:00:00');
    const key = element.querySelector('app-logo-test [aria-label="Tecla ▲"]');
    await click(key, 'pointerdown');
    expect(key?.getAttribute('aria-pressed')).toBe('true');
    await click(key, 'pointerup');
    expect(key?.getAttribute('aria-pressed')).toBe('false');
  });

  it('refuses an analog value in a digital pin, and says what to do', async () => {
    const { element, click, button, labelled } = await render();
    await click(button('Programar U1'));
    await click(button('Entrada analógica (AI)'));
    await click(button('AND'));
    await click(labelled('Salida de AI1'), 'pointerdown');
    await click(labelled('Entrada 1 de B002'), 'pointerdown');
    expect(element.querySelector('app-logo-editor .message')?.textContent).toContain(
      'Esa entrada es digital',
    );
  });

  it('unfolds the palette on a phone, and folds it once a block is chosen', async () => {
    const { element, click, button } = await render();
    await click(button('Programar U1'));
    const open = () =>
      element.querySelector('app-logo-editor .palette')?.classList.contains('open');
    expect(open()).toBe(false);
    await click(button('Bloques'));
    expect(open()).toBe(true);
    await click(button('AND'));
    expect(open()).toBe(false);
  });

  it('zooms the canvas with two fingers, also when they land on a block', async () => {
    const { element, click, button } = await render();
    await click(button('Programar U1'));
    await click(button('AND'));
    const program = TestBed.inject(LogoEditorStore).program();
    const touch = async (target: EventTarget | null, type: string, id: number, x: number) => {
      const at = { pointerId: id, pointerType: 'touch', clientX: x, clientY: 100, bubbles: true };
      target?.dispatchEvent(new PointerEvent(type, at));
      await click(null);
    };
    await touch(element.querySelector('app-logo-editor .block .body'), 'pointerdown', 1, 100);
    await touch(element.querySelector('app-logo-editor .grid'), 'pointerdown', 2, 200);
    await touch(window, 'pointermove', 2, 300);
    expect(button('200 %')).toBeDefined();
    await touch(window, 'pointerup', 1, 100);
    await touch(window, 'pointerup', 2, 300);
    expect(TestBed.inject(LogoEditorStore).program()).toBe(program);
  });
});
