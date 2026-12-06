import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import {
  EMPTY_ASSEMBLY,
  addDevice,
  addJumper,
  addWire,
  deviceDef,
  mountForDrop,
  moveDevice,
  overloadedTerminals,
  parseAssembly,
  removeDevice,
  removeJumper,
  removeWire,
  serializeAssembly,
  type Assembly,
  type AssemblyError,
  type Device,
  type DeviceType,
  type Point,
  type Result,
  type TerminalRef,
  type WireColor,
} from '../../core';
import { ASSEMBLY_ERROR_TEXT, PARSE_ERROR_TEXT } from './texts';

/** Where the assembly is kept between visits: `localStorage` in the browser, a fake in tests. */
export type AssemblyStorage = Pick<Storage, 'getItem' | 'setItem'>;

export const ASSEMBLY_STORAGE = new InjectionToken<AssemblyStorage | null>('ASSEMBLY_STORAGE', {
  providedIn: 'root',
  factory: () => (typeof localStorage === 'undefined' ? null : localStorage),
});

export const STORAGE_KEY = 'simulador-montaje/assembly';

/** What is selected on the panel. */
export interface Selection {
  readonly kind: 'device' | 'wire' | 'jumper';
  readonly id: string;
}

/** The first end of a wire or a jumper, waiting for the second one. */
export type Pending =
  | { readonly kind: 'terminal'; readonly ref: TerminalRef }
  | { readonly kind: 'slot'; readonly device: string };

/** A message for the status line. */
export interface Notice {
  readonly text: string;
  readonly tone: 'info' | 'error';
}

/** The assembly being built, and everything the user is doing with it. Saved on every change. */
@Injectable({ providedIn: 'root' })
export class AssemblyStore {
  private readonly storage = inject(ASSEMBLY_STORAGE);
  private readonly state = signal<Assembly>(EMPTY_ASSEMBLY);
  private readonly selected = signal<Selection | null>(null);
  private readonly pendingPick = signal<Pending | null>(null);
  private readonly placingType = signal<DeviceType | null>(null);
  private readonly placingDragFrom = signal<Point | null>(null);
  private readonly lastNotice = signal<Notice | null>(null);

  readonly assembly = this.state.asReadonly();
  readonly selection = this.selected.asReadonly();
  readonly pending = this.pendingPick.asReadonly();
  readonly placing = this.placingType.asReadonly();
  /** Screen point where a drag from the parts bin started, or `null` when the device was tapped. */
  readonly placingFrom = this.placingDragFrom.asReadonly();
  readonly notice = this.lastNotice.asReadonly();
  readonly wireColor = signal<WireColor>('black');
  readonly overloaded = computed(() => overloadedTerminals(this.state()));

  constructor() {
    this.restore();
  }

  /**
   * Picks a device from the parts bin; it goes where the user drops or taps next. `dragFrom` is the
   * screen point where a drag started, so that a short tap can be told apart from a drag.
   */
  startPlacing(type: DeviceType, dragFrom: Point | null = null): void {
    this.pendingPick.set(null);
    this.placingType.set(type);
    this.placingDragFrom.set(dragFrom);
    this.info(`Suelta «${deviceDef(type).name}» en un carril, o toca el panel donde va.`);
  }

  /** Turns a drag from the parts bin that ended outside the panel into a tap: the device stays in hand. */
  keepPlacing(): void {
    this.placingDragFrom.set(null);
  }

  /** Drops whatever is in hand and forgets the first end of a wire. */
  cancel(): void {
    this.placingType.set(null);
    this.placingDragFrom.set(null);
    this.pendingPick.set(null);
    this.lastNotice.set(null);
  }

  /** Where the device in hand would go if dropped with its centre at `centre`. */
  previewPlacement(centre: Point): Device | null {
    const type = this.placingType();
    const at = type === null ? null : mountForDrop(type, centre);
    if (type === null || at === null) {
      return null;
    }
    const result = addDevice(this.state(), { type, at });
    return result.ok ? result.value.added : null;
  }

  /** Drops the device in hand with its centre at `centre`. */
  placeAt(centre: Point): void {
    const type = this.placingType();
    if (type === null) {
      return;
    }
    const at = mountForDrop(type, centre);
    if (at === null) {
      this.error('Suelta la pieza sobre un carril DIN.');
      return;
    }
    const result = addDevice(this.state(), { type, at });
    if (this.apply(result)) {
      this.placingType.set(null);
      this.placingDragFrom.set(null);
      this.lastNotice.set(null);
      this.selected.set({ kind: 'device', id: result.value.added.id });
    }
  }

  /** Where a device would go if dragged so that its centre is at `centre`. */
  previewMove(id: string, centre: Point): Device | null {
    const device = this.device(id);
    const at = device === undefined ? null : mountForDrop(device.type, centre);
    if (at === null) {
      return null;
    }
    const result = moveDevice(this.state(), id, at);
    return result.ok ? (result.value.devices.find((other) => other.id === id) ?? null) : null;
  }

  /** Moves a device so that its centre is at `centre`. */
  moveTo(id: string, centre: Point): void {
    const device = this.device(id);
    const at = device === undefined ? null : mountForDrop(device.type, centre);
    if (at === null) {
      this.error('Suelta la pieza sobre un carril DIN.');
      return;
    }
    this.apply(moveDevice(this.state(), id, at));
  }

  /** First click starts a wire at a terminal; the second click on another terminal runs it. */
  pickTerminal(ref: TerminalRef): void {
    const pending = this.pendingPick();
    if (pending?.kind !== 'terminal') {
      this.placingType.set(null);
      this.placingDragFrom.set(null);
      this.pendingPick.set({ kind: 'terminal', ref });
      this.info(`Cable desde ${this.describe(ref)}: pincha el otro borne.`);
      return;
    }
    this.pendingPick.set(null);
    if (pending.ref.device === ref.device && pending.ref.terminal === ref.terminal) {
      this.lastNotice.set(null);
      return;
    }
    if (this.apply(addWire(this.state(), pending.ref, ref, this.wireColor()))) {
      this.lastNotice.set(null);
    }
  }

  /** First click on a terminal block's slot starts a jumper; the second, on its neighbour, plugs it in. */
  pickSlot(device: string): void {
    const pending = this.pendingPick();
    if (pending?.kind !== 'slot') {
      this.placingType.set(null);
      this.placingDragFrom.set(null);
      this.pendingPick.set({ kind: 'slot', device });
      this.info('Puente: pincha la ranura de la borna de al lado.');
      return;
    }
    this.pendingPick.set(null);
    if (this.apply(addJumper(this.state(), pending.device, device))) {
      this.lastNotice.set(null);
    }
  }

  select(selection: Selection | null): void {
    this.selected.set(selection);
  }

  /** Removes the selected device (with its wires), wire or jumper. */
  deleteSelected(): void {
    const selection = this.selected();
    if (selection === null) {
      return;
    }
    const assembly = this.state();
    const removers = { device: removeDevice, wire: removeWire, jumper: removeJumper };
    if (this.apply(removers[selection.kind](assembly, selection.id))) {
      this.selected.set(null);
    }
  }

  /** Empties the panel. */
  clearAll(): void {
    this.commit(EMPTY_ASSEMBLY);
    this.selected.set(null);
    this.cancel();
  }

  /** The assembly as a JSON file's contents. */
  exportJson(): string {
    return serializeAssembly(this.state());
  }

  /** Replaces the assembly with one read from a file, if the file is valid. */
  importJson(text: string): void {
    const result = parseAssembly(text);
    if (!result.ok) {
      this.error(PARSE_ERROR_TEXT[result.error]);
      return;
    }
    this.commit(result.value);
    this.selected.set(null);
    this.info('Montaje importado.');
  }

  /** How a terminal is called on screen: its device label and its number, such as Q1:2. */
  describe(ref: TerminalRef): string {
    return `${this.device(ref.device)?.label ?? '?'}:${ref.terminal}`;
  }

  private device(id: string): Device | undefined {
    return this.state().devices.find((device) => device.id === id);
  }

  /** Applies a successful operation, or shows why it failed. */
  private apply<T extends Assembly | { readonly assembly: Assembly }>(
    result: Result<T, AssemblyError>,
  ): result is { readonly ok: true; readonly value: T } {
    if (!result.ok) {
      this.error(ASSEMBLY_ERROR_TEXT[result.error]);
      return false;
    }
    this.commit('assembly' in result.value ? result.value.assembly : result.value);
    return true;
  }

  private commit(next: Assembly): void {
    this.state.set(next);
    this.storage?.setItem(STORAGE_KEY, serializeAssembly(next));
  }

  private restore(): void {
    const saved = this.storage?.getItem(STORAGE_KEY);
    if (saved === null || saved === undefined) {
      return;
    }
    const result = parseAssembly(saved);
    if (result.ok) {
      this.state.set(result.value);
    } else {
      this.error(`No se pudo recuperar el montaje guardado. ${PARSE_ERROR_TEXT[result.error]}`);
    }
  }

  private info(text: string): void {
    this.lastNotice.set({ text, tone: 'info' });
  }

  private error(text: string): void {
    this.lastNotice.set({ text, tone: 'error' });
  }
}
