import { Component, computed, inject } from '@angular/core';
import type { Circuit, DeviceMatch, Verdict } from '../../../core';
import { AssemblyStore } from '../assembly-store';
import {
  VERDICT_TEXT,
  isWarning,
  issueText,
  kindName,
  seconds,
  typeNames,
  type IssueContext,
} from './issue-texts';
import { SchematicComponent } from './schematic/schematic';
import { WorkOrderStore } from './work-order-store';

/**
 * The schematic draws the timer's NO and NC contacts with different commons; on the class timer
 * both come out of 15.
 */
const SHARED_COMMON = 'sus contactos NA y NC salen los dos del común 15';

/** The open work order: its schematic, what it needs, and the check of the panel. */
@Component({
  selector: 'app-work-order',
  imports: [SchematicComponent],
  templateUrl: './work-order.html',
  styleUrl: './work-order.scss',
  host: { '[class.folded]': '!store.onTop()' },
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
        ...(device.sharedCommon ? [SHARED_COMMON] : []),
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

  /** The best result reached on this exercise, in words. */
  protected readonly best = computed(() => {
    const best = this.store.best();
    return best === null ? null : BEST_TEXT[best];
  });

  /** In guided mode, the next thing to do. */
  protected readonly hint = computed(() => {
    const order = this.store.order();
    if (order === null || !this.store.guided() || this.exam()) {
      return null;
    }
    const issue = this.store.hint();
    return issue === null
      ? 'Todo listo: pulsa Corregir.'
      : `Siguiente paso: ${issueText(issue, this.context(order.circuit))}`;
  });

  protected readonly issues = computed(() => {
    const order = this.store.order();
    const result = this.store.result();
    if (order === null || result === null) {
      return [];
    }
    const context = this.context(order.circuit);
    return result.issues.map((issue) => ({
      text: issueText(issue, context),
      warning: isWarning(issue),
    }));
  });

  /** While the panel has the screen for itself, what is being looked at: the next step or an issue. */
  protected readonly guide = computed(
    () => this.hint() ?? this.issues()[this.store.focus() ?? -1]?.text ?? null,
  );

  private context(circuit: Circuit): IssueContext {
    return {
      circuit,
      labelOf: (id: string) => this.assemblies.labelOf(id),
      describe: this.assemblies.describe.bind(this.assemblies),
      describeWire: (id: string) => {
        const wire = this.assemblies.assembly().wires.find((candidate) => candidate.id === id);
        return wire === undefined
          ? id
          : `${this.assemblies.describe(wire.from)} a ${this.assemblies.describe(wire.to)}`;
      },
    };
  }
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

/** The best result of an exercise, short. */
const BEST_TEXT: Readonly<Record<Verdict, string>> = {
  correct: 'bien',
  untidy: 'funciona, falta orden y presentación',
  'works-not-as-drawn': 'funciona, pero no como el esquema',
  'does-not-work': 'no funciona',
  incomplete: 'falta material',
};
