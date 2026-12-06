import { DisjointSets } from '../nets';
import { fail, ok, type Point, type Result } from '../types';
import { readRecords, type CadError, type CadRecord } from './records';
import { DRAWING_CODES, JUNCTION_CODE, SYMBOLS, WIRE_CODES, type SymbolDef } from './symbols';

/** A pin of a symbol, where it is drawn and the net it is on. */
export interface SchematicPin {
  readonly name: string;
  readonly at: Point;
  readonly net: number;
}

/** A symbol as drawn: its code, what it is, its label, its pins, and the settings written after them. */
export interface SchematicSymbol {
  readonly code: number;
  readonly def: SymbolDef;
  readonly label: string;
  readonly at: Point;
  readonly pins: readonly SchematicPin[];
  /** Names after the pins, such as the seconds of a timer coil (`0`, `3`). */
  readonly settings: readonly string[];
}

/** A straight wire of the drawing, with the net it belongs to. */
export interface SchematicWire {
  readonly from: Point;
  readonly to: Point;
  readonly net: number;
}

/** A CADe_SIMU schematic: its symbols, wires and junction points, joined into nets. */
export interface Schematic {
  readonly symbols: readonly SchematicSymbol[];
  readonly wires: readonly SchematicWire[];
  readonly junctions: readonly Point[];
  readonly netCount: number;
}

interface Placed {
  readonly code: number;
  readonly def: SymbolDef;
  readonly label: string;
  readonly at: Point;
  readonly pins: readonly { readonly name: string; readonly at: Point }[];
  readonly settings: readonly string[];
}

interface Drawing {
  readonly symbols: readonly Placed[];
  readonly wires: readonly { readonly from: Point; readonly to: Point }[];
  readonly junctions: readonly Point[];
}

/**
 * Reads a CADe_SIMU V4.2 file. Wires join at their ends and at junction points; a wire that only
 * reaches the middle of another, or crosses it, does not join it. A pin joins the wires that end on it.
 */
export function readSchematic(text: string): Result<Schematic, CadError> {
  const records = readRecords(text);
  if (!records.ok) {
    return records;
  }
  const drawing = sortRecords(records.value);
  if (!drawing.ok) {
    return drawing;
  }
  return drawing.value.symbols.length === 0 ? fail({ kind: 'empty' }) : ok(connect(drawing.value));
}

function sortRecords(records: readonly CadRecord[]): Result<Drawing, CadError> {
  const symbols: Placed[] = [];
  const wires: { from: Point; to: Point }[] = [];
  const junctions: Point[] = [];
  for (const record of records) {
    const [x = 0, y = 0, x2 = 0, y2 = 0] = record.fields.slice(8, 12);
    if (WIRE_CODES.includes(record.code)) {
      wires.push({ from: { x, y }, to: { x: x2, y: y2 } });
    } else if (record.code === JUNCTION_CODE) {
      junctions.push({ x, y });
    } else if (!DRAWING_CODES.includes(record.code)) {
      const def = SYMBOLS.get(record.code);
      if (def === undefined) {
        return fail({ kind: 'unknown-symbol', code: record.code, label: record.label });
      }
      symbols.push(place(record, def, { x, y }));
    }
  }
  return ok({ symbols, wires, junctions });
}

function place(record: CadRecord, def: SymbolDef, at: Point): Placed {
  const names = def.names ?? record.names;
  const pins = def.pins.map(([dx, dy], index) => ({
    name: names[index] ?? String(index + 1),
    at: { x: at.x + dx, y: at.y + dy },
  }));
  const settings = def.names === undefined ? record.names.slice(def.pins.length) : [];
  return { code: record.code, def, label: record.label, at, pins, settings };
}

function connect(drawing: Drawing): Schematic {
  const sets = new DisjointSets();
  const key = (point: Point): string => `${String(point.x)},${String(point.y)}`;
  const points = [
    ...drawing.wires.flatMap((wire) => [wire.from, wire.to]),
    ...drawing.junctions,
    ...drawing.symbols.flatMap((placed) => placed.pins.map((pin) => pin.at)),
  ];
  points.forEach((point) => {
    sets.add(key(point));
  });
  drawing.wires.forEach((wire, index) => {
    const id = `wire ${String(index)}`;
    sets.add(id);
    sets.join(id, key(wire.from));
    sets.join(id, key(wire.to));
    drawing.junctions
      .filter((point) => onWire(point, wire))
      .forEach((point) => {
        sets.join(id, key(point));
      });
  });
  const numbering = new Map<string, number>();
  const netOf = (id: string): number => {
    const root = sets.find(id);
    const net = numbering.get(root) ?? numbering.size;
    numbering.set(root, net);
    return net;
  };
  const symbols = drawing.symbols.map((placed) => ({
    ...placed,
    pins: placed.pins.map((pin) => ({ ...pin, net: netOf(key(pin.at)) })),
  }));
  const wires = drawing.wires.map((wire, index) => ({
    ...wire,
    net: netOf(`wire ${String(index)}`),
  }));
  return { symbols, wires, junctions: drawing.junctions, netCount: numbering.size };
}

/** Whether a point lies on a straight wire, ends included. */
function onWire(point: Point, wire: { readonly from: Point; readonly to: Point }): boolean {
  const within = (value: number, a: number, b: number): boolean =>
    value >= Math.min(a, b) && value <= Math.max(a, b);
  const cross =
    (wire.to.x - wire.from.x) * (point.y - wire.from.y) -
    (wire.to.y - wire.from.y) * (point.x - wire.from.x);
  return (
    cross === 0 &&
    within(point.x, wire.from.x, wire.to.x) &&
    within(point.y, wire.from.y, wire.to.y)
  );
}
