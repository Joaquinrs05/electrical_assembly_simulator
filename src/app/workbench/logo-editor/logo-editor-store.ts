import { Injectable, computed, inject, signal } from '@angular/core';
import {
  LAST_CLOCK_S,
  EMPTY_PROGRAM,
  addBlock,
  blockById,
  connect,
  disconnect,
  moveBlock,
  parseProgram,
  programOf,
  removeBlock,
  serializeProgram,
  setParam,
  setRef,
  setText,
  type BlockKind,
  type LogoProgram,
  type Point,
  type ProgramError,
  type Result,
} from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { SimulationStore } from '../simulation-store';
import { freeSpot, snap } from './block-geometry';
import { LogoTestBench } from './logo-test-bench';
import { PROGRAM_ERROR_TEXT } from './logo-texts';

/** What is selected in the editor: a block, or the join into an input pin. */
export type EditorSelection =
  | { readonly kind: 'block'; readonly id: string }
  | { readonly kind: 'link'; readonly to: string; readonly pin: number }
  | null;

/**
 * The LOGO program editor: a working copy of one LOGO's program, edited block by block, tried out
 * on its own like LOGO!Soft's simulation, and loaded into the LOGO when the user saves it.
 */
@Injectable({ providedIn: 'root' })
export class LogoEditorStore {
  private readonly assemblies = inject(AssemblyStore);
  private readonly simulation = inject(SimulationStore);
  /** The program being tried out. */
  readonly bench = inject(LogoTestBench);

  readonly device = signal<string | null>(null);
  readonly program = signal<LogoProgram>(EMPTY_PROGRAM);
  readonly selection = signal<EditorSelection>(null);
  /** The block whose output was picked, waiting for an input pin to join it to. */
  readonly pending = signal<string | null>(null);
  readonly dirty = signal(false);
  readonly message = signal<string | null>(null);
  readonly testing = this.bench.testing.asReadonly();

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
    this.bench.stop();
  }

  close(): void {
    this.bench.stop();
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

  /** Makes a parameter of the selected block take the value of another one, or its own again. */
  setRef(key: string, source: string | null): boolean {
    const block = this.selectedBlock();
    return block !== null && this.apply(setRef(this.program(), { id: block.id, key, source }));
  }

  /** Sets what the selected message says. */
  setText(text: string): void {
    const block = this.selectedBlock();
    if (block !== null) {
      this.apply(setText(this.program(), block.id, text));
    }
  }

  /** Sets the date and time the LOGO's clock starts at when it gets power. */
  setClock(clockS: number): void {
    this.edited({ ...this.program(), clockS: Math.min(clockS, LAST_CLOCK_S) });
    if (this.testing()) {
      this.bench.start(this.program());
    }
  }

  /** Starts or stops trying the program out, with the inputs switched by hand. */
  toggleTest(): void {
    if (this.testing()) {
      this.bench.stop();
    } else {
      this.bench.start(this.program());
    }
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
    this.bench.use(program);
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
