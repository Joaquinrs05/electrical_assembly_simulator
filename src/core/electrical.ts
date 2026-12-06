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

/** On-delay: the contacts switch T s after the coil is energized. Off-delay: they switch at once and come back T s after it is released. */
export type TimerMode = 'on-delay' | 'off-delay';

/** The timing of a timer relay: which coil starts it and its default delay. */
export interface TimerDef {
  readonly mode: TimerMode;
  readonly coil: string;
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
}

/** A device nobody has touched yet, whose coils have been off for ever. */
export const DEFAULT_DEVICE_STATE: DeviceState = {
  actuated: [],
  tripped: false,
  burnt: [],
  energized: [],
  sinceS: Number.POSITIVE_INFINITY,
};

/** A pair of terminals joined inside a device right now. */
export type Link = readonly [string, string];
