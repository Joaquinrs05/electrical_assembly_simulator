import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, inject, viewChild } from '@angular/core';
import { WIRE_COLORS } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { SimulationStore } from '../simulation-store';
import { WIRE_STYLE } from '../texts';

/** Power, the voltage view, wire colour, delete, export, import and clear. */
@Component({
  selector: 'app-toolbar',
  templateUrl: './toolbar.html',
  styleUrl: './toolbar.scss',
})
export class ToolbarComponent {
  protected readonly store = inject(AssemblyStore);
  protected readonly simulation = inject(SimulationStore);
  private readonly document = inject(DOCUMENT);
  private readonly fileInput = viewChild.required<ElementRef<HTMLInputElement>>('file');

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

  protected clear(): void {
    const confirmed = this.document.defaultView?.confirm(
      '¿Vaciar el panel? Se quitan todas las piezas, cables y puentes.',
    );
    if (confirmed === true) {
      this.store.clearAll();
    }
  }
}
