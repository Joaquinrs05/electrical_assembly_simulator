import { Component, computed, inject } from '@angular/core';
import { MAX_WIRES_PER_TERMINAL } from '../../core';
import { AssemblyStore } from './assembly-store';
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

  protected readonly empty = computed(() => this.store.assembly().devices.length === 0);
  protected readonly busy = computed(
    () => this.store.placing() !== null || this.store.pending() !== null,
  );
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
