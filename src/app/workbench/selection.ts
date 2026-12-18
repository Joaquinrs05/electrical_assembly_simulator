import {
  removeDevice,
  removeDuct,
  removeJumper,
  removeRail,
  removeWire,
  type Assembly,
  type AssemblyError,
  type Result,
  type TerminalRef,
} from '../../core';

/** What is selected on the panel. */
export interface Selection {
  readonly kind: 'device' | 'wire' | 'jumper' | 'rail' | 'duct';
  /** A device, wire or jumper id, or the number of a rail or duct. */
  readonly id: string;
}

/** The first end of a wire or a jumper, waiting for the second one. */
export type Pending =
  | { readonly kind: 'terminal'; readonly ref: TerminalRef }
  | { readonly kind: 'slot'; readonly device: string };

/** Takes the selected thing off the panel: a device with its wires, a wire, a jumper, a rail or a duct. */
export function removeSelected(
  assembly: Assembly,
  selection: Selection,
): Result<Assembly, AssemblyError> {
  switch (selection.kind) {
    case 'device':
      return removeDevice(assembly, selection.id);
    case 'wire':
      return removeWire(assembly, selection.id);
    case 'jumper':
      return removeJumper(assembly, selection.id);
    case 'rail':
      return removeRail(assembly, Number(selection.id));
    case 'duct':
      return removeDuct(assembly, Number(selection.id));
  }
}
