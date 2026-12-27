import { DOCUMENT } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { WIRE_COLORS } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { BreakdownStore } from '../multimeter/breakdown-store';
import { counted } from '../multimeter/meter-texts';
import { MultimeterStore } from '../multimeter/multimeter-store';
import { SimulationStore } from '../simulation-store';
import { WIRE_STYLE } from '../texts';

/** What is used while wiring: power, the multimeter and fault mode, the wire colour and delete. */
@Component({
  selector: 'app-toolbar',
  templateUrl: './toolbar.html',
  styleUrl: './toolbar.scss',
  host: { '[class.locked]': 'store.locked()' },
})
export class ToolbarComponent {
  protected readonly store = inject(AssemblyStore);
  protected readonly simulation = inject(SimulationStore);
  protected readonly meter = inject(MultimeterStore);
  protected readonly breakdowns = inject(BreakdownStore);
  private readonly document = inject(DOCUMENT);

  /** How the fault hunt is going: «2 medidas · 1 intento». */
  protected readonly huntCount = computed(() => {
    const hunt = this.breakdowns.session();
    return hunt === null
      ? ''
      : `${counted(hunt.measurements, 'medida')} · ${counted(hunt.attempts, 'intento')}`;
  });

  protected readonly colors = WIRE_COLORS.map((color) => ({ color, ...WIRE_STYLE[color] }));

  protected giveUp(): void {
    const confirmed = this.document.defaultView?.confirm(
      '¿Te rindes? Se dice dónde estaba la avería.',
    );
    if (confirmed === true) {
      this.breakdowns.giveUp();
    }
  }
}
