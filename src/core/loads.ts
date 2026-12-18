import { loadOpen } from './breakdowns';
import { deviceDef } from './catalog';
import type { LoadKind } from './electrical';
import { voltageAcross, type Evaluation } from './potentials';
import { deviceState, withDevice, type SimState } from './sim-state';
import type { Assembly } from './types';

/** Above this share of its rated voltage a load burns out; from the lower one up it works. */
const BURN_RATIO = 1.1;
const WORK_RATIO = 0.85;

/** One load of one device, such as the X1-X2 light of H1 or the A1-A2 coil of K1. */
export interface LoadRef {
  readonly device: string;
  readonly load: string;
}

/** A load that got more than it can take. */
export interface Burn extends LoadRef {
  readonly loadKind: LoadKind;
  readonly volts: number;
  readonly ratedV: number;
}

/** What the loads do in one evaluation of the circuit. */
export interface LoadReading {
  readonly lit: readonly LoadRef[];
  readonly energized: readonly LoadRef[];
  readonly burns: readonly Burn[];
}

/** Lamps light and coils pull in at their rated voltage; above it, they burn out. */
export function readLoads(
  assembly: Assembly,
  state: SimState,
  evaluation: Evaluation,
): LoadReading {
  const lit: LoadRef[] = [];
  const energized: LoadRef[] = [];
  const burns: Burn[] = [];
  for (const device of assembly.devices) {
    for (const load of deviceDef(device.type).loads ?? []) {
      if (!intact(state, device.id, load.id)) {
        continue;
      }
      const ref = { device: device.id, load: load.id };
      const volts = voltageAcross(evaluation, device.id, load);
      if (volts > load.ratedV * BURN_RATIO) {
        burns.push({ ...ref, loadKind: load.kind, volts, ratedV: load.ratedV });
      } else if (volts >= (load.minV ?? load.ratedV * WORK_RATIO)) {
        (load.kind === 'lamp' ? lit : energized).push(ref);
      }
    }
  }
  return { lit, energized, burns };
}

/** Whether a load can work: it has not burnt out and no breakdown leaves it open. */
function intact(state: SimState, device: string, load: string): boolean {
  const { burnt } = deviceState(state, device);
  return !burnt.includes(load) && !loadOpen(state.breakdowns ?? [], device, load);
}

/** The state after a reading: burnt loads, and each device's energized coils. A change of coils restarts the device's time count. */
export function applyLoads(assembly: Assembly, state: SimState, reading: LoadReading): SimState {
  let next = state;
  for (const burn of reading.burns) {
    const current = deviceState(next, burn.device);
    next = withDevice(next, burn.device, { ...current, burnt: [...current.burnt, burn.load] });
  }
  for (const device of assembly.devices) {
    const coils = reading.energized
      .filter((entry) => entry.device === device.id)
      .map((entry) => entry.load);
    const current = deviceState(next, device.id);
    if (!sameItems(current.energized, coils)) {
      next = withDevice(next, device.id, {
        ...current,
        energized: coils,
        sinceS: 0,
        previous: current.energized,
      });
    }
  }
  return next;
}

/** The devices whose energized coils differ between two states. */
export function coilChanges(assembly: Assembly, before: SimState, after: SimState): string[] {
  return assembly.devices
    .filter(
      (device) =>
        !sameItems(
          deviceState(before, device.id).energized,
          deviceState(after, device.id).energized,
        ),
    )
    .map((device) => device.id);
}

function sameItems(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item) => b.includes(item));
}
