import { Injectable, computed, inject, signal } from '@angular/core';
import {
  NO_HISTORY,
  record,
  redone,
  serializeAssembly,
  stepToRedo,
  stepToUndo,
  undone,
  type Assembly,
  type History,
} from '../../../core';
import type { AssemblyChange } from '../assembly-changes';
import { AssemblyStore } from '../assembly-store';

/** One change to the panel, with what it takes to go through it either way. */
interface Step {
  readonly before: Assembly;
  readonly after: Assembly;
  readonly how: AssemblyChange;
}

/**
 * Undo and redo. Each change to the panel is a step, for as long as the page is open. Going back
 * is a change like any other, so it is saved and the circuit is solved again; and a step that put
 * another panel in place is undone as one, so its devices inherit no state from the others.
 */
@Injectable({ providedIn: 'root' })
export class HistoryStore {
  private readonly assemblies = inject(AssemblyStore);
  private readonly history = signal<History<Step>>(NO_HISTORY);
  /** The panel as the last change left it. */
  private current = this.assemblies.assembly();
  /** Whether the change under way is one of its own, which is not a new step. */
  private travelling = false;

  readonly canUndo = computed(
    () => !this.assemblies.locked() && stepToUndo(this.history()) !== undefined,
  );
  readonly canRedo = computed(
    () => !this.assemblies.locked() && stepToRedo(this.history()) !== undefined,
  );

  constructor() {
    this.assemblies.onChange((after, how) => {
      const before = this.current;
      this.current = after;
      // Dropping a device where it was is a change that changes nothing.
      if (!this.travelling && serializeAssembly(before) !== serializeAssembly(after)) {
        this.history.update((history) => record(history, { before, after, how }));
      }
    });
  }

  /** Takes the last change back; with a wire half done or a device in hand, just lets go of it. */
  undo(): void {
    if (this.assemblies.placing() !== null || this.assemblies.pending() !== null) {
      this.assemblies.cancel();
      return;
    }
    const step = stepToUndo(this.history());
    if (step !== undefined && this.travel(step.before, step.how)) {
      this.history.update(undone);
    }
  }

  /** Does the last change undone again. */
  redo(): void {
    const step = stepToRedo(this.history());
    if (step !== undefined && this.travel(step.after, step.how)) {
      this.history.update(redone);
    }
  }

  /** Puts the panel of another moment in place. Returns whether it could: not with the power on. */
  private travel(to: Assembly, how: AssemblyChange): boolean {
    this.travelling = true;
    try {
      return this.assemblies.replaceWith(to, how);
    } finally {
      this.travelling = false;
    }
  }
}
