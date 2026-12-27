import { Injectable, computed, inject, signal } from '@angular/core';
import {
  INITIAL_SIM,
  actuate,
  advance,
  deviceDef,
  deviceState,
  modeOf,
  plugIn,
  pruneState,
  simulate,
  terminalKey,
  timerSwitched,
  unplug,
  type Breakdown,
  type DeviceState,
  type LogoProgram,
  type Potential,
  type SimState,
  type Simulation,
  type TimerMode,
  type TerminalRef,
} from '../../core';
import { AssemblyStore } from './assembly-store';
import { FRAME_SCHEDULER } from './frame-scheduler';
import { NoticeBoard } from './notice-board';
import { eventText } from './texts';

const LOCKED_WHILE_POWERED = 'Quita la tensión antes de tocar el montaje.';

/** A frame longer than this (a hidden tab, a pause) counts as this long, so timers do not jump. */
const MAX_FRAME_S = 0.25;
/** The longest step of simulated time: a LOGO pulse shorter than this would be missed. */
const MAX_STEP_S = 0.05;

/** The classroom supply: unplugged, on, or cut by its protection because of a short before every breaker. */
export type SupplyState = 'off' | 'on' | 'cut';

/** How fast simulated time runs: real time, or ten times faster to wait less for long timers. */
export type Speed = 1 | 10;

/**
 * The panel with power: plugging it in, operating its buttons and levers, letting time run for the
 * timers, and what the circuit does in response. The assembly is locked while the panel is plugged in.
 * The full state changes every frame while time runs; the UI only sees it when something visible changes.
 */
@Injectable({ providedIn: 'root' })
export class SimulationStore {
  private readonly assemblyStore = inject(AssemblyStore);
  private readonly board = inject(NoticeBoard);
  private readonly scheduler = inject(FRAME_SCHEDULER);
  private current: SimState = INITIAL_SIM;
  private readonly published = signal<SimState>(INITIAL_SIM);
  private readonly result = signal(simulate(this.assemblyStore.assembly(), INITIAL_SIM));
  private publishedKey = '';
  private frame: number | null = null;
  private lastFrameMs: number | null = null;

  readonly simulation = this.result.asReadonly();
  readonly powered = computed(() => this.published().supply);
  readonly supply = computed<SupplyState>(() => {
    if (!this.published().supply) {
      return 'off';
    }
    return this.result().supplyCut ? 'cut' : 'on';
  });
  /** Colour the wires by what reaches them. */
  readonly showVoltage = signal(false);
  readonly speed = signal<Speed>(1);
  readonly anyBurnt = computed(() =>
    Object.values(this.published().devices).some((device) => device.burnt.length > 0),
  );

  constructor() {
    this.assemblyStore.onChange((next, how) => {
      this.current = how === 'replaced' ? INITIAL_SIM : pruneState(this.current, next);
      this.refresh();
    });
  }

  /** Plugs the panel in, or pulls the plug out. */
  togglePower(): void {
    if (this.powered()) {
      this.current = unplug(this.current);
      this.stopClock();
      this.assemblyStore.unlock();
      this.board.clear();
    } else {
      this.assemblyStore.lock(LOCKED_WHILE_POWERED);
      this.current = plugIn(this.current);
      this.board.info('Hay tensión. Sube el magnetotérmico y prueba el circuito.');
      this.startClock();
    }
    this.publish(simulate(this.assemblyStore.assembly(), this.current));
  }

  /** Presses or lets go of a button, lever, emergency stop or sensor. */
  operate(device: string, actuator: string, action: 'press' | 'release'): void {
    const after = actuate(this.assemblyStore.assembly(), this.current, {
      device,
      actuator,
      action,
    });
    if (after !== this.current) {
      this.current = after;
      this.publish(simulate(this.assemblyStore.assembly(), this.current));
    }
  }

  /** Turns the delay dial of a timer relay; it can be done with the power on. */
  adjustDelay(device: string, delayS: number): void {
    this.assemblyStore.setTimerDelay(device, delayS);
  }

  /** Turns the function dial of a timer relay; it can be done with the power on. */
  adjustMode(device: string, mode: TimerMode): void {
    this.assemblyStore.setTimerMode(device, mode);
  }

  /** Loads a program into a LOGO; it can be done with the power on. Returns whether it was loaded. */
  loadProgram(device: string, program: LogoProgram): boolean {
    return this.assemblyStore.loadProgram(device, program);
  }

  /** Turns a timer's function dial to the other function. */
  toggleMode(device: string): void {
    const placed = this.assemblyStore.assembly().devices.find((other) => other.id === device);
    const timer = placed === undefined ? undefined : deviceDef(placed.type).timer;
    if (placed !== undefined && timer !== undefined) {
      const current = modeOf(timer, placed.settings);
      this.adjustMode(device, current === 'on-delay' ? 'off-delay' : 'on-delay');
    }
  }

  /** Lets simulated time go by; the clock calls it every frame while the panel has power. */
  advanceBy(seconds: number): void {
    const steps = Math.max(1, Math.ceil(seconds / MAX_STEP_S));
    for (let step = 0; step < steps; step++) {
      this.publish(advance(this.assemblyStore.assembly(), this.current, seconds / steps));
    }
  }

  /** Hides faults in the panel, or takes them out; they show at once, powered or not. */
  setBreakdowns(breakdowns: readonly Breakdown[]): void {
    this.current = { ...this.current, breakdowns };
    this.publish(simulate(this.assemblyStore.assembly(), this.current));
  }

  /** Puts new coils and electronics in place of the burnt ones. */
  replaceBurnt(): void {
    this.current = {
      ...this.current,
      devices: Object.fromEntries(
        Object.entries(this.current.devices).map(([id, device]) => [id, { ...device, burnt: [] }]),
      ),
    };
    this.publish(simulate(this.assemblyStore.assembly(), this.current));
    this.board.info('Piezas fundidas repuestas.');
  }

  stateOf(device: string): DeviceState {
    return deviceState(this.published(), device);
  }

  /** What reaches a terminal: one potential, or `null` if nothing (or a fault) does. */
  potentialAt(ref: TerminalRef): Potential | null {
    const { netOf, potentials } = this.result();
    const net = netOf.get(terminalKey(ref));
    const found = net === undefined ? [] : (potentials[net] ?? []);
    return found.length === 1 ? (found[0] ?? null) : null;
  }

  /** Solves the circuit again and shows it whatever changed: the nets are not in `visibleKey`. */
  private refresh(): void {
    this.publishedKey = '';
    this.publish(simulate(this.assemblyStore.assembly(), this.current));
  }

  private publish(simulation: Simulation): void {
    this.current = simulation.state;
    const key = visibleKey(simulation, this.switchedTimers(simulation.state));
    if (key !== this.publishedKey) {
      this.publishedKey = key;
      this.published.set(simulation.state);
      this.result.set(simulation);
    }
    const [first] = simulation.events.map((event) =>
      eventText(
        event,
        (id) => this.assemblyStore.labelOf(id),
        (ref) => this.assemblyStore.describe(ref),
      ),
    );
    if (first !== undefined && first !== this.board.notice()?.text) {
      this.board.error(first);
    }
  }

  /** The timer relays whose contacts are switched in this state. */
  private switchedTimers(state: SimState): string[] {
    return this.assemblyStore.assembly().devices.flatMap((device) => {
      const timer = deviceDef(device.type).timer;
      const switched =
        timer !== undefined && timerSwitched(timer, deviceState(state, device.id), device.settings);
      return switched ? [device.id] : [];
    });
  }

  /** Time only needs to run for timer relays and for devices with a program, like the LOGO. */
  private startClock(): void {
    const timed = this.assemblyStore.assembly().devices.some((device) => {
      const { timer, step } = deviceDef(device.type);
      return timer !== undefined || step !== undefined;
    });
    const scheduler = this.scheduler;
    if (!timed || scheduler === null || this.frame !== null) {
      return;
    }
    const tick = (timeMs: number): void => {
      const elapsedS = this.lastFrameMs === null ? 0 : (timeMs - this.lastFrameMs) / 1000;
      this.lastFrameMs = timeMs;
      this.advanceBy(Math.min(elapsedS, MAX_FRAME_S) * this.speed());
      this.frame = scheduler.request(tick);
    };
    this.frame = scheduler.request(tick);
  }

  private stopClock(): void {
    if (this.frame !== null) {
      this.scheduler?.cancel(this.frame);
    }
    this.frame = null;
    this.lastFrameMs = null;
  }
}

/** Everything the UI shows of a simulation, as text, so two simulations can be compared cheaply. */
function visibleKey(simulation: Simulation, switchedTimers: readonly string[]): string {
  const devices = Object.entries(simulation.state.devices).map(([id, device]) => [
    id,
    device.actuated,
    device.tripped,
    device.burnt,
    device.energized,
    device.logo?.inputs,
    device.logo?.outputs,
    device.logo?.messages,
  ]);
  const { lit, energized, active, protecting, supplyCut, potentials } = simulation;
  const { supply, breakdowns } = simulation.state;
  return JSON.stringify({
    supply,
    breakdowns,
    lit,
    energized,
    active,
    protecting,
    supplyCut,
    potentials,
    devices,
    switchedTimers,
  });
}
