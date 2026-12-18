import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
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
import { LayoutEditor } from './layout-editor';
import { PanelPicks } from './panel-picks';
import { deviceViews, jumperViews, wireEnd, wireViews } from './scene';
import {
  centreOf,
  clientOf,
  viewCentre,
  type DeviceDrag,
  type Gesture,
  type Pinch,
} from './gestures';
import { distance, fullView, panned, screenMatrix, toPlate, zoomed } from './view';

const ZOOM_STEP = 1.25;
/** A press that moves less than this, in pixels, is a tap, not a drag. */
const DRAG_THRESHOLD_PX = 5;
const TAP_TOLERANCE_PX = 10;

/**
 * The mounting plate, drawn to scale in millimetres, with everything on it. It turns pointer
 * gestures into store actions: drag devices, pan, zoom, and drop devices from the parts bin.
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
  private readonly view = signal<Box>(fullView(this.store.layout()));
  private readonly pointer = signal<Point | null>(null);
  private readonly gesture = signal<Gesture | null>(null);
  private readonly touches = new Map<number, Point>();
  private pinch: Pinch | null = null;

  protected readonly viewBox = computed(() => {
    const { x, y, width, height } = this.view();
    return [x, y, width, height].map((value) => value.toFixed(1)).join(' ');
  });

  /** Where a dragged device would land now; it is drawn there, and its wires follow it. */
  private readonly dragPreview = computed(() => {
    const gesture = this.gesture();
    const pointer = this.pointer();
    if (gesture?.kind !== 'device' || !gesture.moved || pointer === null) {
      return null;
    }
    return this.store.previewMove(gesture.id, centreOf(gesture, pointer, this.store.assembly()));
  });

  /** The assembly as drawn: the real one, or as a dragged rail, duct or device leaves it. */
  protected readonly shown = computed<Assembly>(() => {
    const assembly = this.layoutEditor.preview() ?? this.store.assembly();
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

  protected onPlatePointerDown(event: PointerEvent): void {
    const client = clientOf(event);
    if (event.pointerType === 'touch') {
      this.touches.set(event.pointerId, client);
      if (this.touches.size > 1) {
        this.gesture.set(null);
        return;
      }
    }
    const point = this.toPanel(client);
    if (point === null) {
      return;
    }
    if (this.store.placing() !== null) {
      this.store.placeAt(point);
      return;
    }
    const mmPerPx = this.mmPerPx();
    this.gesture.set({ kind: 'pan', start: client, view: this.view(), mmPerPx, moved: false });
  }

  protected onDeviceGrab(id: string, box: Box, event: PointerEvent): void {
    if (this.picks.device(id)) {
      return;
    }
    const point = this.toPanel(clientOf(event));
    if (this.store.locked()) {
      this.store.select({ kind: 'device', id });
      return;
    }
    if (point === null || this.store.placing() !== null) {
      return;
    }
    const grab = { x: point.x - box.x, y: point.y - box.y };
    this.gesture.set({ kind: 'device', id, grab, start: clientOf(event), moved: false });
  }

  protected onPointerMove(event: PointerEvent): void {
    const client = clientOf(event);
    this.pointer.set(this.toPanel(client));
    if (this.touches.has(event.pointerId)) {
      this.touches.set(event.pointerId, client);
      if (this.zoomByPinch()) {
        return;
      }
    }
    const gesture = this.gesture();
    if (gesture === null) {
      return;
    }
    const moved = gesture.moved || distance(client, gesture.start) > DRAG_THRESHOLD_PX;
    if (moved !== gesture.moved) {
      this.gesture.set({ ...gesture, moved });
    }
    if (gesture.kind === 'pan' && moved) {
      const dx = (client.x - gesture.start.x) * gesture.mmPerPx;
      const dy = (client.y - gesture.start.y) * gesture.mmPerPx;
      this.view.set(panned(gesture.view, dx, dy));
    }
  }

  protected onPointerUp(event: PointerEvent): void {
    this.releaseTouch(event.pointerId);
    const gesture = this.gesture();
    this.gesture.set(null);
    if (this.finishBinDrag(event)) {
      return;
    }
    if (gesture?.kind === 'pan' && !gesture.moved) {
      this.store.select(null);
      this.store.cancel();
    }
    if (gesture?.kind === 'device') {
      this.finishDeviceDrag(gesture, event);
    }
  }

  protected onPointerCancel(event: PointerEvent): void {
    this.releaseTouch(event.pointerId);
    this.gesture.set(null);
  }

  protected onWheel(event: WheelEvent): void {
    const point = this.toPanel(clientOf(event));
    if (point === null) {
      return;
    }
    event.preventDefault();
    this.view.set(zoomed(this.view(), event.deltaY > 0 ? ZOOM_STEP : 1 / ZOOM_STEP, point));
  }

  protected zoomIn(): void {
    this.view.set(zoomed(this.view(), 1 / ZOOM_STEP, viewCentre(this.view())));
  }

  protected zoomOut(): void {
    this.view.set(zoomed(this.view(), ZOOM_STEP, viewCentre(this.view())));
  }

  protected showAll(): void {
    this.view.set(fullView(this.plate()));
  }

  protected hold(event: Event): void {
    event.stopPropagation();
  }

  /** Places a wire through the bends it was dragged to. */
  protected route(id: string, bends: Point[]): void {
    this.store.change((assembly) => setRoute(assembly, id, keepOnPlate(bends, this.plate())));
  }

  protected selectJumper(id: string, event: Event): void {
    event.stopPropagation();
    this.store.select({ kind: 'jumper', id });
  }

  private finishDeviceDrag(gesture: DeviceDrag, event: PointerEvent): void {
    const point = this.toPanel(clientOf(event));
    if (!gesture.moved || point === null) {
      this.store.select({ kind: 'device', id: gesture.id });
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
    const point = this.toPanel(client);
    if (point !== null && this.isOverPanel(client)) {
      this.store.placeAt(point);
    } else if (distance(client, from) < TAP_TOLERANCE_PX) {
      this.store.keepPlacing();
    } else {
      this.store.cancel();
    }
    return true;
  }

  private zoomByPinch(): boolean {
    const [a, b, ...rest] = [...this.touches.values()];
    if (a === undefined || b === undefined || rest.length > 0) {
      this.pinch = null;
      return false;
    }
    const spread = distance(a, b);
    if (this.pinch === null) {
      const centre = this.toPanel({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      this.pinch = centre === null ? null : { spread, view: this.view(), centre };
      return true;
    }
    this.view.set(zoomed(this.pinch.view, this.pinch.spread / spread, this.pinch.centre));
    return true;
  }

  private releaseTouch(pointerId: number): void {
    this.touches.delete(pointerId);
    if (this.touches.size < 2) {
      this.pinch = null;
    }
  }

  /** Screen point to plate millimetres, or `null` where the browser cannot tell (as in tests). */
  private toPanel(client: Point): Point | null {
    return toPlate(this.svg().nativeElement, client);
  }

  private mmPerPx(): number {
    return 1 / (screenMatrix(this.svg().nativeElement)?.a ?? 1);
  }

  private isOverPanel(client: Point): boolean {
    const rect = this.svg().nativeElement.getBoundingClientRect();
    const insideX = client.x >= rect.left && client.x <= rect.right;
    return insideX && client.y >= rect.top && client.y <= rect.bottom;
  }
}
