import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, computed, inject, viewChild } from '@angular/core';
import { WIRE_COLORS } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { BreakdownStore } from '../multimeter/breakdown-store';
import { counted } from '../multimeter/meter-texts';
import { MultimeterStore } from '../multimeter/multimeter-store';
import { SimulationStore } from '../simulation-store';
import { WIRE_STYLE } from '../texts';
import { WorkOrderStore } from '../work-order/work-order-store';

/**
 * Power, the voltage view, the multimeter and fault mode, wire colour, delete, export, import,
 * clear and opening a schematic.
 */
@Component({
  selector: 'app-toolbar',
  templateUrl: './toolbar.html',
  styleUrl: './toolbar.scss',
})
export class ToolbarComponent {
  protected readonly store = inject(AssemblyStore);
  protected readonly simulation = inject(SimulationStore);
  protected readonly meter = inject(MultimeterStore);
  protected readonly breakdowns = inject(BreakdownStore);
  private readonly document = inject(DOCUMENT);
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('file');
  private readonly schematicInput = viewChild.required<ElementRef<HTMLInputElement>>('schematic');
  private readonly workOrders = inject(WorkOrderStore);

  /** How the fault hunt is going: «2 medidas · 1 intento». */
  protected readonly huntCount = computed(() => {
    const hunt = this.breakdowns.session();
    return hunt === null
      ? ''
      : `${counted(hunt.measurements, 'medida')} · ${counted(hunt.attempts, 'intento')}`;
  });

  protected readonly colors = WIRE_COLORS.map((color) => ({ color, ...WIRE_STYLE[color] }));

  protected exportFile(): void {
    const blob = new Blob([this.store.exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = this.document.createElement('a');
    link.href = url;
    link.download = 'montaje.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  protected giveUp(): void {
    const confirmed = this.document.defaultView?.confirm(
      '¿Te rindes? Se dice dónde estaba la avería.',
    );
    if (confirmed === true) {
      this.breakdowns.giveUp();
    }
  }

  protected chooseFile(): void {
    this.fileInput().nativeElement.click();
  }

  protected importFile(): void {
    const input = this.fileInput().nativeElement;
    const file = input.files?.item(0);
    if (file === null || file === undefined) {
      return;
    }
    void file.text().then((text) => {
      this.store.importJson(text);
      input.value = '';
    });
  }

  protected chooseSchematic(): void {
    this.schematicInput().nativeElement.click();
  }

  /** Opens a .cad: CADe_SIMU writes its files in Windows-1252, not UTF-8. */
  protected openSchematic(): void {
    const input = this.schematicInput().nativeElement;
    const file = input.files?.item(0);
    if (file === null || file === undefined) {
      return;
    }
    void file.arrayBuffer().then((bytes) => {
      this.workOrders.openText(file.name, new TextDecoder('windows-1252').decode(bytes));
      input.value = '';
    });
  }

  protected clear(): void {
    const confirmed = this.document.defaultView?.confirm(
      '¿Vaciar el panel? Se quitan todas las piezas, cables y puentes.',
    );
    if (confirmed === true) {
      this.store.clearAll();
    }
  }
}
