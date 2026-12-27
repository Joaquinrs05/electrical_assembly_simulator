import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  deviceBox,
  deviceDef,
  keepOnPlate,
  panelOf,
  setRoute,
  wireRoutes,
  type Assembly,
  type Box,
  type Point,
} from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { MultimeterComponent } from '../multimeter/multimeter';
import { MultimeterStore } from '../multimeter/multimeter-store';
import { ProbesComponent } from '../multimeter/probes';
import { SimulationStore } from '../simulation-store';
import { WorkOrderStore } from '../work-order/work-order-store';
import { LIVE_STYLE } from '../texts';
import { DeviceComponent } from '../device/device';
import { PlateComponent } from '../plate/plate';
import { RouteHandlesComponent } from '../route-handles/route-handles';
import { WireComponent } from '../wire/wire';
import { followSize } from './follow-size';
import { LayoutEditor } from './layout-editor';
import { PanelPicks } from './panel-picks';
import { PlateView } from './plate-view';
import { deviceViews, jumperViews, wireEnd, wireViews } from './scene';
import { centreOf, clientOf, type DeviceDrag, type Gesture, type PanOver } from './gestures';
import { distance } from './view';

/** A press that moves less than this, in pixels, is a tap, not a drag. */
const DRAG_THRESHOLD_PX = 5;
/** The same for a finger, and for a tap on the parts bin. */
const TAP_TOLERANCE_PX = 10;
/** Pressed for as long as a finger is on it, so that finger neither pans nor pinches. */
const MOMENTARY_PART = '.momentary, .momentary *';
/** What answers to a click and keeps its presses to itself. */
const CONTROL = '.actuator, .terminal, .slot, .jumper, .wire, .function-switch';

/**
 * The mounting plate, drawn to scale in millimetres, with everything on it. It turns pointer
 * gestures into store actions: drag devices, pan, zoom, and drop devices from the parts bin.
 *
 * On a touch screen one finger pans from wherever it lands, two fingers zoom, and a device is
 * dragged only once it is selected, like a rail: on a phone the devices fill the screen.
 */
@Component({
  selector: 'app-panel',
  imports: [
    DeviceComponent,
    MultimeterComponent,
    PlateComponent,
    ProbesComponent,
    RouteHandlesComponent,
    WireComponent,
  ],
  templateUrl: './panel.html',
  styleUrl: './panel.scss',
  host: {
    '(window:pointermove)': 'onPointerMove($event)',
    '(window:pointerup)': 'onPointerUp($event)',
    '(window:pointercancel)': 'onPointerCancel($event)',
  },
})
export class PanelComponent {
  protected readonly store = inject(AssemblyStore);
  protected readonly simulation = inject(SimulationStore);
  private readonly workOrders = inject(WorkOrderStore);
  protected readonly meter = inject(MultimeterStore);
  protected readonly picks = inject(PanelPicks);
  private readonly layoutEditor = inject(LayoutEditor);
  protected readonly legend = Object.values(LIVE_STYLE);
  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  protected readonly view = new PlateView(() => this.svg().nativeElement, this.store.layout());
  private readonly destroyRef = inject(DestroyRef);
  private readonly pointer = signal<Point | null>(null);
  private readonly gesture = signal<Gesture | null>(null);
  private readonly routeDraft = signal<{ id: string; bends: readonly Point[] } | null>(null);

  /** Where a dragged device would land now; it is drawn there, and its wires follow it. */
  private readonly dragPreview = computed(() => {
    const gesture = this.gesture();
    const pointer = this.pointer();
    if (gesture?.kind !== 'device' || !gesture.moved || pointer === null) {
      return null;
    }
    return this.store.previewMove(gesture.id, centreOf(gesture, pointer, this.store.assembly()));
  });

  /** The assembly with the wire being bent by hand where the pointer has it. */
  private readonly routed = computed<Assembly>(() => {
    const assembly = this.layoutEditor.preview() ?? this.store.assembly();
    const draft = this.routeDraft();
    if (draft === null) {
      return assembly;
    }
    const bends = keepOnPlate(draft.bends, panelOf(assembly));
    const result = setRoute(assembly, draft.id, bends);
    return result.ok ? result.value : assembly;
  });

  /** The assembly as drawn: the real one, or as a dragged rail, duct, wire or device leaves it. */
  protected readonly shown = computed<Assembly>(() => {
    const assembly = this.routed();
    const preview = this.dragPreview();
    if (preview === null) {
      return assembly;
    }
    const devices = assembly.devices.map((device) => (device.id === preview.id ? preview : device));
    return { ...assembly, devices };
  });

  /** The plate as drawn, with its rails and ducts. */
  protected readonly plate = computed(() => panelOf(this.shown()));

  protected readonly devices = computed(() =>
    deviceViews(this.shown(), {
      selection: this.store.selection(),
      pending: this.store.pending(),
      overloaded: this.store.overloaded(),
      simulation: this.simulation.simulation(),
      stateOf: (device) => this.simulation.stateOf(device),
      flaggedOn: (device) => this.workOrders.flaggedOn(device),
    }),
  );

  protected readonly wires = computed(() => {
    const showVoltage = this.simulation.showVoltage();
    return wireViews(this.shown(), {
      selection: this.store.selection(),
      describe: (ref) => this.store.describe(ref),
      liveAt: (ref) => (showVoltage ? this.simulation.potentialAt(ref) : null),
      routes: wireRoutes(this.shown(), this.plate()),
    });
  });

  /** The selected wire, to place by hand, unless the panel is locked. */
  protected readonly editedWire = computed(() =>
    this.store.locked() ? null : (this.wires().find((item) => item.selected) ?? null),
  );

  protected readonly jumpers = computed(() => jumperViews(this.shown(), this.store.selection()));

  /** The device from the parts bin, drawn where it would land. */
  protected readonly placingGhost = computed(() => {
    const pointer = this.pointer();
    const device = pointer === null ? null : this.store.previewPlacement(pointer);
    return device === null
      ? null
      : { def: deviceDef(device.type), box: deviceBox(device, this.plate()), label: device.label };
  });

  /** A dashed line from the first terminal of a wire to the pointer. */
  protected readonly pendingLine = computed(() => {
    const pending = this.store.pending();
    const pointer = this.pointer();
    if (pending?.kind !== 'terminal' || pointer === null) {
      return null;
    }
    const start = wireEnd(this.shown(), pending.ref);
    return start === null ? null : { from: start.point, to: pointer };
  });

  constructor() {
    // Captured, because devices, terminals and wires keep their presses to themselves.
    afterNextRender(() => {
      this.svg().nativeElement.addEventListener('pointerdown', this.onFingerDown.bind(this), {
        capture: true,
      });
      this.view.start(this.store.layout());
      // As when the phone is turned.
      followSize(this.svg().nativeElement, this.destroyRef, () => {
        this.view.resize(this.svg().nativeElement.getBoundingClientRect(), this.store.layout());
      });
    });
  }

  protected onPlatePointerDown(event: PointerEvent): void {
    this.startPan(event, 'plate');
  }

  protected onDeviceGrab(id: string, box: Box, event: PointerEvent): void {
    const point = this.view.toPlate(clientOf(event));
    if (point === null || !this.draggable(id, event)) {
      this.startPan(event, { device: id });
      return;
    }
    const grab = { x: point.x - box.x, y: point.y - box.y };
    this.gesture.set({ kind: 'device', id, grab, start: clientOf(event), moved: false });
  }

  protected onPointerMove(event: PointerEvent): void {
    const client = clientOf(event);
    this.pointer.set(this.view.toPlate(client));
    const pinching = this.view.moveFinger(event);
    const gesture = this.gesture();
    if (pinching || gesture === null) {
      return;
    }
    const threshold = event.pointerType === 'touch' ? TAP_TOLERANCE_PX : DRAG_THRESHOLD_PX;
    const moved = gesture.moved || distance(client, gesture.start) > threshold;
    if (moved !== gesture.moved) {
      this.gesture.set({ ...gesture, moved });
    }
    if (gesture.kind === 'pan' && moved) {
      this.view.pan(gesture, client);
    }
  }

  protected onPointerUp(event: PointerEvent): void {
    this.view.liftFinger(event);
    const gesture = this.gesture();
    this.gesture.set(null);
    if (this.finishBinDrag(event)) {
      return;
    }
    if (gesture?.kind === 'pan' && !gesture.moved) {
      this.tap(gesture.over, event);
    }
    if (gesture?.kind === 'device') {
      this.finishDeviceDrag(gesture, event);
    }
  }

  /** The browser took the pointer over, as when the parts bin is scrolled with a finger. */
  protected onPointerCancel(event: PointerEvent): void {
    this.view.liftFinger(event);
    this.gesture.set(null);
    if (this.store.placingFrom() !== null) {
      this.store.cancel();
    }
  }

  protected hold(event: Event): void {
    event.stopPropagation();
  }

  /** Places a wire through the bends it was dragged to. */
  protected route(id: string, bends: Point[]): void {
    if (this.view.pinching) {
      return;
    }
    this.store.change((assembly) => setRoute(assembly, id, keepOnPlate(bends, this.plate())));
  }

  /** Draws a wire through the bends it is being dragged to, without changing the assembly yet. */
  protected previewRoute(id: string, bends: Point[] | null): void {
    this.routeDraft.set(bends === null || this.view.pinching ? null : { id, bends });
  }

  protected selectJumper(id: string, event: Event): void {
    event.stopPropagation();
    this.store.select({ kind: 'jumper', id });
  }

  /**
   * A finger goes down on the panel, seen before whatever it lands on. The second one starts a
   * pinch, and stops what the first was doing.
   */
  private onFingerDown(event: PointerEvent): void {
    const target = event.target instanceof Element ? event.target : null;
    if (event.pointerType !== 'touch' || target === null || target.matches(MOMENTARY_PART)) {
      return;
    }
    if (this.view.pressFinger(event)) {
      event.stopPropagation();
      this.gesture.set(null);
      this.layoutEditor.cancel();
      this.routeDraft.set(null);
    } else if (target.closest(CONTROL) !== null) {
      this.startPan(event, 'control');
    }
  }

  private startPan(event: PointerEvent, over: PanOver): void {
    const start = clientOf(event);
    const [view, mmPerPx] = [this.view.current(), this.view.mmPerPx()];
    this.gesture.set({ kind: 'pan', over, start, view, mmPerPx, moved: false });
  }

  /** Whether a press on a device drags it, instead of panning the view. */
  private draggable(id: string, event: PointerEvent): boolean {
    if (this.store.locked() || this.store.placing() !== null || this.picks.guessing()) {
      return false;
    }
    const selection = this.store.selection();
    return event.pointerType !== 'touch' || (selection?.kind === 'device' && selection.id === id);
  }

  /** A press that did not move: it places the device in hand, or picks what is under it. */
  private tap(over: PanOver, event: PointerEvent): void {
    const point = this.view.toPlate(clientOf(event));
    if (over === 'control') {
      return;
    }
    if (this.store.placing() !== null) {
      if (point !== null) {
        this.store.placeAt(point);
      }
    } else if (over === 'plate') {
      this.store.select(null);
      this.store.cancel();
    } else {
      this.picks.device(over.device);
    }
  }

  private finishDeviceDrag(gesture: DeviceDrag, event: PointerEvent): void {
    const point = this.view.toPlate(clientOf(event));
    if (!gesture.moved || point === null) {
      this.picks.device(gesture.id);
      return;
    }
    this.store.moveTo(gesture.id, centreOf(gesture, point, this.store.assembly()));
  }

  /** A drag that started in the parts bin ends here: dropped on the panel, or turned into a tap. */
  private finishBinDrag(event: PointerEvent): boolean {
    const from = this.store.placingFrom();
    if (this.store.placing() === null || from === null) {
      return false;
    }
    const client = clientOf(event);
    const point = this.view.toPlate(client);
    if (point !== null && this.isOverPanel(client)) {
      this.store.placeAt(point);
    } else if (distance(client, from) < TAP_TOLERANCE_PX) {
      this.store.keepPlacing();
    } else {
      this.store.cancel();
    }
    return true;
  }

  private isOverPanel(client: Point): boolean {
    const rect = this.svg().nativeElement.getBoundingClientRect();
    const insideX = client.x >= rect.left && client.x <= rect.right;
    return insideX && client.y >= rect.top && client.y <= rect.bottom;
  }
}
