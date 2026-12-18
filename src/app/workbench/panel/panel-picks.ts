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

  /** A press on a device's body: the guess, if the user is marking the fault. Returns whether it was. */
  device(id: string): boolean {
    if (!this.breakdowns.guessing()) {
      return false;
    }
    this.breakdowns.guess({ kind: 'device', id });
    return true;
  }
}
