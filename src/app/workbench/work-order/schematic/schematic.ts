import { Component, computed, input } from '@angular/core';
import type { Circuit, Point, Schematic, SymbolKind } from '../../../../core';
import { NOTHING, type Highlight } from '../highlight';
import { seconds } from '../issue-texts';

/** Room around the drawing, in schematic units. */
const MARGIN = 8;

/** A symbol as drawn: where it is, what it is, and whether it is marked. */
interface SymbolView {
  readonly index: number;
  readonly kind: SymbolKind;
  readonly nc: boolean;
  readonly at: Point;
  readonly label: string;
  readonly pins: readonly { readonly name: string; readonly x: number; readonly y: number }[];
  /** A timer coil's delay. */
  readonly note: string;
  readonly flagged: boolean;
}

/**
 * The work order's schematic, redrawn from the CADe_SIMU file with plain IEC symbols. The nets and
 * parts of the issue in focus are marked.
 */
@Component({
  selector: 'app-schematic',
  templateUrl: './schematic.html',
  styleUrl: './schematic.scss',
})
export class SchematicComponent {
  readonly schematic = input.required<Schematic>();
  readonly circuit = input.required<Circuit>();
  readonly name = input('');
  readonly highlight = input<Highlight>(NOTHING);

  protected readonly viewBox = computed(() => {
    const { symbols, wires } = this.schematic();
    const points = [
      ...symbols.flatMap((placed) => [placed.at, ...placed.pins.map((pin) => pin.at)]),
      ...wires.flatMap((wire) => [wire.from, wire.to]),
    ];
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const left = Math.min(...xs) - MARGIN - 8;
    const top = Math.min(...ys) - MARGIN;
    const width = Math.max(...xs) - left + MARGIN + 8;
    const height = Math.max(...ys) - top + MARGIN;
    return [left, top, width, height].map(String).join(' ');
  });

  protected readonly wires = computed(() => {
    const { drawnNets } = this.circuit();
    const marked = this.highlight().nets;
    return this.schematic().wires.map((wire) => ({
      ...wire,
      flagged: marked.has(drawnNets[wire.net] ?? -1),
    }));
  });

  protected readonly junctions = computed(() => this.schematic().junctions);

  protected readonly symbols = computed<SymbolView[]>(() => {
    const circuit = this.circuit();
    const marked = this.highlight().elements;
    return this.schematic().symbols.map((placed, index) => {
      const parts = circuit.elements.flatMap((element, at) =>
        element.symbol === index ? [at] : [],
      );
      const owner = circuit.devices[circuit.elements[parts[0] ?? -1]?.device ?? -1];
      const delayS = placed.def.kind === 'coil' ? (owner?.delayS ?? null) : null;
      return {
        index,
        kind: placed.def.kind,
        nc: placed.def.contact === 'nc',
        at: placed.at,
        label: placed.label,
        pins: placed.pins.map((pin) => ({
          name: pin.name,
          x: pin.at.x - placed.at.x,
          y: pin.at.y - placed.at.y,
        })),
        note: delayS === null ? '' : seconds(delayS),
        flagged: parts.some((part) => marked.has(part)),
      };
    });
  });

  protected translate(point: Point): string {
    return `translate(${String(point.x)} ${String(point.y)})`;
  }
}
