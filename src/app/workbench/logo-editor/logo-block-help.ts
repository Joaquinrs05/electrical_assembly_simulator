import { Component, input } from '@angular/core';
import type { BlockKind } from '../../../core';
import { helpOf } from './block-help';

/** What the selected block does, what its letters stand for and what its pins are for. */
@Component({
  selector: 'app-logo-block-help',
  templateUrl: './logo-block-help.html',
  styleUrl: './logo-block-help.scss',
})
export class LogoBlockHelpComponent {
  readonly kind = input.required<BlockKind>();

  protected readonly helpOf = helpOf;
}
