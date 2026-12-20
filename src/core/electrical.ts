import type { LogoMemory } from './logo/scan';

/**
 * What a net can be connected to: the 230 V supply (phase L, neutral N, protective earth PE) and the
 * 24 V DC supply (+24 and 0V). A net that ends up with two of them is a short circuit.
 */
export type Potential = 'L' | 'N' | 'PE' | '+24' | '0V';

/** How a device can be operated by hand. */
export type ActuatorKind =
  /** Acts only while held down, like a push button. */
  | 'momentary'
  /** Stays down when pressed and comes back when pressed again (turned), like an emergency stop. */
  | 'latching'
  /** Goes up or down with each press, like a breaker lever. */
  | 'toggle';

/** Something on a device that the user operates by hand. */
export interface ActuatorDef {
  readonly id: string;
  readonly kind: ActuatorKind;
  /** Name shown in the UI, in Spanish. */
  readonly name: string;
  /**
   * Actuators of one group are positions of one knob: switching one on lets go of the others, like
   * the two sides of a three-position selector.
   */
  readonly group?: string;
}

/** A lamp lights up; a coil pulls in its contacts; a sensor's electronics wake up and can switch its output. */
export type LoadKind = 'lamp' | 'coil' | 'electronics';

/** A lamp, a coil or a sensor's electronics between two terminals: it works at its rated voltage and burns out above it. */
export interface LoadDef {
  readonly id: string;
  readonly kind: LoadKind;
  readonly a: string;
  readonly b: string;
  readonly ratedV: number;
  /** The lowest voltage it works at, for wide-range supplies; otherwise a little under its rated voltage. */
  readonly minV?: number;
}

/**
 * On-delay: the contacts switch T s after the timer is powered. Off-delay: with the timer powered,
 * they switch at once when its control input gets a signal and come back T s after it goes.
 */
export type TimerMode = 'on-delay' | 'off-delay';

/** The timing of a multifunction timer relay: its supply, its control input and its defaults. */
export interface TimerDef {
  /** The load that powers it, between A1 and A2. */
  readonly supply: string;
  /** The load of its control input, between S and A2, which starts the off-delay. */
  readonly trigger: string;
  readonly defaultMode: TimerMode;
  readonly defaultDelayS: number;
}

/** A terminal that a source holds at a potential. */
export interface SourceOutput {
  readonly terminal: string;
  readonly potential: Potential;
}

/**
 * Where a device's voltage comes from: always there, like the mains feed, or converted from what
 * reaches its inputs, like a power supply, which also protects itself when its outputs are joined.
 */
export type SourceDef =
  | { readonly kind: 'fixed'; readonly outputs: readonly SourceOutput[] }
  | {
      readonly kind: 'converter';
      /** The two input terminals, which must get these two potentials, in either order. */
      readonly inputs: readonly [string, string];
      readonly needs: readonly [Potential, Potential];
      readonly outputs: readonly SourceOutput[];
    };

/** The state of one placed device during the simulation. */
export interface DeviceState {
  /** Actuators that are pressed, latched or switched on. */
  readonly actuated: readonly string[];
  /** The breaker opened by itself because of a fault. */
  readonly tripped: boolean;
  /** Loads that burnt out. */
  readonly burnt: readonly string[];
  /** Coils that are energized. */
  readonly energized: readonly string[];
  /** Seconds since the coils last changed, which is what a timer counts. */
  readonly sinceS: number;
  /** The coils that were energized before they last changed. */
  readonly previous: readonly string[];
  /** A LOGO running its program: what it remembers, its inputs and its outputs; none while unpowered. */
  readonly logo?: LogoRun;
}

/** A LOGO's last cycle. */
export interface LogoRun {
  readonly memory: LogoMemory;
  readonly inputs: readonly boolean[];
  readonly outputs: readonly boolean[];
  /** What its screen says, the most important first. */
  readonly messages: readonly string[];
}

/** A device nobody has touched yet, whose coils have been off for ever. */
export const DEFAULT_DEVICE_STATE: DeviceState = {
  actuated: [],
  tripped: false,
  burnt: [],
  energized: [],
  sinceS: Number.POSITIVE_INFINITY,
  previous: [],
};

/** A pair of terminals joined inside a device right now. */
export type Link = readonly [string, string];
