import { Component, computed, inject } from '@angular/core';
import { MAX_WIRES_PER_TERMINAL } from '../../core';
import { AssemblyStore } from './assembly-store';
import { SimulationStore } from './simulation-store';
import { PanelComponent } from './panel/panel';
import { PartsBinComponent } from './parts-bin/parts-bin';
import { ToolbarComponent } from './toolbar/toolbar';

/** The workbench: parts bin, toolbar, the panel and a status line. Free mode, for now. */
@Component({
  selector: 'app-workbench-page',
  imports: [PanelComponent, PartsBinComponent, ToolbarComponent],
  templateUrl: './workbench-page.html',
  styleUrl: './workbench-page.scss',
  host: { '(window:keydown)': 'onKey($event)' },
})
export class WorkbenchPage {
  protected readonly store = inject(AssemblyStore);
  protected readonly simulation = inject(SimulationStore);

  protected readonly busy = computed(
    () => this.store.placing() !== null || this.store.pending() !== null,
  );
  /** What is wrong with the power right now, for as long as it lasts. */
  protected readonly powerProblems = computed(() => {
    const simulation = this.simulation.simulation();
    const problems = simulation.protecting.map(
      (id) =>
        `La fuente ${this.store.labelOf(id)} se ha protegido: +V y −V están unidos. Quita la tensión y busca el cortocircuito.`,
    );
    return simulation.supplyCut
      ? ['No llega tensión: hay un cortocircuito antes del magnetotérmico.', ...problems]
      : problems;
  });
  protected readonly warnings = computed(() =>
    this.store
      .overloaded()
      .map(
        (entry) =>
          `${this.store.describe(entry.ref)} tiene ${String(entry.wires)} cables: el máximo son ${String(MAX_WIRES_PER_TERMINAL)} por borne.`,
      ),
  );

  protected onKey(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement) {
      return;
    }
    if (event.key === 'Escape') {
      this.store.cancel();
      this.store.select(null);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      this.store.deleteSelected();
    }
  }
}
