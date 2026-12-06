import { deviceDef } from './catalog';
import type { ActuatorDef, ActuatorKind, Potential } from './electrical';
import { terminalKey } from './nets';
import { evaluate, voltageAcross, type Evaluation, type Fault } from './potentials';
import { deviceState, unplug, withDevice, type SimState } from './sim-state';
import type { Assembly, TerminalRef } from './types';

export {
  INITIAL_SIM,
  deviceState,
  plugIn,
  resetSimulation,
  unplug,
  type SimState,
} from './sim-state';

/** Above this share of its rated voltage a lamp burns out; below the lower one it stays dark. */
const BURN_RATIO = 1.1;
const LIGHT_RATIO = 0.85;

/** One load of one device, such as the X1-X2 light of H1. */
export interface LoadRef {
  readonly device: string;
  readonly load: string;
}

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
      readonly volts: number;
      readonly ratedV: number;
    };

/** The circuit solved: what is live, what lights up, and what happened on the way. */
export interface Simulation {
  /** The state after the faults: tripped breakers and burnt lamps. */
  readonly state: SimState;
  /** The net of each terminal, by `terminalKey`. */
  readonly netOf: ReadonlyMap<string, number>;
  /** The potentials of each net: none if it is dead. */
  readonly potentials: readonly (readonly Potential[])[];
  readonly lit: readonly LoadRef[];
  /** Power supplies giving 24 V. */
  readonly active: readonly string[];
  /** Power supplies that protected themselves because +V and −V are joined. */
  readonly protecting: readonly string[];
  /** A short before every breaker has cut the classroom supply. */
  readonly supplyCut: boolean;
  readonly events: readonly SimEvent[];
}

/** Pressing or letting go of an actuator of a device. */
export interface Actuation {
  readonly device: string;
  readonly actuator: string;
  readonly action: 'press' | 'release';
}

/**
 * Operates an actuator. Momentary ones act while held; latching ones and levers change on each
 * press. Switching a tripped breaker back on re-arms it. Unknown devices or actuators change nothing.
 */
export function actuate(assembly: Assembly, state: SimState, actuation: Actuation): SimState {
  const found = findActuator(assembly, actuation);
  if (found === null) {
    return state;
  }
  const { actuator, breakerLever } = found;
  const current = deviceState(state, actuation.device);
  const held = current.actuated.includes(actuator.id);
  const next = nextHeld({ kind: actuator.kind, action: actuation.action, held });
  if (next === held) {
    return state;
  }
  const actuated = next
    ? [...current.actuated, actuator.id]
    : current.actuated.filter((id) => id !== actuator.id);
  const rearmed = next && breakerLever === actuator.id;
  return withDevice(state, actuation.device, {
    ...current,
    actuated,
    tripped: current.tripped && !rearmed,
  });
}

function findActuator(
  assembly: Assembly,
  actuation: Actuation,
): { readonly actuator: ActuatorDef; readonly breakerLever: string | undefined } | null {
  const device = assembly.devices.find((candidate) => candidate.id === actuation.device);
  if (device === undefined) {
    return null;
  }
  const def = deviceDef(device.type);
  const actuator = def.actuators?.find((candidate) => candidate.id === actuation.actuator);
  return actuator === undefined ? null : { actuator, breakerLever: def.breaker?.lever };
}

/** Momentary actuators follow the finger; the others change on each press and ignore releases. */
function nextHeld(change: {
  readonly kind: ActuatorKind;
  readonly action: Actuation['action'];
  readonly held: boolean;
}): boolean {
  if (change.kind === 'momentary') {
    return change.action === 'press';
  }
  return change.action === 'press' ? !change.held : change.held;
}

/**
 * Solves the circuit: nets, potentials and faults. A fault trips the breaker whose opening clears
 * it; if no breaker can, the short is before them all and the supply is cut while it lasts. Then
 * each lamp lights at its voltage or burns out above it.
 */
export function simulate(assembly: Assembly, state: SimState): Simulation {
  let current = state;
  const events: SimEvent[] = [];
  const breakers = assembly.devices.filter(
    (device) => deviceDef(device.type).breaker !== undefined,
  );
  for (let round = 0; round <= breakers.length; round++) {
    const evaluation = evaluate(assembly, current);
    const [fault] = evaluation.faults;
    if (fault === undefined) {
      return withLoads(assembly, { state: current, evaluation, events });
    }
    const breaker = breakers.find((candidate) => clears(assembly, trip(current, candidate.id)));
    if (breaker === undefined) {
      break;
    }
    current = trip(current, breaker.id);
    events.push({
      kind: 'tripped',
      device: breaker.id,
      between: fault.potentials,
      terminals: beyondBreaker(assembly, current, fault.terminals),
    });
  }
  return cutSupply(assembly, current, events);
}

function clears(assembly: Assembly, state: SimState): boolean {
  return evaluate(assembly, state).faults.length === 0;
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

function cutSupply(assembly: Assembly, state: SimState, events: readonly SimEvent[]): Simulation {
  const [fault] = evaluate(assembly, state).faults;
  const dead = evaluate(assembly, unplug(state));
  const cut: SimEvent[] = fault === undefined ? [] : [{ kind: 'supply-cut', ...describe(fault) }];
  return {
    state,
    netOf: dead.graph.netOf,
    potentials: dead.potentials,
    lit: [],
    active: [],
    protecting: [],
    supplyCut: true,
    events: [...events, ...cut],
  };
}

function withLoads(
  assembly: Assembly,
  solved: { state: SimState; evaluation: Evaluation; events: SimEvent[] },
): Simulation {
  let { state } = solved;
  const { evaluation, events } = solved;
  const lit: LoadRef[] = [];
  for (const device of assembly.devices) {
    for (const load of deviceDef(device.type).loads ?? []) {
      if (deviceState(state, device.id).burnt.includes(load.id)) {
        continue;
      }
      const volts = voltageAcross(evaluation, device.id, load);
      if (volts > load.ratedV * BURN_RATIO) {
        state = burn(state, device.id, load.id);
        events.push({
          kind: 'burnt',
          device: device.id,
          load: load.id,
          volts,
          ratedV: load.ratedV,
        });
      } else if (volts >= load.ratedV * LIGHT_RATIO) {
        lit.push({ device: device.id, load: load.id });
      }
    }
  }
  return {
    state,
    netOf: evaluation.graph.netOf,
    potentials: evaluation.potentials,
    lit,
    active: evaluation.active,
    protecting: evaluation.protecting,
    supplyCut: false,
    events,
  };
}

function burn(state: SimState, device: string, load: string): SimState {
  const current = deviceState(state, device);
  return withDevice(state, device, { ...current, burnt: [...current.burnt, load] });
}
