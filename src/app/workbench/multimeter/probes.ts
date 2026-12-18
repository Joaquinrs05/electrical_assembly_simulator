import { Component, computed, inject, input } from '@angular/core';
import type { Assembly, Point, TerminalRef } from '../../../core';
import { wireEnd } from '../panel/scene';
import { MultimeterStore } from './multimeter-store';

/** The multimeter's probes on the panel: a red dot and a black dot on the terminals they touch. */
@Component({
  selector: 'g[app-probes]',
  template: `
    @for (probe of probes(); track probe.color) {
      <svg:circle
        [class]="'probe ' + probe.color"
        [attr.cx]="probe.point.x"
        [attr.cy]="probe.point.y"
        r="3.2"
      />
    }
  `,
  styles: `
    .probe {
      stroke: #fff;
      stroke-width: 0.8;
      pointer-events: none;
    }
    .red {
      fill: #d1342b;
    }
    .black {
      fill: #111;
    }
  `,
})
export class ProbesComponent {
  private readonly meter = inject(MultimeterStore);

  /** The assembly as drawn, so the probes follow a device being dragged. */
  readonly assembly = input.required<Assembly>();

  protected readonly probes = computed(() => {
    const at = (ref: TerminalRef | null): Point | null =>
      ref === null ? null : (wireEnd(this.assembly(), ref)?.point ?? null);
    return [
      { color: 'red', point: at(this.meter.red()) },
      { color: 'black', point: at(this.meter.black()) },
    ].flatMap(({ color, point }) => (point === null ? [] : [{ color, point }]));
  });
}
