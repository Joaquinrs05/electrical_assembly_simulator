import { Component, computed, input, output } from '@angular/core';
import type { WireColor } from '../../../core';
import { WIRE_STYLE } from '../texts';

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
    >
      <path class="reach" [attr.d]="path()" />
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

  readonly pick = output();

  protected readonly stroke = computed(() => WIRE_STYLE[this.color()].stroke);
  protected readonly striped = computed(() => this.color() === 'green-yellow');

  protected hold(event: Event): void {
    event.stopPropagation();
  }

  protected choose(event: Event): void {
    event.stopPropagation();
    this.pick.emit();
  }
}
