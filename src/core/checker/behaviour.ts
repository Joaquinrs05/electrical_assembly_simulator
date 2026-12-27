import type { Circuit } from '../cade-simu/circuit';
import { deviceDef } from '../catalog';
import { INITIAL_SIM, actuate, advance, plugIn, simulate, type Simulation } from '../simulator';
import type { Assembly, DeviceSettings, DeviceType, Wire } from '../types';
import { programDelays } from '../logo/program';
import { modeWanted } from './modes';
import { terminalsByNet } from './connections';
import type { Placement } from './placements';
import { slotsOf } from './slots';
import { testSteps, type TestInput, type TestStep } from './steps';

export type { TestStep } from './steps';

/** A lamp or coil that is on in one panel and off in the other. */
export interface Difference {
  readonly element: number;
  readonly expected: boolean;
  readonly actual: boolean;
}

/** The first moment the panel behaves unlike the schematic. */
export interface BehaviourFailure {
  /** The steps taken, the last one included. */
  readonly steps: readonly TestStep[];
  /** Seconds into the last step's wait; 0 right after pressing or letting go. */
  readonly afterS: number;
  readonly differences: readonly Difference[];
  /** Whether a breaker tripped or the supply was cut, expected and on the panel, when they differ. */
  readonly tripped: { readonly expected: boolean; readonly actual: boolean } | null;
}

interface Output {
  readonly element: number;
  readonly device: string;
  readonly load: string;
  readonly lamp: boolean;
}

/** Waits are simulated in steps this long, so timers are watched as they run. */
const TICK_S = 0.25;
/** The most steps in one wait: a longer wait takes longer steps, so checking stays quick. */
const MAX_TICKS = 60;

/** How long each step of a wait is. */
export function tickFor(seconds: number): number {
  return Math.max(TICK_S, seconds / MAX_TICKS);
}

/**
 * Operates the panel and the schematic's ideal wiring of the same devices side by side: the
 * breakers on, then each button and sensor, pairs of them and a fixed pseudo-random sequence,
 * waiting for the timers. Returns the first moment a lamp, a coil or a trip differs, or `null`.
 */
export function testBehaviour(
  circuit: Circuit,
  placements: readonly (Placement | null)[],
  assembly: Assembly,
): BehaviourFailure | null {
  const typeOf = new Map(assembly.devices.map((device) => [device.id, device.type]));
  const { inputs, outputs } = connectionsOf(placements, typeOf);
  const levers = breakerLevers(circuit, placements, typeOf);
  const expected = new Runner(ideal(circuit, placements, assembly), levers);
  const actual = new Runner(assembly, levers);
  return run([expected, actual], testSteps(inputs, delaysOf(circuit, assembly)), outputs);
}

/** The buttons and sensors the test operates, and the lamps and coils it watches. */
function connectionsOf(
  placements: readonly (Placement | null)[],
  typeOf: ReadonlyMap<string, DeviceType>,
): { readonly inputs: TestInput[]; readonly outputs: Output[] } {
  const inputs: TestInput[] = [];
  const outputs: Output[] = [];
  placements.forEach((placement, element) => {
    if (placement === null) {
      return;
    }
    const type = typeOf.get(placement.device) ?? 'terminal-block';
    const slot = slotsOf(type)[placement.slot];
    const input = slot?.actuator === undefined ? null : inputOf(type, slot.actuator);
    if (input !== null) {
      inputs.push({ element, device: placement.device, ...input });
    }
    if (slot?.load !== undefined) {
      outputs.push({
        element,
        device: placement.device,
        load: slot.load,
        lamp: slot.kind === 'lamp',
      });
    }
  });
  return { inputs, outputs };
}

function inputOf(type: DeviceType, actuator: string): Pick<TestInput, 'actuator' | 'momentary'> {
  const def = deviceDef(type).actuators?.find((found) => found.id === actuator);
  return { actuator, momentary: def?.kind === 'momentary' };
}

function run(
  [expected, actual]: readonly [Runner, Runner],
  steps: readonly TestStep[],
  outputs: readonly Output[],
): BehaviourFailure | null {
  const done: TestStep[] = [];
  const compare = (afterS: number): BehaviourFailure | null => {
    const found = differences(expected.now, actual.now, outputs);
    return found === null ? null : { steps: [...done], afterS, ...found };
  };
  let failure = compare(0);
  for (const step of steps) {
    if (failure !== null) {
      return failure;
    }
    done.push(step);
    if (step.kind === 'wait') {
      const tickS = tickFor(step.seconds);
      for (let tick = 1; tick * tickS <= step.seconds + 1e-9 && failure === null; tick++) {
        expected.wait(tickS);
        actual.wait(tickS);
        failure = compare(tick * tickS);
      }
    } else {
      expected.operate(step);
      actual.operate(step);
      failure = compare(0);
    }
  }
  return failure;
}

function differences(
  expected: Simulation,
  actual: Simulation,
  outputs: readonly Output[],
): Pick<BehaviourFailure, 'differences' | 'tripped'> | null {
  const isOn = (simulation: Simulation, output: Output): boolean =>
    (output.lamp ? simulation.lit : simulation.energized).some(
      (ref) => ref.device === output.device && ref.load === output.load,
    );
  const found = outputs.flatMap((output) => {
    const [want, got] = [isOn(expected, output), isOn(actual, output)];
    return want === got ? [] : [{ element: output.element, expected: want, actual: got }];
  });
  const [tripExpected, tripActual] = [tripped(expected), tripped(actual)];
  const trip = tripExpected === tripActual ? null : { expected: tripExpected, actual: tripActual };
  return found.length === 0 && trip === null ? null : { differences: found, tripped: trip };
}

function tripped(simulation: Simulation): boolean {
  return (
    simulation.supplyCut || Object.values(simulation.state.devices).some((device) => device.tripped)
  );
}

/** The levers of the breakers the schematic uses, to switch them on at the start. */
function breakerLevers(
  circuit: Circuit,
  placements: readonly (Placement | null)[],
  typeOf: ReadonlyMap<string, DeviceType>,
): { readonly device: string; readonly lever: string }[] {
  const devices = new Set(
    placements.flatMap((placement, element) =>
      placement !== null && circuit.elements[element]?.kind === 'breaker-pole'
        ? [placement.device]
        : [],
    ),
  );
  return [...devices].flatMap((device) => {
    const lever = deviceDef(typeOf.get(device) ?? 'terminal-block').breaker?.lever;
    return lever === undefined ? [] : [{ device, lever }];
  });
}

/** The same devices wired as the schematic says, with the schematic's timer functions and delays. */
function ideal(
  circuit: Circuit,
  placements: readonly (Placement | null)[],
  assembly: Assembly,
): Assembly {
  const settings = new Map<string, DeviceSettings>();
  placements.forEach((placement, element) => {
    const part = circuit.elements[element];
    const wanted = circuit.devices[part?.device ?? -1];
    const mode = wanted === undefined ? null : modeWanted(wanted);
    if (placement !== null && wanted !== undefined && mode !== null) {
      settings.set(placement.device, {
        mode,
        ...(wanted.delayS === null ? {} : { delayS: wanted.delayS }),
      });
    }
  });
  const devices = assembly.devices.map((device) => {
    const set = settings.get(device.id);
    return set === undefined ? device : { ...device, settings: { ...device.settings, ...set } };
  });
  const wires: Wire[] = [...terminalsByNet(circuit, placements).values()].flatMap((refs) =>
    refs.slice(1).map((to, index) => ({
      id: `ideal-${String(index)}-${to.device}:${to.terminal}`,
      from: refs[index] ?? to,
      to,
      color: 'black',
    })),
  );
  return { devices, wires, jumpers: [] };
}

/** The timer delays that matter: the schematic's and the ones set on the panel. */
function delaysOf(circuit: Circuit, assembly: Assembly): number[] {
  const drawn = circuit.devices.flatMap((device) =>
    device.delayS === null ? [] : [device.delayS],
  );
  const set = assembly.devices.flatMap((device) => {
    const timer = deviceDef(device.type).timer;
    return timer === undefined ? [] : [device.settings?.delayS ?? timer.defaultDelayS];
  });
  const programmed = assembly.devices.flatMap((device) =>
    device.settings?.program === undefined ? [] : programDelays(device.settings.program),
  );
  return [...drawn, ...set, ...programmed];
}

/** A panel being operated: plugged in with its breakers on, then pressed and left to run. */
class Runner {
  now: Simulation;

  constructor(
    private readonly assembly: Assembly,
    levers: readonly { readonly device: string; readonly lever: string }[],
  ) {
    const state = levers.reduce(
      (current, { device, lever }) =>
        actuate(assembly, current, { device, actuator: lever, action: 'press' }),
      plugIn(INITIAL_SIM),
    );
    this.now = simulate(assembly, state);
  }

  operate(step: Extract<TestStep, { kind: 'press' | 'release' }>): void {
    const state = actuate(this.assembly, this.now.state, {
      device: step.device,
      actuator: step.actuator,
      action: step.kind,
    });
    this.now = simulate(this.assembly, state);
  }

  wait(seconds: number): void {
    this.now = advance(this.assembly, this.now.state, seconds);
  }
}
