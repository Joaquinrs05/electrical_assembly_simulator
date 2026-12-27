import { Injectable, computed, inject, signal } from '@angular/core';
import { measure, type MeterMode, type MeterReading, type TerminalRef } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { NoticeBoard } from '../notice-board';
import { SimulationStore } from '../simulation-store';
import { BreakdownStore } from './breakdown-store';

interface ProbeSet {
  readonly red: TerminalRef | null;
  readonly black: TerminalRef | null;
}

const NO_PROBES: ProbeSet = { red: null, black: null };

/**
 * The multimeter: while it is out, a click on a terminal touches it with the red probe, the next
 * with the black one, and the next starts again with the red one. It measures the circuit as it
 * is now, powered or not, and follows it as it changes.
 */
@Injectable({ providedIn: 'root' })
export class MultimeterStore {
  private readonly assemblies = inject(AssemblyStore);
  private readonly simulation = inject(SimulationStore);
  private readonly breakdowns = inject(BreakdownStore);
  private readonly board = inject(NoticeBoard);
  private readonly probes = signal<ProbeSet>(NO_PROBES);

  readonly active = signal(false);
  readonly mode = signal<MeterMode>('volts');
  readonly red = computed(() => this.probes().red);
  readonly black = computed(() => this.probes().black);
  readonly reading = computed<MeterReading | null>(() => {
    const { red, black } = this.probes();
    if (red === null || black === null) {
      return null;
    }
    const assembly = this.assemblies.assembly();
    return measure(assembly, this.simulation.simulation(), { red, black }, this.mode());
  });

  constructor() {
    this.assemblies.onChange(() => {
      const { red, black } = this.probes();
      this.probes.set({ red: this.stillThere(red), black: this.stillThere(black) });
    });
  }

  /** Takes the multimeter out, or puts it away with its probes. */
  toggle(): void {
    this.probes.set(NO_PROBES);
    this.active.set(!this.active());
    if (this.active()) {
      this.assemblies.cancel();
      this.board.info('Multímetro: pincha un borne con la punta roja y otro con la negra.');
    } else {
      this.board.clear();
    }
  }

  /** Touches a terminal with the next probe. */
  probe(ref: TerminalRef): void {
    const { red, black } = this.probes();
    if (red === null || black !== null) {
      this.probes.set({ red: ref, black: null });
      return;
    }
    if (red.device === ref.device && red.terminal === ref.terminal) {
      return;
    }
    this.probes.set({ red, black: ref });
    this.breakdowns.countMeasurement();
  }

  setMode(mode: MeterMode): void {
    this.mode.set(mode);
  }

  /** The terminal a probe touches, if its device is still on the panel. */
  private stillThere(ref: TerminalRef | null): TerminalRef | null {
    const { devices } = this.assemblies.assembly();
    return devices.some((device) => device.id === ref?.device) ? ref : null;
  }
}
