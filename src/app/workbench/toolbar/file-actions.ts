import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, inject, viewChild } from '@angular/core';
import { AssemblyStore } from '../assembly-store';
import { downloadJson, readChosen } from '../files';
import { NoticeBoard } from '../notice-board';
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
  private readonly board = inject(NoticeBoard);

  protected exportFile(): void {
    downloadJson(this.document, 'montaje.json', this.store.exportJson());
  }

  /** Hands over the saved panel that could not be read, and stops offering it. */
  protected rescueUnreadable(): void {
    const text = this.store.unreadable();
    if (text !== null) {
      downloadJson(this.document, 'montaje-sin-leer.json', text);
      this.store.forgetUnreadable();
    }
  }

  protected chooseFile(): void {
    this.fileInput().nativeElement.click();
  }

  protected importFile(): void {
    this.open(this.fileInput().nativeElement, ({ bytes }) => {
      if (
        this.store.empty() ||
        this.confirmed('¿Importar el montaje? Sustituye al que hay en el panel.')
      ) {
        this.store.importJson(new TextDecoder().decode(bytes));
      }
    });
  }

  protected chooseSchematic(): void {
    this.schematicInput().nativeElement.click();
  }

  /** Opens a .cad: CADe_SIMU writes its files in Windows-1252, not UTF-8. */
  protected openSchematic(): void {
    this.open(this.schematicInput().nativeElement, ({ name, bytes }) => {
      this.workOrders.openText(name, new TextDecoder('windows-1252').decode(bytes));
    });
  }

  protected clear(): void {
    if (this.confirmed('¿Vaciar el panel? Se quitan todas las piezas, cables y puentes.')) {
      this.store.clearAll();
    }
  }

  /** Reads the file chosen in an input and hands it over, or says that it cannot be read. */
  private open(
    input: HTMLInputElement,
    use: (file: { name: string; bytes: ArrayBuffer }) => void,
  ): void {
    void readChosen(input).then(
      (file) => {
        if (file !== null) {
          use(file);
        }
      },
      () => {
        this.board.error('No se ha podido leer el archivo.');
      },
    );
  }

  private confirmed(question: string): boolean {
    return this.document.defaultView?.confirm(question) === true;
  }
}
