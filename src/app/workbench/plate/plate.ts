import { Component, ElementRef, computed, inject, input } from '@angular/core';
import { RAIL_WIDTH, type LayoutHandle, type PanelDef, type Point } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { LayoutEditor } from '../panel/layout-editor';
import { distance, toPlate } from '../panel/view';

/** A press that moves less than this, in pixels, is a tap. */
const TAP_TOLERANCE_PX = 5;
/** How wide the grips at the ends of a rail or duct, and at the plate's corner, are drawn. */
const GRIP = 10;

/**
 * The mounting plate with its rails and ducts. Under the devices (`base`) it draws them and lets
 * a tap select a rail or duct and a selected one be dragged; over everything (`handles`) it draws
 * the grips to stretch the selected one and to resize the plate from its corner.
 */
@Component({
  selector: 'g[app-plate]',
  templateUrl: './plate.html',
  styleUrl: './plate.scss',
  host: {
    '(window:pointermove)': 'onPointerMove($event)',
    '(window:pointerup)': 'onPointerUp()',
    '(window:pointercancel)': 'onPointerCancel()',
  },
})
export class PlateComponent {
  readonly panel = input.required<PanelDef>();
  readonly layer = input<'base' | 'handles'>('base');

  protected readonly store = inject(AssemblyStore);
  protected readonly editor = inject(LayoutEditor);
  private readonly host = inject<ElementRef<SVGGElement>>(ElementRef);
  protected readonly railHalf = RAIL_WIDTH / 2;
  protected readonly grip = GRIP;
  /** Whether this layer started the drag under way. */
  private dragging = false;
  private pressedAt: Point | null = null;

  protected readonly selected = computed(() => {
    const selection = this.store.selection();
    return selection?.kind === 'rail' || selection?.kind === 'duct'
      ? { kind: selection.kind, index: Number(selection.id) }
      : null;
  });

  /** The selected rail or duct as a box, to draw its grips. */
  protected readonly grips = computed(() => {
    const selected = this.selected();
    if (selected === null || this.store.locked()) {
      return null;
    }
    const panel = this.panel();
    const rail = selected.kind === 'rail' ? panel.rails[selected.index] : undefined;
    const duct = selected.kind === 'duct' ? panel.ducts[selected.index] : undefined;
    const box =
      rail === undefined
        ? duct
        : { x: rail.x, y: rail.y - this.railHalf, width: rail.length, height: RAIL_WIDTH };
    return box === undefined ? null : { ...selected, box };
  });

  protected readonly size = computed(() => {
    const { width, height } = this.panel();
    return `${String(width)} × ${String(height)} mm`;
  });

  protected isSelected(kind: 'rail' | 'duct', index: number): boolean {
    const selected = this.selected();
    return selected?.kind === kind && selected.index === index;
  }

  /**
   * A press on a rail or duct: dragged if it is selected, otherwise left to pan the view. With a
   * device in hand it is left to the panel, which places the device.
   */
  protected press(kind: 'rail' | 'duct', index: number, event: PointerEvent): void {
    if (this.store.placing() !== null) {
      this.pressedAt = null;
      return;
    }
    this.pressedAt = { x: event.clientX, y: event.clientY };
    if (this.isSelected(kind, index) && !this.store.locked()) {
      this.grab({ kind, index, part: 'body' }, event);
    }
  }

  /** A tap on a rail or duct selects it; the end of a pan over it does not. */
  protected tap(kind: 'rail' | 'duct', index: number, event: MouseEvent): void {
    const at = this.pressedAt;
    this.pressedAt = null;
    if (at !== null && distance(at, { x: event.clientX, y: event.clientY }) <= TAP_TOLERANCE_PX) {
      this.store.select({ kind, id: String(index) });
    }
  }

  protected grab(handle: LayoutHandle, event: PointerEvent): void {
    event.stopPropagation();
    const at = this.toPanel(event);
    this.dragging = at !== null && this.editor.start(handle, at);
  }

  protected onPointerMove(event: PointerEvent): void {
    const at = this.dragging ? this.toPanel(event) : null;
    if (at !== null) {
      this.editor.move(at);
    }
  }

  protected onPointerUp(): void {
    if (this.dragging) {
      this.dragging = false;
      this.editor.end();
    }
  }

  /** The system took the finger away: what was being dragged goes back. */
  protected onPointerCancel(): void {
    this.dragging = false;
    this.editor.cancel();
  }

  private toPanel(event: PointerEvent): Point | null {
    return toPlate(this.host.nativeElement, { x: event.clientX, y: event.clientY });
  }
}
