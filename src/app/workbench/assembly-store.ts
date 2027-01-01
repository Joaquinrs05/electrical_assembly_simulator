import { Injectable, computed, inject, signal } from '@angular/core';
import {
  EMPTY_ASSEMBLY,
  addDevice,
  addJumper,
  addWire,
  deviceDef,
  panelOf,
  loadProgram,
  mountForDrop,
  moveDevice,
  overloadedTerminals,
  parseAssembly,
  renameDevice,
  serializeAssembly,
  setDelay,
  setTimerMode,
  withFeed,
  type Assembly,
  type AssemblyError,
  type Device,
  type DeviceType,
  type Point,
  type Result,
  type TerminalRef,
  type TimerMode,
  type WireColor,
  type LogoProgram,
} from '../../core';
import { ChangeListeners, type AssemblyChange, type ChangeListener } from './assembly-changes';
import { BrowserStorage } from './browser-storage';
import { NoticeBoard } from './notice-board';
import { removeSelected, type Pending, type Selection } from './selection';

export type { Pending, Selection } from './selection';
import { ASSEMBLY_ERROR_TEXT, PARSE_ERROR_TEXT } from './texts';

export const STORAGE_KEY = 'simulador-montaje/assembly';
/** Where a saved assembly that could not be read is put aside, so the next change does not lose it. */
export const UNREADABLE_KEY = 'simulador-montaje/assembly-unreadable';

/** A new panel: nothing on it but the mains feed. */
const NEW_PANEL = withFeed(EMPTY_ASSEMBLY);

/**
 * The assembly being built, and everything the user is doing to build it. Saved on every change.
 * While the panel is powered, it is locked: nothing can be placed, moved, wired or removed.
 */
@Injectable({ providedIn: 'root' })
export class AssemblyStore {
  private readonly storage = inject(BrowserStorage);
  private readonly board = inject(NoticeBoard);
  private readonly state = signal<Assembly>(NEW_PANEL);
  private readonly selected = signal<Selection | null>(null);
  private readonly pendingPick = signal<Pending | null>(null);
  private readonly placingType = signal<DeviceType | null>(null);
  private readonly placingDragFrom = signal<Point | null>(null);
  private readonly lockReason = signal<string | null>(null);
  private readonly putAside = signal<string | null>(null);
  private readonly listeners = new ChangeListeners();

  readonly assembly = this.state.asReadonly();
  readonly selection = this.selected.asReadonly();
  readonly pending = this.pendingPick.asReadonly();
  readonly placing = this.placingType.asReadonly();
  /** Screen point where a drag from the parts bin started, or `null` when the device was tapped. */
  readonly placingFrom = this.placingDragFrom.asReadonly();
  readonly notice = this.board.notice;
  /** The text of a saved assembly that could not be read, until the user has taken it. */
  readonly unreadable = this.putAside.asReadonly();
  readonly locked = computed(() => this.lockReason() !== null);
  readonly wireColor = signal<WireColor>('black');
  readonly overloaded = computed(() => overloadedTerminals(this.state()));
  /** The plate, with its rails and ducts. */
  readonly layout = computed(() => panelOf(this.state()));
  /** Whether the user has placed anything yet (the mains feed is always there). */
  readonly empty = computed(() =>
    this.state().devices.every((device) => deviceDef(device.type).fixed === true),
  );

  constructor() {
    this.restore();
    const aside = this.storage.read(UNREADABLE_KEY);
    this.putAside.set(aside === '' ? null : aside);
  }

  forgetUnreadable(): void {
    this.storage.write(UNREADABLE_KEY, '');
    this.putAside.set(null);
  }

  /** Calls back right after each change to the assembly, before anything is drawn. */
  onChange(listener: ChangeListener): void {
    this.listeners.add(listener);
  }

  /** Stops every change to the assembly, explaining why when the user tries one. */
  lock(reason: string): void {
    this.cancel();
    this.lockReason.set(reason);
  }

  unlock(): void {
    this.lockReason.set(null);
  }

  /** Tells the user why the assembly cannot be changed now, if it cannot. */
  explainLock(): void {
    this.editable();
  }

  /**
   * Picks a device from the parts bin; it goes where the user drops or taps next. `dragFrom` is the
   * screen point where a drag started, so that a short tap can be told apart from a drag.
   */
  startPlacing(type: DeviceType, dragFrom: Point | null = null): void {
    if (!this.editable()) {
      return;
    }
    this.pendingPick.set(null);
    this.placingType.set(type);
    this.placingDragFrom.set(dragFrom);
    this.board.info(`Suelta «${deviceDef(type).name}» en un carril, o toca el panel donde va.`);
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
    this.board.clear();
  }

  /** Where the device in hand would go if dropped with its centre at `centre`. */
  previewPlacement(centre: Point): Device | null {
    const type = this.placingType();
    const at = type === null ? null : mountForDrop(type, centre, this.layout());
    if (type === null || at === null) {
      return null;
    }
    const result = addDevice(this.state(), { type, at });
    return result.ok ? result.value.added : null;
  }

  /** Drops the device in hand with its centre at `centre`. */
  placeAt(centre: Point): void {
    const type = this.placingType();
    if (type === null || !this.editable()) {
      return;
    }
    const at = mountForDrop(type, centre, this.layout());
    if (at === null) {
      this.board.error('Suelta la pieza sobre un carril DIN.');
      return;
    }
    const result = addDevice(this.state(), { type, at });
    if (this.apply(result)) {
      this.placingType.set(null);
      this.placingDragFrom.set(null);
      this.board.clear();
      this.selected.set({ kind: 'device', id: result.value.added.id });
    }
  }

  /** Where a device would go if dragged so that its centre is at `centre`. */
  previewMove(id: string, centre: Point): Device | null {
    const device = this.device(id);
    const at = device === undefined ? null : mountForDrop(device.type, centre, this.layout());
    if (at === null || this.locked()) {
      return null;
    }
    const result = moveDevice(this.state(), id, at);
    return result.ok ? (result.value.devices.find((other) => other.id === id) ?? null) : null;
  }

  /** Moves a device so that its centre is at `centre`. */
  moveTo(id: string, centre: Point): void {
    if (!this.editable()) {
      return;
    }
    const device = this.device(id);
    const at = device === undefined ? null : mountForDrop(device.type, centre, this.layout());
    if (at === null) {
      this.board.error('Suelta la pieza sobre un carril DIN.');
      return;
    }
    this.apply(moveDevice(this.state(), id, at));
  }

  /** First click starts a wire at a terminal; the second click on another terminal runs it. */
  pickTerminal(ref: TerminalRef): void {
    if (!this.editable()) {
      return;
    }
    const pending = this.pendingPick();
    if (pending?.kind !== 'terminal') {
      this.placingType.set(null);
      this.placingDragFrom.set(null);
      this.pendingPick.set({ kind: 'terminal', ref });
      this.board.info(`Cable desde ${this.describe(ref)}: pincha el otro borne.`);
      return;
    }
    this.pendingPick.set(null);
    if (pending.ref.device === ref.device && pending.ref.terminal === ref.terminal) {
      this.board.clear();
      return;
    }
    if (this.apply(addWire(this.state(), pending.ref, ref, this.wireColor()))) {
      this.board.clear();
    }
  }

  /** First click on a terminal block's slot starts a jumper; the second, on its neighbour, plugs it in. */
  pickSlot(device: string): void {
    if (!this.editable()) {
      return;
    }
    const pending = this.pendingPick();
    if (pending?.kind !== 'slot') {
      this.placingType.set(null);
      this.placingDragFrom.set(null);
      this.pendingPick.set({ kind: 'slot', device });
      this.board.info('Puente: pincha la ranura de la borna de al lado.');
      return;
    }
    this.pendingPick.set(null);
    if (this.apply(addJumper(this.state(), pending.device, device))) {
      this.board.clear();
    }
  }

  select(selection: Selection | null): void {
    this.selected.set(selection);
  }

  /** Removes the selected device (with its wires), wire or jumper. */
  deleteSelected(): void {
    const selection = this.selected();
    if (selection === null || !this.editable()) {
      return;
    }
    if (this.apply(removeSelected(this.state(), selection))) {
      this.selected.set(null);
    }
  }

  /** Empties the panel, all but the mains feed. */
  clearAll(): void {
    this.replaceWith(NEW_PANEL);
  }

  /**
   * Puts another panel in place of this one, with nothing selected, in hand or half done. Returns
   * whether it could.
   */
  replaceWith(next: Assembly, how: AssemblyChange = 'replaced'): boolean {
    if (!this.editable()) {
      return false;
    }
    this.cancel();
    this.selected.set(null);
    this.commit(next, how);
    return true;
  }

  /**
   * Sets the delay of a timer relay. It is a dial on the device, not a change to the wiring, so it
   * is allowed with the power on. Returns whether it was set.
   */
  setTimerDelay(id: string, delayS: number): boolean {
    return this.apply(setDelay(this.state(), id, delayS));
  }

  /**
   * Loads a program into a LOGO. Like a timer's dial it is not wiring, so it is allowed with the
   * power on, and the LOGO runs the new program at once. Returns whether it was loaded.
   */
  loadProgram(id: string, program: LogoProgram): boolean {
    return this.apply(loadProgram(this.state(), id, program));
  }

  /** Turns the function dial of a timer relay, allowed with the power on. Returns whether it was set. */
  setTimerMode(id: string, mode: TimerMode): boolean {
    return this.apply(setTimerMode(this.state(), id, mode));
  }

  /**
   * Gives a device a new label, such as the one it has in the schematic. Like a timer's dial, the
   * label is not wiring, so it can be changed with the power on. Returns whether it was changed.
   */
  rename(id: string, label: string): boolean {
    return this.apply(renameDevice(this.state(), id, label));
  }

  /**
   * Changes the assembly with an operation of the core, unless it is locked. Returns whether it
   * changed; if the operation fails, says why.
   */
  change(operation: (assembly: Assembly) => Assembly | Result<Assembly, AssemblyError>): boolean {
    if (!this.editable()) {
      return false;
    }
    const result = operation(this.state());
    if ('ok' in result) {
      return this.apply(result);
    }
    this.commit(result);
    return true;
  }

  /** The assembly as a JSON file's contents. */
  exportJson(): string {
    return serializeAssembly(this.state());
  }

  /** Replaces the assembly with one read from a file, if the file is valid. */
  importJson(text: string): void {
    if (!this.editable()) {
      return;
    }
    const result = parseAssembly(text);
    if (!result.ok) {
      this.board.error(PARSE_ERROR_TEXT[result.error]);
      return;
    }
    this.replaceWith(withFeed(result.value));
    this.board.info('Montaje importado.');
  }

  /** How a terminal is called on screen: its device label and its number, such as Q1:2. */
  describe(ref: TerminalRef): string {
    return `${this.device(ref.device)?.label ?? '?'}:${ref.terminal}`;
  }

  /** A device's label, or its id if it is not on the panel. */
  labelOf(id: string): string {
    return this.device(id)?.label ?? id;
  }

  private device(id: string): Device | undefined {
    return this.state().devices.find((device) => device.id === id);
  }

  private editable(): boolean {
    const reason = this.lockReason();
    if (reason !== null) {
      this.board.error(reason);
    }
    return reason === null;
  }

  /** Applies a successful operation, or shows why it failed. */
  private apply<T extends Assembly | { readonly assembly: Assembly }>(
    result: Result<T, AssemblyError>,
  ): result is { readonly ok: true; readonly value: T } {
    if (!result.ok) {
      this.board.error(ASSEMBLY_ERROR_TEXT[result.error]);
      return false;
    }
    this.commit('assembly' in result.value ? result.value.assembly : result.value);
    return true;
  }

  private commit(next: Assembly, how: AssemblyChange = 'edited'): void {
    this.state.set(next);
    this.storage.write(STORAGE_KEY, serializeAssembly(next));
    this.listeners.tell(next, how);
  }

  private restore(): void {
    const saved = this.storage.read(STORAGE_KEY);
    if (saved === null) {
      return;
    }
    const result = parseAssembly(saved);
    if (result.ok) {
      this.state.set(withFeed(result.value));
    } else {
      this.storage.write(UNREADABLE_KEY, saved);
      this.board.error(
        `No se pudo recuperar el montaje guardado. ${PARSE_ERROR_TEXT[result.error]}`,
      );
    }
  }
}
