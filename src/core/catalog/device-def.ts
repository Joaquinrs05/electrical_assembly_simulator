import type { ActuatorDef, DeviceState, Link, LoadDef, SourceDef, TimerDef } from '../electrical';
import type { DeviceSettings, DeviceType } from '../types';

/** The edge of the device a terminal faces, which is where its wire leaves from. */
export type TerminalSide = 'top' | 'bottom' | 'left' | 'right';

/** A screw terminal, positioned in millimetres from the device's top-left corner. */
export interface TerminalDef {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly side: TerminalSide;
}

/** The device clips onto a DIN rail; `railOffset` is the distance from its top edge to the rail centre line. */
export interface RailMounting {
  readonly kind: 'rail';
  readonly railOffset: number;
}

/** The device is screwed onto the plate. */
export interface PlateMounting {
  readonly kind: 'plate';
}

/** Where a device's terminal numbering comes from, and whether it was checked on the real class device. */
export interface Numbering {
  readonly source: string;
  readonly verified: boolean;
}

/** What a kind of device is like: its size, its terminals and how it mounts. Lengths in millimetres. */
export interface DeviceDef {
  readonly type: DeviceType;
  /** Name shown in the parts bin, in Spanish. */
  readonly name: string;
  readonly model: string;
  /** Letter code for automatic labels: Q1, V1, X1, S1, H1… */
  readonly labelPrefix: string;
  readonly mounting: RailMounting | PlateMounting;
  readonly width: number;
  readonly height: number;
  readonly terminals: readonly TerminalDef[];
  readonly numbering: Numbering;
  /** Always on the panel, never moved or removed, and not in the parts bin, like the mains feed. */
  readonly fixed?: true;
  /** What the user operates by hand: buttons, levers, the emergency stop. */
  readonly actuators?: readonly ActuatorDef[];
  /** Terminals joined inside the device whatever its state: the clamps of a terminal block, the twin outputs of a power supply. */
  readonly bridges?: readonly Link[];
  /** The pairs of terminals joined inside the device in a given state: ['13', '14'] while pressed. */
  readonly links?: (state: DeviceState, settings: DeviceSettings) => readonly Link[];
  /** Lamps (and, later, coils) between two of its terminals. */
  readonly loads?: readonly LoadDef[];
  /** Where it gets or makes voltage, if it is a source. */
  readonly source?: SourceDef;
  /** A breaker: a fault opens it by letting go of this actuator. */
  readonly breaker?: { readonly lever: string };
  /** A timer relay: how its contacts follow its coil over time. */
  readonly timer?: TimerDef;
  /**
   * A device with a program, like the LOGO: one cycle with what its loads get now, `dtS` seconds
   * after the last one. The simulation runs it with no time each round, and with time as it passes.
   */
  readonly step?: (state: DeviceState, settings: DeviceSettings, dtS: number) => DeviceState;
}

/** Distance from the top or bottom edge of a modular device to its terminal screws. */
export const TERMINAL_INSET = 5;

/** Spreads terminals evenly across the width of a device, along one edge. */
export function terminalRow(
  ids: readonly string[],
  options: { readonly width: number; readonly y: number; readonly side: TerminalSide },
): TerminalDef[] {
  const pitch = options.width / ids.length;
  return ids.map((id, index) => ({
    id,
    x: pitch * (index + 0.5),
    y: options.y,
    side: options.side,
  }));
}

/** Terminals of a modular DIN device: one row along the top edge and one along the bottom edge. */
export function modularTerminals(
  size: { readonly width: number; readonly height: number },
  top: readonly string[],
  bottom: readonly string[],
): TerminalDef[] {
  return [
    ...terminalRow(top, { width: size.width, y: TERMINAL_INSET, side: 'top' }),
    ...terminalRow(bottom, { width: size.width, y: size.height - TERMINAL_INSET, side: 'bottom' }),
  ];
}
