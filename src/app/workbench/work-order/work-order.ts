import { Component, computed, inject } from '@angular/core';
import type { DeviceMatch } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import { VERDICT_TEXT, isWarning, issueText, kindName, seconds, typeNames } from './issue-texts';
import { SchematicComponent } from './schematic/schematic';
import { WorkOrderStore } from './work-order-store';

/** The open work order: its schematic, what it needs, and the check of the panel. */
@Component({
  selector: 'app-work-order',
  imports: [SchematicComponent],
  templateUrl: './work-order.html',
  styleUrl: './work-order.scss',
})
export class WorkOrderComponent {
  protected readonly store = inject(WorkOrderStore);
  private readonly assemblies = inject(AssemblyStore);

  protected readonly exam = computed(() => this.store.mode() === 'exam');

  /** Each device the schematic needs, and how the panel stands on it. */
  protected readonly materials = computed(() => {
    const order = this.store.order();
    const matches = this.store.matches();
    return (order?.circuit.devices ?? []).flatMap((device, index) => {
      if (device.kind === 'mains') {
        return [];
      }
      const match = matches[index];
      const details = [
        ...(device.added ? ['de la alimentación'] : []),
        ...(device.delayS === null ? [] : [seconds(device.delayS)]),
      ];
      return [
        {
          name: device.label === '' ? '·' : device.label,
          what: [kindName(device.kind), ...details].join(', '),
          types: typeNames(device.types),
          ready: match?.problem === null,
          state: stateOf(match),
        },
      ];
    });
  });

  protected readonly verdict = computed(() => {
    const result = this.store.result();
    return result === null ? null : { kind: result.verdict, text: VERDICT_TEXT[result.verdict] };
  });

  protected readonly issues = computed(() => {
    const order = this.store.order();
    const result = this.store.result();
    if (order === null || result === null) {
      return [];
    }
    const context = {
      circuit: order.circuit,
      labelOf: (id: string) => this.assemblies.labelOf(id),
      describe: this.assemblies.describe.bind(this.assemblies),
      describeWire: (id: string) => {
        const wire = this.assemblies.assembly().wires.find((candidate) => candidate.id === id);
        return wire === undefined
          ? id
          : `${this.assemblies.describe(wire.from)} a ${this.assemblies.describe(wire.to)}`;
      },
    };
    return result.issues.map((issue) => ({
      text: issueText(issue, context),
      warning: isWarning(issue),
    }));
  });
}

/** How the panel stands on one schematic device. */
function stateOf(match: DeviceMatch | undefined): string {
  const panel = match?.panel ?? null;
  if (panel === null) {
    return match?.problem === 'unavailable' ? 'no hay pieza de clase' : 'falta';
  }
  return match?.problem === 'wrong-type'
    ? `${panel.label} no sirve`
    : `en el panel: ${panel.label}`;
}
