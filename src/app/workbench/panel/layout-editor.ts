import { Injectable, computed, inject, signal } from '@angular/core';
import {
  addDuct,
  addRail,
  dragLayout,
  panelOf,
  reshapeDuct,
  type Assembly,
  type LayoutError,
  type LayoutHandle,
  type Point,
} from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { NoticeBoard } from '../notice-board';
import { ASSEMBLY_ERROR_TEXT } from '../texts';

interface LayoutDrag {
  readonly handle: LayoutHandle;
  /** Where the pointer was when the drag started, on the plate. */
  readonly from: Point;
  readonly base: Assembly;
  /** The assembly at the last place the dragged thing fitted, or `null` if it has not moved. */
  readonly last: Assembly | null;
  readonly error: LayoutError | null;
}

/**
 * Laying out the plate: adding rails and ducts, choosing a duct's size, and dragging a rail, a
 * duct, one of their ends or the plate's corner. While dragging, what is dragged stays at the
 * last place it fits, and it is left there when the drag ends.
 */
@Injectable({ providedIn: 'root' })
export class LayoutEditor {
  private readonly store = inject(AssemblyStore);
  private readonly board = inject(NoticeBoard);
  private readonly drag = signal<LayoutDrag | null>(null);

  /** The assembly as the drag leaves it, to draw; `null` when nothing is being dragged. */
  readonly preview = computed(() => this.drag()?.last ?? null);
  readonly dragging = computed(() => this.drag()?.handle ?? null);

  constructor() {
    // A drag starts from the panel as it was: after any other change, it would bring that back.
    this.store.onChange(() => {
      this.cancel();
    });
  }

  /** Adds a rail where there is room, and selects it. */
  addRail(): void {
    this.add('rail', addRail, 'Carril añadido');
  }

  /** Adds a duct of the usual size where there is room, and selects it. */
  addDuct(): void {
    this.add('duct', (assembly) => addDuct(assembly, 40), 'Canaleta añadida');
  }

  /** Puts in a duct of another size, in the same place. */
  setDuctSize(index: number, size: number): void {
    this.store.change((assembly) => {
      const duct = panelOf(assembly).ducts[index];
      return duct === undefined
        ? reshapeDuct(assembly, index, { x: 0, y: 0, width: 0, height: size })
        : reshapeDuct(assembly, index, { ...duct, height: size });
    });
  }

  /** Starts dragging, unless the panel is locked. Returns whether it started. */
  start(handle: LayoutHandle, at: Point): boolean {
    if (this.store.locked()) {
      this.store.explainLock();
      return false;
    }
    this.drag.set({ handle, from: at, base: this.store.assembly(), last: null, error: null });
    return true;
  }

  move(at: Point): void {
    const drag = this.drag();
    if (drag === null) {
      return;
    }
    const delta = { x: at.x - drag.from.x, y: at.y - drag.from.y };
    const result = dragLayout(drag.base, drag.handle, delta);
    this.drag.set(
      result.ok ? { ...drag, last: result.value, error: null } : { ...drag, error: result.error },
    );
  }

  /** Leaves everything as it was before the drag. */
  cancel(): void {
    this.drag.set(null);
  }

  /** Leaves what was dragged at the last place it fitted, or says why it could not move. */
  end(): void {
    const drag = this.drag();
    this.drag.set(null);
    if (drag?.last != null) {
      const last = drag.last;
      this.store.change(() => last);
    } else if (drag?.error != null) {
      this.board.error(ASSEMBLY_ERROR_TEXT[drag.error]);
    }
  }

  private add(kind: 'rail' | 'duct', operation: typeof addRail, done: string): void {
    const result = operation(this.store.assembly());
    const changed = this.store.change(() => (result.ok ? result.value.assembly : result));
    if (changed && result.ok) {
      const added = result.value.added;
      this.store.select({ kind, id: String(added) });
      this.board.info(
        `${done}: arrástralo a donde quieras y tira de sus extremos para alargarlo o acortarlo.`,
      );
    }
  }
}
