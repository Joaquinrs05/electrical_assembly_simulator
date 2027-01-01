import { Component, computed, inject } from '@angular/core';
import {
  MAX_DELAY_S,
  MAX_LABEL_LENGTH,
  MAX_WIRES_PER_TERMINAL,
  MIN_DELAY_S,
  clearRoutes,
  delayOf,
  deviceDef,
  labelNames,
  modeOf,
} from '../../core';
import { AssemblyStore } from './assembly-store';
import { BrowserStorage } from './browser-storage';
import { HistoryButtonsComponent } from './history/history-buttons';
import { historyKey } from './history/history-keys';
import { HistoryStore } from './history/history-store';
import { LogoEditorComponent } from './logo-editor/logo-editor';
import { LogoEditorStore } from './logo-editor/logo-editor-store';
import { SimulationStore } from './simulation-store';
import { PanelComponent } from './panel/panel';
import { PartsBinComponent } from './parts-bin/parts-bin';
import { ToolbarComponent } from './toolbar/toolbar';
import { WorkOrderComponent } from './work-order/work-order';
import { WorkOrderStore } from './work-order/work-order-store';

/** The workbench: parts bin, toolbar, the panel, the open work order and a status line. */
@Component({
  selector: 'app-workbench-page',
  imports: [
    HistoryButtonsComponent,
    LogoEditorComponent,
    PanelComponent,
    PartsBinComponent,
    ToolbarComponent,
    WorkOrderComponent,
  ],
  templateUrl: './workbench-page.html',
  styleUrl: './workbench-page.scss',
  host: {
    '(window:keydown)': 'onKey($event)',
    '[class.with-order]': 'workOrders.order() !== null',
    '[class.order-on-top]': 'workOrders.order() !== null && workOrders.onTop()',
  },
})
export class WorkbenchPage {
  protected readonly store = inject(AssemblyStore);
  protected readonly storage = inject(BrowserStorage);
  protected readonly simulation = inject(SimulationStore);
  protected readonly workOrders = inject(WorkOrderStore);
  protected readonly logoEditor = inject(LogoEditorStore);
  private readonly history = inject(HistoryStore);
  protected readonly delayRange = { min: MIN_DELAY_S, max: MAX_DELAY_S };
  protected readonly maxLabelLength = MAX_LABEL_LENGTH;

  /** The selected device, if it is a LOGO that can be programmed. */
  protected readonly selectedLogo = computed(() => {
    const device = this.selectedDevice();
    return device !== null && deviceDef(device.type).step !== undefined ? device : null;
  });

  /** The selected device, if it can be renamed (the mains feed cannot). */
  protected readonly selectedDevice = computed(() => {
    const selection = this.store.selection();
    const device =
      selection?.kind === 'device'
        ? this.store.assembly().devices.find((candidate) => candidate.id === selection.id)
        : undefined;
    return device === undefined || deviceDef(device.type).fixed === true ? null : device;
  });

  /** Labels of the open schematic that the selected device could take and no other device has. */
  protected readonly labelSuggestions = computed(() => {
    const device = this.selectedDevice();
    const order = this.workOrders.order();
    if (device === null || order === null) {
      return [];
    }
    const taken = new Set(
      this.store
        .assembly()
        .devices.filter((other) => other.id !== device.id)
        .flatMap((other) => labelNames(other.label)),
    );
    return order.circuit.devices
      .filter((wanted) => wanted.name !== '' && wanted.types.includes(device.type))
      .map((wanted) => wanted.name)
      .filter((name) => !taken.has(name));
  });

  /** The id of the selected wire, which can be sent back through the ducts. */
  protected readonly selectedWire = computed(() => {
    const selection = this.store.selection();
    return selection?.kind === 'wire' ? selection.id : null;
  });

  /** The selected timer relay, if any, with its delay. */
  protected readonly selectedTimer = computed(() => {
    const device = this.selectedDevice();
    const timer = device === null ? undefined : deviceDef(device.type).timer;
    if (device === null || timer === undefined) {
      return null;
    }
    return {
      id: device.id,
      label: device.label,
      delayS: delayOf(timer, device.settings),
      mode: modeOf(timer, device.settings),
    };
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

  protected rename(id: string, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || this.store.rename(id, input.value)) {
      return;
    }
    input.value = this.selectedDevice()?.label ?? input.value;
  }

  /** Sends the given wires, or all of them, back through the ducts. */
  protected throughDucts(ids?: readonly string[]): void {
    this.store.change((assembly) => clearRoutes(assembly, ids));
  }

  protected setMode(id: string, event: Event): void {
    const value = event.target instanceof HTMLSelectElement ? event.target.value : '';
    if (value === 'on-delay' || value === 'off-delay') {
      this.simulation.adjustMode(id, value);
    }
  }

  protected setDelay(id: string, event: Event): void {
    if (event.target instanceof HTMLInputElement) {
      this.simulation.adjustDelay(id, event.target.valueAsNumber);
    }
  }

  protected onKey(event: KeyboardEvent): void {
    const target = event.target;
    const typing = target instanceof Element && target.matches('input, select, textarea');
    if (typing || this.logoEditor.isOpen()) {
      return;
    }
    const asked = historyKey(event);
    if (asked !== null) {
      event.preventDefault();
      this.history[asked]();
    } else if (event.key === 'Escape') {
      this.store.cancel();
      this.store.select(null);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      this.store.deleteSelected();
    }
  }
}
