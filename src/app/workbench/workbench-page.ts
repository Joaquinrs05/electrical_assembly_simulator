import { Component, computed, inject } from '@angular/core';
import { MAX_DELAY_S, MAX_WIRES_PER_TERMINAL, MIN_DELAY_S, delayOf, deviceDef } from '../../core';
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
  protected readonly delayRange = { min: MIN_DELAY_S, max: MAX_DELAY_S };

  /** The selected timer relay, if any, with its delay. */
  protected readonly selectedTimer = computed(() => {
    const selection = this.store.selection();
    const device =
      selection?.kind === 'device'
        ? this.store.assembly().devices.find((candidate) => candidate.id === selection.id)
        : undefined;
    const timer = device === undefined ? undefined : deviceDef(device.type).timer;
    if (device === undefined || timer === undefined) {
      return null;
    }
    return { id: device.id, label: device.label, delayS: delayOf(timer, device.settings) };
  });

  protected readonly busy = computed(
    () => this.store.placing() !== null || this.store.pending() !== null,
  );
  /** What is wrong with the power supply right now, for as long as it lasts. */
  protected readonly powerProblems = computed(() =>
    this.simulation
      .simulation()
      .protecting.map(
        (id) =>
          `La fuente ${this.store.labelOf(id)} se ha protegido: +V y −V están unidos. Quita la tensión y busca el cortocircuito.`,
      ),
  );
  protected readonly warnings = computed(() =>
    this.store
      .overloaded()
      .map(
        (entry) =>
          `${this.store.describe(entry.ref)} tiene ${String(entry.wires)} cables: el máximo son ${String(MAX_WIRES_PER_TERMINAL)} por borne.`,
      ),
  );

  protected setDelay(id: string, event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.simulation.adjustDelay(id, event.target.valueAsNumber);
    }
  }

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
