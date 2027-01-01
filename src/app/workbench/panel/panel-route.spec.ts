import { TestBed } from '@angular/core/testing';
import { CLASS_PANEL, setRoute, type Point } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { ASSEMBLY_STORAGE } from '../browser-storage';
import { FRAME_SCHEDULER } from '../frame-scheduler';
import { fakeScreen, pointer } from '../test-screen';
import { PanelComponent } from './panel';

/**
 * The panel with a selected wire, from a push button to a breaker, with three bends placed by hand.
 * It ends on a terminal at a whole millimetre, so a bend can be dragged exactly in line with it.
 */
async function render() {
  let writes = 0;
  const storage = {
    getItem: () => null,
    setItem: () => {
      writes++;
    },
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: ASSEMBLY_STORAGE, useValue: storage },
      { provide: FRAME_SCHEDULER, useValue: null },
    ],
  });
  const store = TestBed.inject(AssemblyStore);
  const railY = CLASS_PANEL.rails[0]?.y ?? Number.NaN;
  for (const [index, type] of (['mcb-2p', 'np9-green'] as const).entries()) {
    store.startPlacing(type);
    store.placeAt({ x: 100 + index * 100, y: railY });
  }
  store.pickTerminal({ device: 'd2', terminal: '14' });
  store.pickTerminal({ device: 'd1', terminal: '2' });
  store.select({ kind: 'wire', id: 'w1' });
  const fixture = TestBed.createComponent(PanelComponent);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const all = (selector: string) => [...element.querySelectorAll(selector)];
  const read = (target: Element | undefined, name: string) => Number(target?.getAttribute(name));
  const stretches = all('.stretch');
  const to = { x: read(stretches.at(-1), 'x2'), y: read(stretches.at(-1), 'y2') };
  const from = { x: read(stretches[0], 'x1'), y: read(stretches[0], 'y1') };
  const bent: Point[] = [
    { x: from.x, y: 250 },
    { x: to.x, y: 250 },
    { x: to.x, y: 220 },
  ];
  store.change((assembly) => setRoute(assembly, 'w1', bent));
  await fixture.whenStable();
  writes = 0;
  return {
    store,
    bent,
    bends: () => all('.bend-reach'),
    drawn: () => all('.bend'),
    writes: () => writes,
    refresh: () => fixture.whenStable(),
  };
}

describe('PanelComponent: bending a wire by hand', () => {
  let removeScreen: () => void;
  beforeEach(() => {
    removeScreen = fakeScreen();
  });
  afterEach(() => {
    removeScreen();
  });

  /** Drags the last bend through three places. */
  async function dragThrice(view: Awaited<ReturnType<typeof render>>) {
    const bend = view.bends().at(-1);
    if (bend === undefined) {
      throw new Error('No bend');
    }
    pointer(bend, 'pointerdown', 0, 0);
    for (const x of [300, 310, 320]) {
      pointer(bend, 'pointermove', x, 230);
      await view.refresh();
    }
    return bend;
  }

  // A wide stroke around a small circle leaves a hole in Chrome; a dot of its own does not.
  it('puts under each bend a dot as wide as its stroke, for a finger to land on', async () => {
    const view = await render();
    const at = (circle: Element) =>
      `M${circle.getAttribute('cx') ?? ''} ${circle.getAttribute('cy') ?? ''}h0.01`;
    expect(view.bends().map((dot) => dot.getAttribute('d'))).toEqual(view.drawn().map(at));
    expect(view.bends().map((dot) => dot.nextElementSibling)).toEqual(view.drawn());
  });

  it('is dragged by the bend that shows as well as by what is around it', async () => {
    const view = await render();
    const bend = view.drawn().at(-1);
    if (bend === undefined) {
      throw new Error('No bend');
    }
    pointer(bend, 'pointerdown', 0, 0);
    pointer(bend, 'pointermove', 320, 230);
    pointer(bend, 'pointerup', 320, 230);
    await view.refresh();
    expect(view.writes()).toBe(1);
  });

  it('shows the wire as it is dragged and saves it once, on letting go', async () => {
    const view = await render();
    const bend = await dragThrice(view);
    expect(view.writes()).toBe(0);
    expect(view.drawn().map((item) => item.getAttribute('cx'))).toContain('320');
    pointer(bend, 'pointerup', 320, 230);
    await view.refresh();
    expect(view.writes()).toBe(1);
    expect(view.store.assembly().wires[0]?.route?.at(-1)).toEqual({ x: 320, y: 230 });
  });

  it('leaves the wire as it was when the gesture is cancelled', async () => {
    const view = await render();
    const bend = await dragThrice(view);
    pointer(bend, 'pointercancel', 320, 230);
    await view.refresh();
    expect(view.writes()).toBe(0);
    expect(view.store.assembly().wires[0]?.route).toEqual(view.bent);
    expect(view.drawn().map((item) => item.getAttribute('cx'))).not.toContain('320');
  });

  it('puts the wire back when it is let go of half way, as with Escape', async () => {
    const view = await render();
    await dragThrice(view);
    view.store.select(null);
    await view.refresh();
    pointer(window, 'pointerup', 320, 230);
    view.store.select({ kind: 'wire', id: 'w1' });
    await view.refresh();
    expect(view.writes()).toBe(0);
    expect(view.drawn().map((item) => item.getAttribute('cx'))).not.toContain('320');
  });

  it('saves it too when the bend under the finger goes, dragged onto its neighbour', async () => {
    const view = await render();
    const bend = view.bends().at(-1);
    const neighbour = view.bent[1];
    if (bend === undefined || neighbour === undefined) {
      throw new Error('No bend');
    }
    pointer(bend, 'pointerdown', 0, 0);
    pointer(bend, 'pointermove', neighbour.x, neighbour.y);
    await view.refresh();
    expect(bend.isConnected).toBe(false);
    pointer(window, 'pointerup', neighbour.x, neighbour.y);
    await view.refresh();
    expect(view.writes()).toBe(1);
  });
});
