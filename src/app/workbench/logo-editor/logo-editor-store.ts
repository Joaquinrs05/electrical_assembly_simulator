import { Injectable, computed, inject, signal } from '@angular/core';
import {
  EMPTY_MEMORY,
  EMPTY_PROGRAM,
  IO_COUNT,
  addBlock,
  blockById,
  connect,
  disconnect,
  moveBlock,
  parseProgram,
  programOf,
  removeBlock,
  scan,
  serializeProgram,
  setParam,
  type BlockKind,
  type LogoMemory,
  type LogoProgram,
  type Point,
  type ProgramError,
  type Result,
} from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { FRAME_SCHEDULER } from '../frame-scheduler';
import { SimulationStore } from '../simulation-store';
import { freeSpot, snap } from './block-geometry';
import { PROGRAM_ERROR_TEXT } from './logo-texts';

/** What is selected in the editor: a block, or the join into an input pin. */
export type EditorSelection =
  | { readonly kind: 'block'; readonly id: string }
  | { readonly kind: 'link'; readonly to: string; readonly pin: number }
  | null;

/** A frame longer than this counts as this long, so timers do not jump. */
const MAX_FRAME_S = 0.25;

const noInputs = (): boolean[] => Array.from({ length: IO_COUNT.input }, () => false);

/**
 * The LOGO program editor: a working copy of one LOGO's program, edited block by block, tried out
 * on its own like LOGO!Soft's simulation, and loaded into the LOGO when the user saves it.
 */
@Injectable({ providedIn: 'root' })
export class LogoEditorStore {
  private readonly assemblies = inject(AssemblyStore);
  private readonly simulation = inject(SimulationStore);
  private readonly scheduler = inject(FRAME_SCHEDULER);
  private memory: LogoMemory = EMPTY_MEMORY;
  private frame: number | null = null;
  private lastFrameMs: number | null = null;

  readonly device = signal<string | null>(null);
  readonly program = signal<LogoProgram>(EMPTY_PROGRAM);
  readonly selection = signal<EditorSelection>(null);
  /** The block whose output was picked, waiting for an input pin to join it to. */
  readonly pending = signal<string | null>(null);
  readonly dirty = signal(false);
  readonly message = signal<string | null>(null);
  readonly testing = signal(false);
  readonly testInputs = signal<boolean[]>(noInputs());
  readonly values = signal<ReadonlyMap<string, boolean>>(new Map());
  readonly testOutputs = signal<readonly boolean[]>([]);

  readonly isOpen = computed(() => this.device() !== null);
  readonly label = computed(() => {
    const id = this.device();
    return id === null ? '' : this.assemblies.labelOf(id);
  });
  readonly selectedBlock = computed(() => {
    const selection = this.selection();
    return selection?.kind === 'block' ? (blockById(this.program(), selection.id) ?? null) : null;
  });

  /** Opens the editor on a LOGO's program. */
  openFor(device: string): void {
    this.device.set(device);
    this.program.set(programOf(this.assemblies.assembly(), device));
    this.selection.set(null);
    this.pending.set(null);
    this.dirty.set(false);
    this.message.set(
      'Añade bloques desde la paleta y únelos: pincha una salida y luego una entrada.',
    );
    this.stopTest();
  }

  close(): void {
    this.stopTest();
    this.device.set(null);
  }

  add(kind: BlockKind): void {
    const added = addBlock(this.program(), kind, freeSpot(this.program(), kind));
    this.edited(added.program);
    this.selection.set({ kind: 'block', id: added.id });
  }

  move(id: string, at: Point): void {
    this.apply(
      moveBlock(this.program(), id, { x: Math.max(0, snap(at.x)), y: Math.max(0, snap(at.y)) }),
    );
  }

  /** The user picked a block's output: the next input pin picked is joined to it. */
  pickOutput(id: string): void {
    this.pending.set(id);
    this.selection.set({ kind: 'block', id });
    this.message.set('Ahora pincha la entrada a la que va.');
  }

  /** The user picked an input pin: it joins the output picked before, or selects its join. */
  pickInput(to: string, pin: number): void {
    const from = this.pending();
    this.pending.set(null);
    if (from === null) {
      this.selection.set({ kind: 'link', to, pin });
      return;
    }
    if (this.apply(connect(this.program(), { from, to, pin }))) {
      this.message.set(null);
    }
  }

  select(id: string): void {
    this.pending.set(null);
    this.selection.set({ kind: 'block', id });
  }

  /** Removes the selected block, or frees the selected input pin. */
  deleteSelected(): void {
    const selection = this.selection();
    if (selection === null) {
      return;
    }
    const result =
      selection.kind === 'block'
        ? removeBlock(this.program(), selection.id)
        : disconnect(this.program(), { to: selection.to, pin: selection.pin });
    if (this.apply(result)) {
      this.selection.set(null);
    }
  }

  setParam(key: string, value: number): boolean {
    const block = this.selectedBlock();
    return block !== null && this.apply(setParam(this.program(), { id: block.id, key, value }));
  }

  /** Starts or stops trying the program out, with the inputs switched by hand. */
  toggleTest(): void {
    if (this.testing()) {
      this.stopTest();
      return;
    }
    this.testing.set(true);
    this.memory = EMPTY_MEMORY;
    this.testInputs.set(noInputs());
    this.tick(0);
    this.startClock();
  }

  toggleInput(index: number): void {
    this.testInputs.set(this.testInputs().map((on, at) => (at === index ? !on : on)));
    this.tick(0);
  }

  /** One cycle of the program being tried out, `dtS` seconds after the last one. */
  tick(dtS: number): void {
    const result = scan(this.program(), this.testInputs(), this.memory, dtS);
    this.memory = result.memory;
    this.values.set(result.values);
    this.testOutputs.set(result.outputs);
  }

  /** Loads the program into the LOGO. */
  save(): void {
    const device = this.device();
    if (device !== null && this.simulation.loadProgram(device, this.program())) {
      this.dirty.set(false);
      this.message.set(`Programa cargado en ${this.label()}.`);
    }
  }

  exportJson(): string {
    return serializeProgram(this.program());
  }

  importJson(text: string): void {
    const program = parseProgram(readJson(text));
    if (program === null) {
      this.message.set('Ese archivo no es un programa de LOGO del simulador.');
      return;
    }
    this.edited(program);
    this.message.set('Programa importado: guárdalo para cargarlo en el LOGO.');
  }

  private apply(result: Result<LogoProgram, ProgramError>): boolean {
    if (!result.ok) {
      this.message.set(PROGRAM_ERROR_TEXT[result.error]);
      return false;
    }
    this.edited(result.value);
    return true;
  }

  private edited(program: LogoProgram): void {
    this.program.set(program);
    this.dirty.set(true);
    if (this.testing()) {
      this.tick(0);
    }
  }

  private startClock(): void {
    const scheduler = this.scheduler;
    if (scheduler === null || this.frame !== null) {
      return;
    }
    const step = (timeMs: number): void => {
      const elapsedS = this.lastFrameMs === null ? 0 : (timeMs - this.lastFrameMs) / 1000;
      this.lastFrameMs = timeMs;
      this.tick(Math.min(elapsedS, MAX_FRAME_S));
      this.frame = scheduler.request(step);
    };
    this.frame = scheduler.request(step);
  }

  private stopTest(): void {
    if (this.frame !== null) {
      this.scheduler?.cancel(this.frame);
    }
    this.frame = null;
    this.lastFrameMs = null;
    this.testing.set(false);
    this.values.set(new Map());
    this.testOutputs.set([]);
  }
}

/** The value of a JSON text, or `null` if it is not JSON. */
function readJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}
