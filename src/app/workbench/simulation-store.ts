import { Injectable, computed, inject, signal } from '@angular/core';
import {
  INITIAL_SIM,
  actuate,
  deviceState,
  plugIn,
  simulate,
  terminalKey,
  unplug,
  type DeviceState,
  type Potential,
  type SimState,
  type TerminalRef,
} from '../../core';
import { AssemblyStore } from './assembly-store';
import { NoticeBoard } from './notice-board';
import { eventText } from './texts';

const LOCKED_WHILE_POWERED = 'Quita la tensión antes de tocar el montaje.';

/** The classroom supply: unplugged, on, or cut by its protection because of a short before every breaker. */
export type SupplyState = 'off' | 'on' | 'cut';

/**
 * The panel with power: plugging it in, operating its buttons and levers, and what the circuit
 * does in response. The assembly is locked while the panel is plugged in.
 */
@Injectable({ providedIn: 'root' })
export class SimulationStore {
  private readonly assemblyStore = inject(AssemblyStore);
  private readonly board = inject(NoticeBoard);
  private readonly simState = signal<SimState>(INITIAL_SIM);
  private readonly result = signal(simulate(this.assemblyStore.assembly(), INITIAL_SIM));

  readonly simulation = this.result.asReadonly();
  readonly powered = computed(() => this.simState().supply);
  readonly supply = computed<SupplyState>(() => {
    if (!this.simState().supply) {
      return 'off';
    }
    return this.result().supplyCut ? 'cut' : 'on';
  });
  /** Colour the wires by what reaches them. */
  readonly showVoltage = signal(false);
  readonly anyBurnt = computed(() =>
    Object.values(this.simState().devices).some((device) => device.burnt.length > 0),
  );

  /** Plugs the panel in, or pulls the plug out. */
  togglePower(): void {
    if (this.powered()) {
      this.simState.update(unplug);
      this.assemblyStore.unlock();
      this.board.clear();
    } else {
      this.assemblyStore.lock(LOCKED_WHILE_POWERED);
      this.simState.update(plugIn);
      this.board.info('Hay tensión. Sube el magnetotérmico y prueba el circuito.');
    }
    this.run();
  }

  /** Presses or lets go of a button, lever or emergency stop. */
  operate(device: string, actuator: string, action: 'press' | 'release'): void {
    const before = this.simState();
    const after = actuate(this.assemblyStore.assembly(), before, { device, actuator, action });
    if (after !== before) {
      this.simState.set(after);
      this.run();
    }
  }

  /** Puts new lamps in place of the burnt ones. */
  replaceBurnt(): void {
    this.simState.update((state) => ({
      ...state,
      devices: Object.fromEntries(
        Object.entries(state.devices).map(([id, device]) => [id, { ...device, burnt: [] }]),
      ),
    }));
    this.run();
    this.board.info('Pilotos fundidos repuestos.');
  }

  stateOf(device: string): DeviceState {
    return deviceState(this.simState(), device);
  }

  /** What reaches a terminal: one potential, or `null` if nothing (or a fault) does. */
  potentialAt(ref: TerminalRef): Potential | null {
    const { netOf, potentials } = this.result();
    const net = netOf.get(terminalKey(ref));
    const found = net === undefined ? [] : (potentials[net] ?? []);
    return found.length === 1 ? (found[0] ?? null) : null;
  }

  private run(): void {
    const simulation = simulate(this.assemblyStore.assembly(), this.simState());
    this.simState.set(simulation.state);
    this.result.set(simulation);
    const [first] = simulation.events.map((event) =>
      eventText(
        event,
        (id) => this.assemblyStore.labelOf(id),
        (ref) => this.assemblyStore.describe(ref),
      ),
    );
    if (first !== undefined) {
      this.board.error(first);
    }
  }
}
