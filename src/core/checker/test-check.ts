/**
 * Builders for the checker specs: a schematic read into its circuit, and the start-stop of
 * `START_STOP` wired on the panel as drawn. Only the specs use this module.
 */
import { buildCircuit, type Circuit } from '../cade-simu/circuit';
import { readSchematic } from '../cade-simu/schematic';
import { circuit, device } from '../test-circuits';
import type { Assembly, Device } from '../types';
import { checkAssembly, type CheckResult } from './checker';

export function circuitOf(text: string): Circuit {
  const schematic = readSchematic(text);
  if (!schematic.ok) {
    throw new Error(`Expected a schematic, got ${JSON.stringify(schematic.error)}`);
  }
  return buildCircuit(schematic.value);
}

export function check(text: string, assembly: Assembly): CheckResult {
  return checkAssembly(circuitOf(text), assembly);
}

/** The devices of the start-stop, labelled as in the schematic. */
export const START_STOP_DEVICES: readonly Device[] = [
  device('P', 'np9-red'),
  device('M', 'np9-green'),
  device('K1', 'relay-3co'),
  device('H1', 'nd9-230v'),
];

/** The start-stop wired as drawn: K1 11-14 holds it in, K1 21-24 lights H1 from L. */
export const START_STOP_WIRING: readonly (readonly [string, string])[] = [
  ['V1:+V1', 'P:11'],
  ['P:12', 'M:13'],
  ['M:14', 'K1:A1'],
  ['K1:A2', 'V1:-V1'],
  ['P:12', 'K1:11'],
  ['K1:14', 'K1:A1'],
  ['Q1:2', 'K1:21'],
  ['K1:24', 'H1:X1'],
  ['H1:X2', 'Q1:4'],
];

/** The start-stop on the panel, with some wires changed. */
export function startStopPanel(
  options: {
    readonly devices?: readonly Device[];
    readonly without?: readonly (readonly [string, string])[];
    readonly extra?: readonly (readonly [string, string])[];
  } = {},
): Assembly {
  const skip = new Set((options.without ?? []).map((pair) => pair.join()));
  const wiring = START_STOP_WIRING.filter((pair) => !skip.has(pair.join()));
  return circuit(options.devices ?? START_STOP_DEVICES, ...wiring, ...(options.extra ?? []));
}
