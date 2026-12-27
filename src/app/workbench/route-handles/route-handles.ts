import { Component, ElementRef, computed, inject, input, output } from '@angular/core';
import { addBend, dragBend, dragSegment, removeBend, type Point } from '../../../core';
import { toPlate } from '../panel/view';

/** A drag in progress: which bend or stretch, and the route as it was when the drag began. */
interface Drag {
  readonly kind: 'bend' | 'stretch';
  readonly index: number;
  readonly from: readonly Point[];
  readonly pointerId: number;
  /** The bends at the last place the pointer was, or `null` if it has not moved. */
  readonly last: Point[] | null;
}

/**
 * Handles to place the selected wire by hand: its bends, which move freely, and the stretches
 * between bends, which move across themselves. A double click on a stretch adds a bend, and on a
 * bend takes it away. While dragging it gives the bends to preview; each change, on letting go,
 * gives the new bends of the wire.
 */
@Component({
  selector: 'g[app-route-handles]',
  template: `
    @for (stretch of stretches(); track $index) {
      <svg:line
        class="stretch"
        [class.level]="stretch.level"
        [attr.x1]="stretch.from.x"
        [attr.y1]="stretch.from.y"
        [attr.x2]="stretch.to.x"
        [attr.y2]="stretch.to.y"
        (pointerdown)="start('stretch', $index, $event)"
        (pointermove)="move($event)"
        (pointerup)="end($event)"
        (pointercancel)="cancel($event)"
        (dblclick)="addAt($index, $event)"
      />
    }
    @for (bend of bends(); track $index) {
      <svg:g
        class="bend-handle"
        (pointerdown)="start('bend', $index + 1, $event)"
        (pointermove)="move($event)"
        (pointerup)="end($event)"
        (pointercancel)="cancel($event)"
        (dblclick)="remove($index + 1, $event)"
      >
        <svg:path class="bend-reach" [attr.d]="'M' + bend.x + ' ' + bend.y + 'h0.01'" />
        <svg:circle class="bend" [attr.cx]="bend.x" [attr.cy]="bend.y" r="2.2" />
      </svg:g>
    }
  `,
  styleUrl: './route-handles.scss',
  // Also on the window: a bend dragged onto its neighbour takes away the handle under the pointer.
  host: {
    '(window:pointerup)': 'end($event)',
    '(window:pointercancel)': 'cancel($event)',
  },
})
export class RouteHandlesComponent {
  /** The wire's route, terminals included. */
  readonly route = input.required<readonly Point[]>();
  /** The wire's new bends. */
  readonly bendsChange = output<Point[]>();
  /** The bends as a drag under way leaves them; `null` when it is over. */
  readonly bendsPreview = output<Point[] | null>();

  private readonly host = inject<ElementRef<SVGGElement>>(ElementRef);

  private drag: Drag | null = null;

  protected readonly bends = computed(() => this.route().slice(1, -1));
  protected readonly stretches = computed(() =>
    this.route()
      .slice(1)
      .map((to, index) => {
        const from = this.route()[index] ?? to;
        return { from, to, level: from.y === to.y };
      }),
  );

  protected start(kind: Drag['kind'], index: number, event: PointerEvent): void {
    event.stopPropagation();
    event.preventDefault();
    if (event.target instanceof Element) {
      event.target.setPointerCapture(event.pointerId);
    }
    this.drag = { kind, index, from: this.route(), pointerId: event.pointerId, last: null };
  }

  protected move(event: PointerEvent): void {
    const drag = this.drag;
    const point = drag === null ? null : this.toPanel(event);
    if (drag === null || point === null) {
      return;
    }
    const bends =
      drag.kind === 'bend'
        ? dragBend(drag.from, drag.index, point)
        : dragSegment(drag.from, drag.index, point);
    this.drag = { ...drag, last: bends };
    this.bendsPreview.emit(bends);
  }

  /** Letting go keeps the wire where the drag left it. */
  protected end(event: PointerEvent): void {
    const drag = this.drag;
    if (drag?.pointerId !== event.pointerId) {
      return;
    }
    this.drag = null;
    if (drag.last !== null) {
      this.bendsChange.emit(drag.last);
    }
    this.bendsPreview.emit(null);
  }

  /** The system took the finger away: the wire stays as it was. */
  protected cancel(event: PointerEvent): void {
    if (this.drag?.pointerId === event.pointerId) {
      this.drag = null;
      this.bendsPreview.emit(null);
    }
  }

  protected addAt(index: number, event: MouseEvent): void {
    const point = this.toPanel(event);
    if (point !== null) {
      this.bendsChange.emit(addBend(this.route(), index, point));
    }
  }

  protected remove(index: number, event: MouseEvent): void {
    event.stopPropagation();
    this.bendsChange.emit(removeBend(this.route(), index));
  }

  private toPanel(event: MouseEvent): Point | null {
    return toPlate(this.host.nativeElement, { x: event.clientX, y: event.clientY });
  }
}
