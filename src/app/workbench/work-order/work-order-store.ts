import { Injectable, computed, inject, signal } from '@angular/core';
import {
  reviewAssembly,
  deviceDef,
  matchDevices,
  parseProgress,
  parseWorkOrder,
  readWorkOrder,
  recordVerdict,
  serializeProgress,
  serializeWorkOrder,
  terminalKey,
  type Assembly,
  type CheckResult,
  type Issue,
  type Progress,
  type SavedWorkOrder,
  type WorkMode,
} from '../../../core';
import { ASSEMBLY_STORAGE, AssemblyStore } from '../assembly-store';
import { NoticeBoard } from '../notice-board';
import { NOTHING, highlightOf, type Highlight } from './highlight';
import { cadErrorText, isWarning } from './issue-texts';

export const WORK_ORDER_KEY = 'simulador-montaje/work-order';
export const PROGRESS_KEY = 'simulador-montaje/progress';

/**
 * The work order being built: a CADe_SIMU schematic the user opened from their computer. It is
 * kept only in this browser. Checking compares the panel with it; the result goes stale as soon
 * as the panel changes.
 */
@Injectable({ providedIn: 'root' })
export class WorkOrderStore {
  private readonly storage = inject(ASSEMBLY_STORAGE);
  private readonly assemblies = inject(AssemblyStore);
  private readonly board = inject(NoticeBoard);
  private readonly saved = signal<SavedWorkOrder | null>(null);
  private readonly checked = signal<{ result: CheckResult; assembly: Assembly } | null>(null);
  private readonly progress = signal<Progress>(
    parseProgress(this.storage?.getItem(PROGRESS_KEY) ?? ''),
  );

  /** Guided mode: the next thing to do is shown and marked as the panel changes. */
  readonly guided = signal(false);

  /**
   * Where the schematic and the panel do not fit side by side, whether the schematic is the one
   * on screen. It is when a schematic has just been opened.
   */
  readonly onTop = signal(false);

  /** The issue the user is looking at, by index in the result. */
  readonly focus = signal<number | null>(null);
  readonly order = computed(() => {
    const saved = this.saved();
    const read = saved === null ? null : readWorkOrder(saved.name, saved.cad);
    return read?.ok === true ? read.value : null;
  });
  readonly mode = computed<WorkMode>(() => this.saved()?.mode ?? 'practice');
  readonly result = computed(() => this.checked()?.result ?? null);
  /** The panel changed after it was checked. */
  readonly stale = computed(() => {
    const checked = this.checked();
    return checked !== null && checked.assembly !== this.assemblies.assembly();
  });
  /** Which panel device plays each schematic device, live. */
  readonly matches = computed(() => {
    const order = this.order();
    return order === null ? [] : matchDevices(order.circuit, this.assemblies.assembly());
  });
  /** In guided mode and practice, the panel reviewed as it changes. */
  private readonly live = computed(() => {
    const order = this.order();
    return this.guided() && order !== null && this.mode() === 'practice'
      ? reviewAssembly(order.circuit, this.assemblies.assembly())
      : null;
  });
  /** The next thing to do in guided mode: the first fault, then the first untidy thing. */
  readonly hint = computed<Issue | null>(() => {
    const issues = this.live()?.issues ?? [];
    return issues.find((issue) => !isWarning(issue)) ?? issues[0] ?? null;
  });
  /** The best result reached on the open exercise. */
  readonly best = computed(() => {
    const order = this.order();
    return order === null ? null : (this.progress()[order.name] ?? null);
  });
  readonly highlight = computed<Highlight>(() => {
    const guided = this.hint();
    const result = guided === null ? this.result() : this.live();
    const issue = guided ?? this.result()?.issues[this.focus() ?? -1];
    const circuit = this.order()?.circuit;
    if (issue === undefined || circuit === undefined) {
      return NOTHING;
    }
    return highlightOf(issue, {
      circuit,
      placements: result?.placements ?? [],
      terminalsOf: (panel) => this.terminalsOf(panel),
      wireEnds: (id) => {
        const wire = this.assemblies.assembly().wires.find((candidate) => candidate.id === id);
        return wire === undefined ? [] : [wire.from, wire.to].map(terminalKey);
      },
    });
  });

  constructor() {
    const saved = this.storage?.getItem(WORK_ORDER_KEY);
    const order = saved === null || saved === undefined ? null : parseWorkOrder(saved);
    this.saved.set(order);
  }

  /** Opens a schematic from the text of a .cad file. Returns whether it could be read. */
  openText(fileName: string, text: string): boolean {
    const name = fileName.replace(/\.cad$/i, '');
    const read = readWorkOrder(name, text);
    if (!read.ok) {
      this.board.error(cadErrorText(read.error));
      return false;
    }
    this.keep({ name, cad: text, mode: 'practice' });
    this.onTop.set(true);
    this.board.info(
      `Orden de trabajo «${name}»: monta el esquema, pon a cada pieza su etiqueta y corrige.`,
    );
    return true;
  }

  close(): void {
    this.keep(null);
    this.board.clear();
  }

  setMode(mode: WorkMode): void {
    const saved = this.saved();
    if (saved !== null && saved.mode !== mode) {
      this.keep({ ...saved, mode });
    }
  }

  /** Checks the panel against the schematic, and looks at the first issue. */
  check(): void {
    const order = this.order();
    if (order === null) {
      return;
    }
    const assembly = this.assemblies.assembly();
    const result = reviewAssembly(order.circuit, assembly);
    this.checked.set({ result, assembly });
    this.progress.update((progress) => recordVerdict(progress, order.name, result.verdict));
    this.storage?.setItem(PROGRESS_KEY, serializeProgress(this.progress()));
    this.focus.set(result.issues.length > 0 ? 0 : null);
  }

  /** The panel terminals to mark on a device for the issue in focus. */
  flaggedOn(device: string): string[] {
    const prefix = `${device}:`;
    return [...this.highlight().terminals]
      .filter((key) => key.startsWith(prefix))
      .map((key) => key.slice(prefix.length));
  }

  private keep(order: SavedWorkOrder | null): void {
    this.saved.set(order);
    this.checked.set(null);
    this.focus.set(null);
    this.storage?.setItem(WORK_ORDER_KEY, order === null ? '' : serializeWorkOrder(order));
  }

  /** Every terminal of a panel device, as `device:terminal`. */
  private terminalsOf(id: string): string[] {
    const type = this.assemblies.assembly().devices.find((device) => device.id === id)?.type;
    return type === undefined
      ? []
      : deviceDef(type).terminals.map((terminal) => `${id}:${terminal.id}`);
  }
}
