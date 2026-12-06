import type { Circuit, CircuitDevice, CircuitDeviceKind } from '../cade-simu/circuit';
import { labelNames } from '../labels';
import type { Assembly, Device } from '../types';

/** What went wrong when looking for a schematic device on the panel. */
export type MatchProblem = 'missing' | 'wrong-type' | 'unavailable';

/** The panel device that plays a schematic device, if one does. */
export interface DeviceMatch {
  readonly panel: Device | null;
  readonly problem: MatchProblem | null;
}

/** Devices found by what they are when no label matches, since the panel has one of each. */
const BY_TYPE: readonly CircuitDeviceKind[] = ['mains', 'breaker', 'power-supply'];

/**
 * Finds the panel device that plays each schematic device: the one whose label carries its name
 * (K1 for −K1, or P/M for both P and M). The mains, the breaker and the power supply are also
 * found by type when the panel has just one that fits.
 */
export function matchDevices(circuit: Circuit, assembly: Assembly): DeviceMatch[] {
  return circuit.devices.map((wanted) => {
    if (wanted.types.length === 0) {
      return { panel: null, problem: 'unavailable' };
    }
    const panel = byName(wanted, assembly) ?? byType(wanted, assembly);
    if (panel === null) {
      return { panel: null, problem: 'missing' };
    }
    return { panel, problem: wanted.types.includes(panel.type) ? null : 'wrong-type' };
  });
}

function byName(wanted: CircuitDevice, assembly: Assembly): Device | null {
  if (wanted.name === '') {
    return null;
  }
  return assembly.devices.find((device) => labelNames(device.label).includes(wanted.name)) ?? null;
}

function byType(wanted: CircuitDevice, assembly: Assembly): Device | null {
  if (!BY_TYPE.includes(wanted.kind)) {
    return null;
  }
  const fitting = assembly.devices.filter((device) => wanted.types.includes(device.type));
  return fitting.length === 1 ? (fitting[0] ?? null) : null;
}
