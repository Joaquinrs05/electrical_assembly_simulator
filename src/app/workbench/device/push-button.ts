import { Component, input, output } from '@angular/core';

/** Where the key of a push button is: square, or round when the corner is half its size. */
export interface KeyFace {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly corner: number;
}

/** The key of a push button, down for as long as a pointer or Space is on it. */
@Component({
  selector: 'g[app-push-button]',
  template: `
    <svg:rect
      class="button actuator momentary"
      [class.green]="color() === 'green'"
      [class.red]="color() === 'red'"
      [class.pressed]="held()"
      [attr.x]="face().x"
      [attr.y]="face().y"
      [attr.width]="face().size"
      [attr.height]="face().size"
      [attr.rx]="face().corner"
      role="button"
      [attr.tabindex]="tabStop()"
      [attr.aria-label]="name()"
      (pointerdown)="down.emit($event)"
      (pointerup)="up.emit($event)"
      (pointercancel)="up.emit($event)"
      (keydown.space)="down.emit($event)"
      (keyup.space)="up.emit($event)"
    />
  `,
  styleUrl: './push-button.scss',
})
export class PushButtonComponent {
  readonly color = input.required<'green' | 'red'>();
  readonly face = input.required<KeyFace>();
  /** What a screen reader says. */
  readonly name = input.required<string>();
  readonly held = input(false);
  /** Its `tabindex`: out of reach on a picture. */
  readonly tabStop = input(0);

  readonly down = output<Event>();
  readonly up = output<Event>();
}
