import { Component, input, output } from '@angular/core';

/** The zoom buttons over the canvas. */
@Component({
  selector: 'app-logo-zoom',
  templateUrl: './logo-zoom.html',
  styleUrl: './logo-zoom.scss',
})
export class LogoZoomComponent {
  readonly percent = input.required<number>();
  /** A step out, −1, or in, 1. */
  readonly step = output<number>();
  /** Back to the normal size. */
  readonly normal = output();
}
