import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL, PARTS_BIN, setRoute } from '../../core';
import { AssemblyStore } from './assembly-store';
import { ASSEMBLY_STORAGE, BrowserStorage, type AssemblyStorage } from './browser-storage';
import { FRAME_SCHEDULER } from './frame-scheduler';
import { START_STOP } from '../../core/cade-simu/test-cad';
import { WorkOrderStore } from './work-order/work-order-store';
import { WorkbenchPage } from './workbench-page';

const FULL: AssemblyStorage = {
  getItem: () => null,
  setItem: () => {
    throw new Error('Full');
  },
};

async function render(storage: AssemblyStorage | null = null): Promise<{
  element: HTMLElement;
  store: AssemblyStore;
  refresh: () => Promise<void>;
}> {
  TestBed.configureTestingModule({
    imports: [WorkbenchPage],
    providers: [
      { provide: ASSEMBLY_STORAGE, useValue: storage },
      { provide: FRAME_SCHEDULER, useValue: null },
    ],
  });
  const fixture = TestBed.createComponent(WorkbenchPage);
  await fixture.whenStable();
  return {
    element: fixture.nativeElement as HTMLElement,
    store: TestBed.inject(AssemblyStore),
    refresh: () => fixture.whenStable(),
  };
}

describe('WorkbenchPage', () => {
  it('lists every device of the class panel in the parts bin', async () => {
    const { element } = await render();
    expect(element.querySelectorAll('app-parts-bin .part:not(.extra)')).toHaveLength(
      PARTS_BIN.length,
    );
  });

  it('suggests the first step while the panel is empty', async () => {
    const { element } = await render();
    expect(element.querySelector('.status')?.textContent).toContain(
      'Empieza por el magnetotérmico',
    );
  });

  it('draws the devices and wires of the assembly on the panel', async () => {
    const { element, store, refresh } = await render();
    const railY = CLASS_PANEL.rails[0]?.y ?? Number.NaN;
    store.startPlacing('mcb-2p');
    store.placeAt({ x: 100, y: railY });
    store.startPlacing('np9-green');
    store.placeAt({ x: 200, y: railY });
    store.pickTerminal({ device: 'd1', terminal: '2' });
    store.pickTerminal({ device: 'd2', terminal: '13' });
    await refresh();
    const panel = element.querySelector('app-panel svg.panel');
    expect(panel?.querySelectorAll('g[app-device][layer="body"]')).toHaveLength(3);
    expect(panel?.querySelectorAll('g[app-wire]')).toHaveLength(1);
    expect(panel?.querySelector('g[app-wire] [aria-label]')?.getAttribute('aria-label')).toBe(
      'Cable negro de Q1:2 a S1:13',
    );
  });

  it('says that the work is not being saved', async () => {
    const { element, refresh } = await render(FULL);
    TestBed.inject(BrowserStorage).write('a key', 'a text');
    await refresh();
    expect(element.querySelector('.status .error')?.textContent).toContain(
      'No se puede guardar en este navegador',
    );
  });

  it('warns about a terminal with more than two wires', async () => {
    const { element, store, refresh } = await render();
    const railY = CLASS_PANEL.rails[0]?.y ?? Number.NaN;
    store.startPlacing('np9-green');
    store.placeAt({ x: 200, y: railY });
    for (const other of ['14', 'X1', 'X2']) {
      store.pickTerminal({ device: 'd1', terminal: '13' });
      store.pickTerminal({ device: 'd1', terminal: other });
    }
    await refresh();
    expect(element.querySelector('.status .warning')?.textContent).toContain(
      'S1:13 tiene 3 cables',
    );
  });

  it('offers the delay of the selected timer relay', async () => {
    const { element, store, refresh } = await render();
    const railY = CLASS_PANEL.rails[0]?.y ?? Number.NaN;
    store.startPlacing('timer');
    store.placeAt({ x: 200, y: railY });
    await refresh();
    const input = element.querySelector<HTMLInputElement>('.status .delay-setting input');
    expect(input?.value).toBe('3');
    expect(element.querySelector('.status .delay-setting')?.textContent).toContain('Tiempo de KT1');
  });

  it('renames the selected device from the status bar, and keeps its label when refused', async () => {
    const { element, store, refresh } = await render();
    const railY = CLASS_PANEL.rails[0]?.y ?? Number.NaN;
    store.startPlacing('np9-green');
    store.placeAt({ x: 200, y: railY });
    store.startPlacing('np9-red');
    store.placeAt({ x: 230, y: railY });
    store.select({ kind: 'device', id: 'd1' });
    await refresh();
    const input = element.querySelector<HTMLInputElement>('.status .label-setting input');
    expect(input?.value).toBe('S1');
    if (input === null) {
      return;
    }
    input.value = 'M';
    input.dispatchEvent(new Event('change'));
    await refresh();
    expect(store.assembly().devices.find((device) => device.id === 'd1')?.label).toBe('M');
    input.value = 's2';
    input.dispatchEvent(new Event('change'));
    await refresh();
    expect(input.value).toBe('M');
    expect(store.notice()?.text).toBe('Esa etiqueta ya la tiene otra pieza.');
  });

  it('shows the open work order with its schematic, its material and the check', async () => {
    const { element, refresh } = await render();
    TestBed.inject(WorkOrderStore).openText('Marcha-paro.cad', START_STOP);
    await refresh();
    const column = element.querySelector('app-work-order');
    expect(column?.querySelector('h2')?.textContent).toContain('Marcha-paro');
    expect(column?.querySelector('app-schematic svg')).not.toBeNull();
    expect(column?.querySelectorAll('.materials li').length).toBe(6);
    column?.querySelector<HTMLButtonElement>('.check .primary')?.click();
    await refresh();
    expect(column?.querySelector('.verdict')?.textContent).toContain('Falta material');
    expect(column?.querySelectorAll('.issues li').length).toBeGreaterThan(0);
  });

  it('says for each device of the schematic whether the panel has it', async () => {
    const { element, store, refresh } = await render();
    TestBed.inject(WorkOrderStore).openText('Marcha-paro.cad', START_STOP);
    store.startPlacing('relay-3co');
    store.placeAt({ x: 200, y: CLASS_PANEL.rails[0]?.y ?? Number.NaN });
    await refresh();
    const states = [...element.querySelectorAll('.materials li')].map((item) => [
      item.querySelector('.name')?.textContent.trim(),
      item.querySelector('.state')?.textContent.trim(),
    ]);
    expect(states).toContainEqual(['-K1', 'en el panel: K1']);
    expect(states).toContainEqual(['-H1', 'falta']);
    expect(states).toContainEqual(['·', 'falta']);
  });

  it('turns the function dial of the selected timer between on-delay and off-delay', async () => {
    const { element, store, refresh } = await render();
    store.startPlacing('timer');
    store.placeAt({ x: 200, y: CLASS_PANEL.rails[0]?.y ?? Number.NaN });
    await refresh();
    const dial = element.querySelector<HTMLSelectElement>('.status .mode-setting select');
    expect(dial?.value).toBe('on-delay');
    if (dial === null) {
      return;
    }
    dial.value = 'off-delay';
    dial.dispatchEvent(new Event('change'));
    await refresh();
    expect(store.assembly().devices.find((device) => device.type === 'timer')?.settings).toEqual({
      mode: 'off-delay',
    });
  });

  it('switches the function of a timer by clicking its function on the device itself', async () => {
    const { element, store, refresh } = await render();
    store.startPlacing('timer');
    store.placeAt({ x: 200, y: CLASS_PANEL.rails[0]?.y ?? Number.NaN });
    await refresh();
    const dial = () =>
      element.querySelector<SVGElement>('app-panel g[layer="controls"] .function-switch');
    expect(dial()?.getAttribute('aria-label')).toBe('Función de KT1: a la conexión');
    dial()?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await refresh();
    const timer = store.assembly().devices.find((device) => device.type === 'timer');
    expect(timer?.settings).toEqual({ mode: 'off-delay' });
    expect(dial()?.getAttribute('aria-label')).toBe('Función de KT1: a la desconexión');
  });

  it('adds rails and ducts from the parts bin, and sizes and takes off the one chosen', async () => {
    const { element, store, refresh } = await render();
    const count = (selector: string) => element.querySelectorAll(`app-panel ${selector}`).length;
    const button = (name: string) =>
      [...element.querySelectorAll<HTMLButtonElement>('app-parts-bin button')].find((item) =>
        item.textContent.includes(name),
      );
    expect([count('.rail'), count('.duct')]).toEqual([1, 2]);
    expect(element.querySelector('app-parts-bin .plate-size')?.textContent).toContain(
      '800 × 600 mm',
    );
    button('Carril DIN')?.click();
    await refresh();
    expect(count('.rail')).toBe(2);
    expect(store.selection()).toEqual({ kind: 'rail', id: '1' });
    expect(count('.grip.end')).toBe(2);
    button('Canaleta')?.click();
    await refresh();
    expect(count('.duct')).toBe(3);
    button('25 mm')?.click();
    await refresh();
    expect(store.layout().ducts[2]?.height).toBe(25);
    button('Quitar')?.click();
    await refresh();
    expect(count('.duct')).toBe(2);
    const rail = element.querySelector('app-panel .rail');
    const at = { bubbles: true, clientX: 10, clientY: 10 };
    rail?.dispatchEvent(new MouseEvent('pointerdown', at));
    rail?.dispatchEvent(new MouseEvent('click', at));
    await refresh();
    expect(store.selection()).toEqual({ kind: 'rail', id: '0' });
    expect(element.querySelector('app-parts-bin .chosen')?.textContent).toContain('Carril DIN 1');
  });

  it('sends a wire placed by hand back through the ducts, one or all of them', async () => {
    const { element, store, refresh } = await render();
    const railY = CLASS_PANEL.rails[0]?.y ?? Number.NaN;
    store.startPlacing('np9-green');
    store.placeAt({ x: 200, y: railY });
    store.startPlacing('np9-red');
    store.placeAt({ x: 300, y: railY });
    for (const [a, b] of [
      ['13', '11'],
      ['14', '12'],
    ] as const) {
      store.pickTerminal({ device: 'd1', terminal: a });
      store.pickTerminal({ device: 'd2', terminal: b });
    }
    store.change((assembly) => setRoute(assembly, 'w1', [{ x: 210, y: 250 }]));
    store.change((assembly) => setRoute(assembly, 'w2', [{ x: 210, y: 260 }]));
    store.select({ kind: 'wire', id: 'w1' });
    await refresh();
    const button = (text: string) =>
      [...element.querySelectorAll<HTMLButtonElement>('.status button')].find(
        (candidate) => candidate.textContent.trim() === text,
      );
    button('Por canaleta')?.click();
    await refresh();
    expect(store.assembly().wires.map((wire) => wire.route)).toEqual([
      undefined,
      [{ x: 210, y: 260 }],
    ]);
    button('Todos por canaleta')?.click();
    await refresh();
    expect(store.assembly().wires.every((wire) => wire.route === undefined)).toBe(true);
  });

  it('shows the next step in guided mode, and the best result of the exercise', async () => {
    const { element, refresh } = await render();
    TestBed.inject(WorkOrderStore).openText('Marcha-paro.cad', START_STOP);
    await refresh();
    const column = element.querySelector('app-work-order');
    const guided = [...(column?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(
      (button) => button.textContent.trim() === 'Guiado',
    );
    guided?.click();
    await refresh();
    expect(column?.querySelector('.hint')?.textContent).toContain('Siguiente paso: Falta');
    column?.querySelector<HTMLButtonElement>('.check .primary')?.click();
    await refresh();
    expect(column?.querySelector('.best')?.textContent).toContain('falta material');
  });

  it('goes from the schematic to the panel and back where only one of them fits', async () => {
    const { element, refresh } = await render();
    const orders = TestBed.inject(WorkOrderStore);
    expect(element.querySelector('.views')).toBeNull();
    orders.openText('Marcha-paro.cad', START_STOP);
    await refresh();
    const [panel, schematic] = element.querySelectorAll<HTMLButtonElement>('.views button');
    const folded = () => element.querySelector('app-work-order')?.classList.contains('folded');
    expect(schematic?.getAttribute('aria-pressed')).toBe('true');
    expect(folded()).toBe(false);
    panel?.click();
    await refresh();
    expect(panel?.getAttribute('aria-pressed')).toBe('true');
    expect(folded()).toBe(true);
  });

  it('keeps the issue being looked at beside the panel while the schematic is folded', async () => {
    const { element, refresh } = await render();
    const orders = TestBed.inject(WorkOrderStore);
    orders.openText('Marcha-paro.cad', START_STOP);
    orders.onTop.set(false);
    await refresh();
    const guide = () => element.querySelector('app-work-order .guide')?.textContent;
    expect(guide()).toBeUndefined();
    orders.check();
    await refresh();
    expect(guide()).toBe(element.querySelector('.issues button')?.textContent.trim());
    orders.guided.set(true);
    await refresh();
    expect(guide()).toContain('Siguiente paso: Falta');
  });
});
