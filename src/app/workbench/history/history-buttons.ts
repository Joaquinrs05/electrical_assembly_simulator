import { Component, inject } from '@angular/core';
import { HistoryStore } from './history-store';

/** The buttons to undo and redo, over a corner of the panel. */
@Component({
  selector: 'app-history-buttons',
  templateUrl: './history-buttons.html',
  styleUrl: './history-buttons.scss',
})
export class HistoryButtonsComponent {
  protected readonly history = inject(HistoryStore);
}
