import { deviceDef } from './catalog';
import type { LoadKind, Potential } from './electrical';
import { applyLoads, coilChanges, readLoads, type LoadReading, type LoadRef } from './loads';
import { terminalKey } from './nets';
import { evaluate, type Evaluation, type Fault } from './potentials';
import { deviceState, unplug, withDevice, type SimState } from './sim-state';
import { outputChanges, stepDevices } from './stepping';
import type { Assembly, TerminalRef } from './types';

export { actuate, type Actuation } from './actuation';
export type { LoadRef } from './loads';
export {
  INITIAL_SIM,
  deviceState,
  plugIn,
  pruneState,
  resetSimulation,
  unplug,
  type SimState,
} from './sim-state';

/** Rounds of coils pulling in and contacts switching before a circuit is said not to settle. */
const SETTLE_ROUNDS = 20;

/** Something that happened while solving the circuit, to tell the user about. */
export type SimEvent =
  | {
      readonly kind: 'tripped';
      readonly device: string;
      readonly between: readonly Potential[];
      readonly terminals: readonly TerminalRef[];
    }
  | {
      readonly kind: 'supply-cut';
      readonly between: readonly Potential[];
      readonly terminals: readonly TerminalRef[];
    }
  | {
      readonly kind: 'burnt';
      readonly device: string;
      readonly load: string;
      readonly loadKind: LoadKind;
      readonly volts: number;
      readonly ratedV: number;
    }
  | { readonly kind: 'chatter'; readonly devices: readonly string[] };

/** The circuit solved: what is live, what lights up or pulls in, and what happened on the way. */
export interface Simulation {
  /** The state after solving: tripped breakers, burnt loads, energized coils. */
  readonly state: SimState;
  /** The net of each terminal, by `terminalKey`. */
  readonly netOf: ReadonlyMap<string, number>;
  /** The potentials of each net: none if it is dead. */
  readonly potentials: readonly (readonly Potential[])[];
  readonly lit: readonly LoadRef[];
  readonly energized: readonly LoadRef[];
  /** Power supplies giving 24 V. */
  readonly active: readonly string[];
  /** Power supplies that protected themselves because +V and −V are joined. */
  readonly protecting: readonly string[];
  /** A short before every breaker has cut the classroom supply. */
  readonly supplyCut: boolean;
  readonly events: readonly SimEvent[];
}

/**
 * Solves the circuit. Each round builds the nets and their potentials. A fault trips the breaker
 * whose opening clears it, or each breaker with a short of its own; if opening them all does not
 * clear it, the short is before them all and the supply is cut while it lasts. Otherwise lamps light, coils pull in and loads above their voltage burn out; if
 * any coil changed, its contacts changed too, so the circuit is solved again until nothing changes.
 * A circuit that does not settle has a relay that chatters.
 */
export function simulate(assembly: Assembly, state: SimState): Simulation {
  const breakers = assembly.devices
    .filter((device) => deviceDef(device.type).breaker !== undefined)
    .map((device) => device.id);
  let current = state;
  let changed: string[] = [];
  const events: SimEvent[] = [];
  for (let round = 0; round < SETTLE_ROUNDS + breakers.length; round++) {
    const evaluation = evaluate(assembly, current);
    const [fault] = evaluation.faults;
    if (fault !== undefined) {
      const tripping = trippingBreakers(assembly, current, breakers);
      if (tripping.length === 0) {
        return cutSupply(assembly, current, events);
      }
      const opened = openBreakers(assembly, current, tripping, fault);
      current = opened.state;
      events.push(...opened.events);
      continue;
    }
    const reading = readLoads(assembly, current, evaluation);
    const next = stepDevices(assembly, applyLoads(assembly, current, reading), 0);
    events.push(...reading.burns.map((burn): SimEvent => ({ kind: 'burnt', ...burn })));
    changed = [...coilChanges(assembly, current, next), ...outputChanges(assembly, current, next)];
    if (changed.length === 0) {
      return solved({ state: next, evaluation, reading, events });
    }
    current = next;
  }
  const evaluation = evaluate(assembly, current);
  const reading = readLoads(assembly, current, evaluation);
  events.push({ kind: 'chatter', devices: changed });
  return solved({ state: current, evaluation, reading, events });
}

/** Lets `dtS` seconds go by, which is what timer relays and programs count, and solves the circuit again. */
export function advance(assembly: Assembly, state: SimState, dtS: number): Simulation {
  const devices = Object.fromEntries(
    Object.entries(state.devices).map(([id, device]) => [
      id,
      { ...device, sinceS: device.sinceS + dtS },
    ]),
  );
  return simulate(assembly, stepDevices(assembly, { ...state, devices }, dtS));
}

function clears(assembly: Assembly, state: SimState): boolean {
  return evaluate(assembly, state).faults.length === 0;
}

/**
 * The breakers a fault trips: the first one whose opening clears everything or, with a short under
 * several of them, each one that has a short of its own. None if the short is before them all.
 */
function trippingBreakers(
  assembly: Assembly,
  state: SimState,
  breakers: readonly string[],
): readonly string[] {
  const one = breakers.find((id) => clears(assembly, trip(state, id)));
  if (one !== undefined) {
    return [one];
  }
  if (!clears(assembly, breakers.reduce(trip, state))) {
    return [];
  }
  return breakers.filter((id) => {
    const others = breakers.filter((other) => other !== id);
    return !clears(assembly, others.reduce(trip, state));
  });
}

/** Opens the breakers a fault trips, and tells of each one with where the short is. */
function openBreakers(
  assembly: Assembly,
  state: SimState,
  tripping: readonly string[],
  fault: Fault,
): { readonly state: SimState; readonly events: readonly SimEvent[] } {
  const opened = tripping.reduce(trip, state);
  const terminals = beyondBreaker(assembly, opened, fault.terminals);
  const between = fault.potentials;
  const events = tripping.map((device): SimEvent => ({
    kind: 'tripped',
    device,
    between,
    terminals,
  }));
  return { state: opened, events };
}

/** The fault's terminals that the open breaker leaves dead: the part of the circuit with the short. */
function beyondBreaker(
  assembly: Assembly,
  opened: SimState,
  terminals: readonly TerminalRef[],
): readonly TerminalRef[] {
  const { graph, potentials } = evaluate(assembly, opened);
  const dead = terminals.filter((ref) => {
    const net = graph.netOf.get(terminalKey(ref));
    return net === undefined || (potentials[net] ?? []).length === 0;
  });
  return dead.length > 0 ? dead : terminals;
}

function trip(state: SimState, id: string): SimState {
  const current = deviceState(state, id);
  return withDevice(state, id, { ...current, actuated: [], tripped: true });
}

function describe(fault: Fault): {
  between: readonly Potential[];
  terminals: readonly TerminalRef[];
} {
  return { between: fault.potentials, terminals: fault.terminals };
}

const NOTHING: LoadReading = { lit: [], energized: [], burns: [] };

/** A short before every breaker: nothing gets voltage, and every coil drops out. */
function cutSupply(assembly: Assembly, state: SimState, events: readonly SimEvent[]): Simulation {
  const [fault] = evaluate(assembly, state).faults;
  const dead = evaluate(assembly, unplug(state));
  const dropped = applyLoads(assembly, state, readLoads(assembly, state, dead));
  const cut: SimEvent[] = fault === undefined ? [] : [{ kind: 'supply-cut', ...describe(fault) }];
  return {
    ...solved({ state: dropped, evaluation: dead, reading: NOTHING, events: [...events, ...cut] }),
    supplyCut: true,
  };
}

function solved(result: {
  readonly state: SimState;
  readonly evaluation: Evaluation;
  readonly reading: LoadReading;
  readonly events: readonly SimEvent[];
}): Simulation {
  const { evaluation, reading } = result;
  return {
    state: result.state,
    netOf: evaluation.graph.netOf,
    potentials: evaluation.potentials,
    lit: reading.lit,
    energized: reading.energized,
    active: evaluation.active,
    protecting: evaluation.protecting,
    supplyCut: false,
    events: result.events,
  };
}
