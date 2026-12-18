import type { LogoProgram } from './logo/program';
import type { TimerMode } from './electrical';

/** A point on the panel in millimetres. The origin is the plate's top-left corner and y grows downwards, as in SVG. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** An axis-aligned rectangle on the panel, in millimetres. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Catalog key of a kind of device. */
export type DeviceType =
  | 'mcb-2p'
  | 'psu-24v'
  | 'terminal-block'
  | 'terminal-block-pe'
  | 'np9-green'
  | 'np9-red'
  | 'selector-2p'
  | 'selector-3p'
  | 'selector-key'
  | 'limit-switch'
  | 'nd9-24v'
  | 'nd9-230v'
  | 'jd9-230v'
  | 'push-button-station'
  | 'mains-feed'
  | 'relay-2co'
  | 'relay-3co'
  | 'contactor'
  | 'timer'
  | 'sensor-2w'
  | 'sensor-3w'
  | 'logo-230rce'
  | 'logo-12-24rce';

/** A device clipped onto a DIN rail: `x` is its left edge, measured from the start of the rail. */
export interface RailMount {
  readonly kind: 'rail';
  readonly rail: number;
  readonly x: number;
}

/** A device screwed onto the plate: (`x`, `y`) is its top-left corner. */
export interface PlateMount {
  readonly kind: 'plate';
  readonly x: number;
  readonly y: number;
}

export type Mount = RailMount | PlateMount;

/** What the user has set on a device: a timer relay's delay and function. */
export interface DeviceSettings {
  readonly delayS?: number;
  readonly mode?: TimerMode;
  /** The program of a LOGO. */
  readonly program?: LogoProgram;
}

/** A device placed on the panel. The `id` is internal and stable; the `label` is what the user sees (Q1, X3, S1…). */
export interface Device {
  readonly id: string;
  readonly type: DeviceType;
  readonly label: string;
  readonly mount: Mount;
  readonly settings?: DeviceSettings;
}

/** One terminal of one placed device. */
export interface TerminalRef {
  readonly device: string;
  readonly terminal: string;
}

/** Wire insulation colours available in the parts bin. */
export const WIRE_COLORS = [
  'black',
  'brown',
  'grey',
  'blue',
  'dark-blue',
  'red',
  'white',
  'green-yellow',
] as const;

export type WireColor = (typeof WIRE_COLORS)[number];

/** A wire run between two terminals. */
export interface Wire {
  readonly id: string;
  readonly from: TerminalRef;
  readonly to: TerminalRef;
  readonly color: WireColor;
  /** The bends the user placed it through, in millimetres; without them it runs through the ducts. */
  readonly route?: readonly Point[];
}

/** A plug-in jumper joining two neighbouring terminal blocks (device ids). */
export interface Jumper {
  readonly id: string;
  readonly from: string;
  readonly to: string;
}

/** A DIN rail that starts at `x` and whose centre line runs at height `y`. */
export interface Rail {
  readonly x: number;
  readonly y: number;
  readonly length: number;
}

/** A mounting plate as the user lays it out: its size, its rails and its level cable ducts. */
export interface PlateLayout {
  readonly width: number;
  readonly height: number;
  readonly rails: readonly Rail[];
  readonly ducts: readonly Box[];
}

/** Everything the user has built on the panel. */
export interface Assembly {
  readonly devices: readonly Device[];
  readonly wires: readonly Wire[];
  readonly jumpers: readonly Jumper[];
  /** The plate, its rails and its ducts, as the user laid them out; the class panel if absent. */
  readonly layout?: PlateLayout;
}

/** The outcome of an operation that can fail with a known reason. */
export type Result<T, E> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

/** Wraps a value in a successful result. */
export function ok<T>(value: T): { readonly ok: true; readonly value: T } {
  return { ok: true, value };
}

/** Wraps an error in a failed result. */
export function fail<E>(error: E): { readonly ok: false; readonly error: E } {
  return { ok: false, error };
}
