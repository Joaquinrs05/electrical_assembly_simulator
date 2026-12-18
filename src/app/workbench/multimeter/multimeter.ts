import { Component, computed, inject } from '@angular/core';
import type { TerminalRef } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { meterHint, meterText } from './meter-texts';
import { MultimeterStore } from './multimeter-store';

/** The multimeter's face: its display, its dial (volts or continuity) and where its probes are. */
@Component({
  selector: 'app-multimeter',
  templateUrl: './multimeter.html',
  styleUrl: './multimeter.scss',
})
export class MultimeterComponent {
  protected readonly meter = inject(MultimeterStore);
  private readonly assemblies = inject(AssemblyStore);

  protected readonly display = computed(() => meterText(this.meter.reading()));
  protected readonly hint = computed(() => meterHint(this.meter.reading()));
  protected readonly beeping = computed(() => {
    const reading = this.meter.reading();
    return reading?.kind === 'continuity' && reading.result === 'closed';
  });
  protected readonly red = computed(() => this.where(this.meter.red()));
  protected readonly black = computed(() => this.where(this.meter.black()));

  private where(ref: TerminalRef | null): string {
    return ref === null ? '—' : this.assemblies.describe(ref);
  }
}
