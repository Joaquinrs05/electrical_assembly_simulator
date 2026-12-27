import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { ASSEMBLY_STORAGE } from '../browser-storage';
import { FRAME_SCHEDULER } from '../frame-scheduler';
import { PanelComponent } from './panel';

interface Finger {
  readonly id?: number;
  readonly x: number;
  readonly y: number;
}

/** The panel with a breaker, a push button and a selector on it, and none of them selected. */
async function render() {
  TestBed.configureTestingModule({
    imports: [PanelComponent],
    providers: [
      { provide: ASSEMBLY_STORAGE, useValue: null },
      { provide: FRAME_SCHEDULER, useValue: null },
    ],
  });
  const store = TestBed.inject(AssemblyStore);
  const railY = CLASS_PANEL.rails[0]?.y ?? Number.NaN;
  for (const [index, type] of (['mcb-2p', 'np9-green', 'selector-2p'] as const).entries()) {
    store.startPlacing(type);
    store.placeAt({ x: 100 + index * 60, y: railY });
  }
  store.select(null);
  const fixture = TestBed.createComponent(PanelComponent);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const find = (selector: string): Element => {
    const found = element.querySelector(selector);
    if (found === null) {
      throw new Error(`Nothing matches ${selector}`);
    }
    return found;
  };
  const touch = async (target: Element | Window, type: string, { id = 1, x, y }: Finger) => {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: id,
        pointerType: 'touch',
        clientX: x,
        clientY: y,
      }),
    );
    await fixture.whenStable();
  };
  const viewBox = () => find('svg.panel').getAttribute('viewBox');
  return { store, find, touch, viewBox };
}

const HOUSING = 'g[app-device][layer="body"] .housing';

describe('PanelComponent with a finger', () => {
  it('moves a lever and a selector, whose click comes when the finger is already gone', async () => {
    const { find, touch } = await render();
    await touch(find('[aria-label^="Palanca de Q1"]'), 'click', { x: 0, y: 0 });
    expect(find('[aria-label^="Palanca de Q1"]').getAttribute('aria-label')).toBe(
      'Palanca de Q1: subida',
    );
    await touch(find('[aria-label^="Selector"]'), 'click', { x: 0, y: 0 });
    expect(find('[aria-label^="Selector"]').getAttribute('aria-checked')).toBe('true');
  });

  it('zooms with two fingers, also when they land on a device', async () => {
    const { find, touch, viewBox } = await render();
    const before = viewBox();
    const housing = [...find('svg.panel').querySelectorAll(HOUSING)][1] ?? find(HOUSING);
    await touch(housing, 'pointerdown', { id: 1, x: 100, y: 100 });
    await touch(find('.terminal'), 'pointerdown', { id: 2, x: 120, y: 100 });
    await touch(window, 'pointermove', { id: 2, x: 140, y: 100 });
    expect(viewBox()).not.toBe(before);
    expect(viewBox()?.split(' ')[2]).toBe('420.0');
  });

  it('pans over a device or a terminal instead of dragging or wiring it', async () => {
    const { store, find, touch, viewBox } = await render();
    const devices = store.assembly().devices;
    const [body] = [...find('svg.panel').querySelectorAll(HOUSING)].slice(1);
    for (const target of [body ?? find(HOUSING), find('.terminal')]) {
      const before = viewBox();
      await touch(target, 'pointerdown', { x: 100, y: 100 });
      await touch(window, 'pointermove', { x: 60, y: 100 });
      await touch(window, 'pointerup', { x: 60, y: 100 });
      expect(viewBox()).not.toBe(before);
    }
    expect(store.assembly().devices).toBe(devices);
    expect(store.selection()).toBeNull();
  });

  it('selects a device with a tap', async () => {
    const { store, find, touch } = await render();
    const [, breaker] = find('svg.panel').querySelectorAll(HOUSING);
    await touch(breaker ?? find(HOUSING), 'pointerdown', { x: 100, y: 100 });
    await touch(window, 'pointerup', { x: 103, y: 101 });
    expect(store.selection()).toEqual({ kind: 'device', id: 'd1' });
  });

  it('keeps the first end of a wire while the panel is moved, and until the second tap', async () => {
    const { store, find, touch } = await render();
    store.pickTerminal({ device: 'd1', terminal: '2' });
    await touch(find('.plate'), 'pointerdown', { x: 100, y: 100 });
    await touch(window, 'pointermove', { x: 60, y: 100 });
    await touch(window, 'pointerup', { x: 60, y: 100 });
    await touch(find('.terminal'), 'pointerdown', { x: 100, y: 100 });
    await touch(window, 'pointerup', { x: 100, y: 100 });
    expect(store.pending()).toEqual({ kind: 'terminal', ref: { device: 'd1', terminal: '2' } });
  });

  it('drops the device in hand when the parts bin was only being scrolled', async () => {
    const { store, touch } = await render();
    store.startPlacing('jd9', { x: 10, y: 700 });
    await touch(window, 'pointercancel', { x: 60, y: 700 });
    expect(store.placing()).toBeNull();
  });

  it('keeps a device picked with a tap in hand, whatever the browser does with a later finger', async () => {
    const { store, touch } = await render();
    store.startPlacing('jd9');
    await touch(window, 'pointercancel', { x: 60, y: 700 });
    expect(store.placing()).toBe('jd9');
  });
});
