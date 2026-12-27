import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, inject, viewChild } from '@angular/core';
import { AssemblyStore } from '../assembly-store';
import { WorkOrderStore } from '../work-order/work-order-store';

/** What is done with whole files, in the page's header: open a schematic, import, export and clear. */
@Component({
  selector: 'app-file-actions',
  templateUrl: './file-actions.html',
  styleUrl: './file-actions.scss',
})
export class FileActionsComponent {
  protected readonly store = inject(AssemblyStore);
  private readonly document = inject(DOCUMENT);
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('file');
  private readonly schematicInput = viewChild.required<ElementRef<HTMLInputElement>>('schematic');
  private readonly workOrders = inject(WorkOrderStore);

  protected exportFile(): void {
    this.download('montaje.json', this.store.exportJson());
  }

  /** Hands over the saved panel that could not be read, and stops offering it. */
  protected rescueUnreadable(): void {
    const text = this.store.unreadable();
    if (text !== null) {
      this.download('montaje-sin-leer.json', text);
      this.store.forgetUnreadable();
    }
  }

  private download(name: string, json: string): void {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = this.document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    URL.revokeObjectURL(url);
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
