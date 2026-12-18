import { loadOpen } from './breakdowns';
import { deviceDef } from './catalog';
import type { Potential } from './electrical';
import { DisjointSets, terminalKey } from './nets';
import { DC_V, MAINS_V } from './potentials';
import { deviceState } from './sim-state';
import type { Simulation } from './simulator';
import type { Assembly, TerminalRef } from './types';

/** What the multimeter is set to: volts, or continuity (the beeper). */
export type MeterMode = 'volts' | 'continuity';

/** Where the two probes touch: the red one (+, VΩ) and the black one (COM). */
export interface Probes {
  readonly red: TerminalRef;
  readonly black: TerminalRef;
}

/**
 * What the multimeter shows. In volts, red against black: 230 V AC between line and neutral, ±24 V
 * DC on the power supply's side, 0 V otherwise. In continuity, with the panel unplugged: closed
 * (it beeps) through wires and closed contacts, through a load (a lamp's or a coil's resistance),
 * or open. Continuity is never measured with the panel plugged in.
 */
export type MeterReading =
  | { readonly kind: 'volts'; readonly volts: number; readonly ac: boolean }
  | { readonly kind: 'continuity'; readonly result: 'closed' | 'load' | 'open' }
  | { readonly kind: 'live' };

/** Measures between the probes on the solved circuit. */
export function measure(
  assembly: Assembly,
  simulation: Simulation,
  probes: Probes,
  mode: MeterMode,
): MeterReading {
  if (mode === 'volts') {
    return volts(simulation, probes);
  }
  if (simulation.state.supply) {
    return { kind: 'live' };
  }
  return { kind: 'continuity', result: continuity(assembly, simulation, probes) };
}

function volts(simulation: Simulation, probes: Probes): MeterReading {
  const at = (ref: TerminalRef): readonly Potential[] => {
    const net = simulation.netOf.get(terminalKey(ref));
    return net === undefined ? [] : (simulation.potentials[net] ?? []);
  };
  const [red, black] = [at(probes.red), at(probes.black)];
  const mains = (found: readonly Potential[]) => found.includes('N') || found.includes('PE');
  if ((red.includes('L') && mains(black)) || (black.includes('L') && mains(red))) {
    return { kind: 'volts', volts: MAINS_V, ac: true };
  }
  if (red.includes('+24') && black.includes('0V')) {
    return { kind: 'volts', volts: DC_V, ac: false };
  }
  if (red.includes('0V') && black.includes('+24')) {
    return { kind: 'volts', volts: -DC_V, ac: false };
  }
  return { kind: 'volts', volts: 0, ac: false };
}

function continuity(
  assembly: Assembly,
  simulation: Simulation,
  probes: Probes,
): 'closed' | 'load' | 'open' {
  const [red, black] = [probes.red, probes.black].map((ref) =>
    simulation.netOf.get(terminalKey(ref)),
  );
  if (red === undefined || black === undefined) {
    return 'open';
  }
  if (red === black) {
    return 'closed';
  }
  const throughLoads = new DisjointSets();
  const nets = new Set(simulation.netOf.values());
  nets.forEach((net) => {
    throughLoads.add(String(net));
  });
  for (const [a, b] of workingLoads(assembly, simulation)) {
    throughLoads.join(String(a), String(b));
  }
  return throughLoads.find(String(red)) === throughLoads.find(String(black)) ? 'load' : 'open';
}

/** The nets at the two ends of each lamp and coil that is neither burnt nor open. */
function workingLoads(assembly: Assembly, simulation: Simulation): (readonly [number, number])[] {
  const breakdowns = simulation.state.breakdowns ?? [];
  return assembly.devices.flatMap((device) => {
    const { burnt } = deviceState(simulation.state, device.id);
    return (deviceDef(device.type).loads ?? []).flatMap((load) => {
      const a = simulation.netOf.get(`${device.id}:${load.a}`);
      const b = simulation.netOf.get(`${device.id}:${load.b}`);
      const broken = burnt.includes(load.id) || loadOpen(breakdowns, device.id, load.id);
      return a === undefined || b === undefined || broken ? [] : [[a, b] as const];
    });
  });
}
