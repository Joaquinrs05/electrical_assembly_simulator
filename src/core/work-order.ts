import { buildCircuit, type Circuit } from './cade-simu/circuit';
import type { CadError } from './cade-simu/records';
import { readSchematic, type Schematic } from './cade-simu/schematic';
import { ok, type Result } from './types';

/** Practice: check whenever you like. Exam: only the schematic, checked when handed in. */
export type WorkMode = 'practice' | 'exam';

/** A schematic to build on the panel: its name, its drawing and the circuit it asks for. */
export interface WorkOrder {
  readonly name: string;
  readonly schematic: Schematic;
  readonly circuit: Circuit;
}

/** The open work order as it is kept between visits: the file's text, not what was read from it. */
export interface SavedWorkOrder {
  readonly name: string;
  readonly cad: string;
  readonly mode: WorkMode;
}

/** Version of the saved work order. Changing the format means a new version and a migration. */
export const WORK_ORDER_FORMAT_VERSION = 1;

const MODES: readonly unknown[] = ['practice', 'exam'] satisfies WorkMode[];

/** Reads a CADe_SIMU file into a work order. */
export function readWorkOrder(name: string, cad: string): Result<WorkOrder, CadError> {
  const schematic = readSchematic(cad);
  if (!schematic.ok) {
    return schematic;
  }
  return ok({ name, schematic: schematic.value, circuit: buildCircuit(schematic.value) });
}

/** The open work order as versioned JSON, for localStorage. */
export function serializeWorkOrder(order: SavedWorkOrder): string {
  return JSON.stringify({ version: WORK_ORDER_FORMAT_VERSION, ...order });
}

/** Reads a work order saved by `serializeWorkOrder`, or `null` if it cannot. */
export function parseWorkOrder(text: string): SavedWorkOrder | null {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof root !== 'object' || root === null) {
    return null;
  }
  const fields = root as Readonly<Record<string, unknown>>;
  const { version, name, cad, mode } = fields;
  const valid =
    version === WORK_ORDER_FORMAT_VERSION &&
    typeof name === 'string' &&
    typeof cad === 'string' &&
    MODES.includes(mode);
  return valid ? { name, cad, mode: mode as WorkMode } : null;
}
