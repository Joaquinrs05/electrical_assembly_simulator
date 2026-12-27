import { Component, computed, input, output, signal } from '@angular/core';
import type { BlockKind } from '../../../core';
import { helpOf } from './block-help';
import { BLOCK_NAME, PALETTE } from './logo-texts';

/** A name without capitals or accents, to search for it. */
function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** The blocks a program is made of, in their groups, with a search. */
@Component({
  selector: 'app-logo-palette',
  templateUrl: './logo-palette.html',
  styleUrl: './logo-palette.scss',
})
export class LogoPaletteComponent {
  /** On a phone it is unfolded over the canvas to choose a block. */
  readonly open = input(false);
  readonly chosen = output<BlockKind>();

  protected readonly names = BLOCK_NAME;
  protected readonly helpOf = helpOf;
  protected readonly search = signal('');

  /** The groups of blocks; while searching, only what matches, unfolded. */
  protected readonly palette = computed(() => {
    const wanted = plain(this.search().trim());
    return PALETTE.map(({ group, kinds, folded }) => ({
      group,
      kinds: kinds.filter((kind) => plain(BLOCK_NAME[kind]).includes(wanted)),
      open: wanted !== '' || folded !== true,
    })).filter((group) => group.kinds.length > 0);
  });

  protected find(event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.search.set(event.target.value);
    }
  }
}
