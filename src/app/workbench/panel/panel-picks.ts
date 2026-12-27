import { Injectable, inject } from '@angular/core';
import type { TerminalRef } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { BreakdownStore } from '../multimeter/breakdown-store';
import { MultimeterStore } from '../multimeter/multimeter-store';

/**
 * Where a click on the panel goes. While the user marks the fault, a click on a wire or on a
 * device (or one of its terminals) is the guess; with the multimeter out, a click on a terminal
 * is a probe; otherwise terminals start and end wires and a click selects.
 */
@Injectable({ providedIn: 'root' })
export class PanelPicks {
  private readonly store = inject(AssemblyStore);
  private readonly meter = inject(MultimeterStore);
  private readonly breakdowns = inject(BreakdownStore);

  /** Whether the next click says where the fault is, so nothing is dragged. */
  readonly guessing = this.breakdowns.guessing.asReadonly();

  terminal(ref: TerminalRef): void {
    if (this.breakdowns.guessing()) {
      this.breakdowns.guess({ kind: 'device', id: ref.device });
    } else if (this.meter.active()) {
      this.meter.probe(ref);
    } else {
      this.store.pickTerminal(ref);
    }
  }

  wire(id: string): void {
    if (this.breakdowns.guessing()) {
      this.breakdowns.guess({ kind: 'wire', id });
    } else {
      this.store.select({ kind: 'wire', id });
    }
  }

  device(id: string): void {
    if (this.breakdowns.guessing()) {
      this.breakdowns.guess({ kind: 'device', id });
    } else {
      this.store.select({ kind: 'device', id });
    }
  }
}
