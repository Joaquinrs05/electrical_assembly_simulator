import { Component, computed, input, output } from '@angular/core';
import type { Potential, WireColor } from '../../../core';
import { LIVE_STYLE, WIRE_STYLE } from '../texts';

/** A wire between two terminals, drawn with its insulation colour over a darker sheath. */
@Component({
  selector: 'g[app-wire]',
  template: `
    <svg:g
      role="button"
      tabindex="0"
      [attr.aria-label]="name()"
      (pointerdown)="hold($event)"
      (click)="choose($event)"
      (keydown.enter)="choose($event)"
      (keydown.space)="$event.preventDefault(); choose($event)"
    >
      <path class="reach" [attr.d]="path()" />
      @if (liveStroke(); as stroke) {
        <path class="live" [attr.d]="path()" [attr.stroke]="stroke" />
      }
      <path class="sheath" [attr.d]="path()" />
      <path class="core" [attr.d]="path()" [attr.stroke]="stroke()" />
      @if (striped()) {
        <path class="stripe" [attr.d]="path()" />
      }
    </svg:g>
  `,
  styleUrl: './wire.scss',
  host: { class: 'wire', '[class.selected]': 'selected()' },
})
export class WireComponent {
  readonly path = input.required<string>();
  readonly color = input.required<WireColor>();
  readonly selected = input(false);
  /** What a screen reader says, such as "Cable marrón de Q1:2 a S1:13". */
  readonly name = input('');
  /** What reaches the wire, to colour it in the «ver tensión» view. */
  readonly live = input<Potential | null>(null);

  readonly pick = output();

  protected readonly stroke = computed(() => WIRE_STYLE[this.color()].stroke);
  protected readonly striped = computed(() => this.color() === 'green-yellow');
  protected readonly liveStroke = computed(() => {
    const live = this.live();
    return live === null ? null : LIVE_STYLE[live].stroke;
  });

  protected hold(event: Event): void {
    event.stopPropagation();
  }

  protected choose(event: Event): void {
    event.stopPropagation();
    this.pick.emit();
  }
}
