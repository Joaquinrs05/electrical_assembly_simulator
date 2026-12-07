import { Component, computed, input, output } from '@angular/core';
import { addBend, dragBend, dragSegment, removeBend, type Point } from '../../../core';

/** A drag in progress: which bend or stretch, and the route as it was when the drag began. */
interface Drag {
  readonly kind: 'bend' | 'stretch';
  readonly index: number;
  readonly from: readonly Point[];
}

/**
 * Handles to place the selected wire by hand: its bends, which move freely, and the stretches
 * between bends, which move across themselves. A double click on a stretch adds a bend, and on a
 * bend takes it away. Each change gives the new bends of the wire.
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
        (pointerup)="end()"
        (dblclick)="addAt($index, $event)"
      />
    }
    @for (bend of bends(); track $index) {
      <svg:circle
        class="bend"
        [attr.cx]="bend.x"
        [attr.cy]="bend.y"
        r="2.2"
        (pointerdown)="start('bend', $index + 1, $event)"
        (pointermove)="move($event)"
        (pointerup)="end()"
        (dblclick)="remove($index + 1, $event)"
      />
    }
  `,
  styleUrl: './route-handles.scss',
})
export class RouteHandlesComponent {
  /** The wire's route, terminals included. */
  readonly route = input.required<readonly Point[]>();
  /** The wire's new bends. */
  readonly bendsChange = output<Point[]>();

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
    this.drag = { kind, index, from: this.route() };
  }

  protected move(event: PointerEvent): void {
    const drag = this.drag;
    const point = drag === null ? null : pointOf(event);
    if (drag === null || point === null) {
      return;
    }
    this.bendsChange.emit(
      drag.kind === 'bend'
        ? dragBend(drag.from, drag.index, point)
        : dragSegment(drag.from, drag.index, point),
    );
  }

  protected end(): void {
    this.drag = null;
  }

  protected addAt(index: number, event: MouseEvent): void {
    const point = pointOf(event);
    if (point !== null) {
      this.bendsChange.emit(addBend(this.route(), index, point));
    }
  }

  protected remove(index: number, event: MouseEvent): void {
    event.stopPropagation();
    this.bendsChange.emit(removeBend(this.route(), index));
  }
}

/** Where a pointer is on the plate, in millimetres. */
function pointOf(event: MouseEvent): Point | null {
  const target = event.target;
  const svg = target instanceof SVGElement ? target.ownerSVGElement : null;
  const matrix = svg?.getScreenCTM()?.inverse();
  if (matrix === undefined) {
    return null;
  }
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
  return { x: point.x, y: point.y };
}
