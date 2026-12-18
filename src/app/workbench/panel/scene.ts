import {
  deviceBox,
  deviceDef,
  panelOf,
  terminalPoint,
  type PanelDef,
  type Assembly,
  type Box,
  type Device,
  type DeviceDef,
  type DeviceState,
  type OverloadedTerminal,
  type Point,
  type Potential,
  type Simulation,
  type TerminalRef,
  type Wire,
} from '../../../core';
import type { Pending, Selection } from '../assembly-store';
import { WIRE_STYLE } from '../texts';
import { routePath, type WireEnd } from '../wire-path';

/** What the panel needs to draw one device. */
export interface DeviceView {
  readonly device: Device;
  readonly def: DeviceDef;
  readonly box: Box;
  readonly selected: boolean;
  readonly pendingTerminal: string | null;
  readonly pendingSlot: boolean;
  readonly overloaded: readonly string[];
  /** Terminals marked by the work order's checker. */
  readonly flagged: readonly string[];
  readonly state: DeviceState;
  readonly lit: readonly string[];
  readonly active: boolean;
  readonly protecting: boolean;
}

/** What the panel needs to draw one wire. */
export interface WireView {
  readonly wire: Wire;
  /** Its route from terminal to terminal, with square corners. */
  readonly route: readonly Point[];
  readonly path: string;
  readonly selected: boolean;
  readonly name: string;
  /** What reaches the wire, when the «ver tensión» view is on. */
  readonly live: Potential | null;
}

/** What the panel needs to draw one jumper. */
export interface JumperView {
  readonly id: string;
  readonly from: Point;
  readonly to: Point;
  readonly name: string;
  readonly selected: boolean;
}

/** The interaction state that changes how things are drawn. */
export interface SceneState {
  readonly selection: Selection | null;
  readonly pending: Pending | null;
  readonly overloaded: readonly OverloadedTerminal[];
  readonly simulation: Simulation;
  readonly stateOf: (device: string) => DeviceState;
  /** The terminals of a device that the work order's checker marks. */
  readonly flaggedOn: (device: string) => readonly string[];
}

/** How the wires are named and coloured. */
export interface WireOptions {
  readonly selection: Selection | null;
  /** Turns a terminal into its on-screen name, such as Q1:2. */
  readonly describe: (ref: TerminalRef) => string;
  /** What reaches a terminal; `null` when the «ver tensión» view is off. */
  readonly liveAt: (ref: TerminalRef) => Potential | null;
  /** The route of each wire, by id. */
  readonly routes: ReadonlyMap<string, readonly Point[]>;
}

export function deviceViews(assembly: Assembly, state: SceneState): DeviceView[] {
  const { selection, pending, overloaded, simulation } = state;
  const panel = panelOf(assembly);
  return assembly.devices.map((device) => ({
    device,
    def: deviceDef(device.type),
    box: deviceBox(device, panel),
    selected: isSelected(selection, 'device', device.id),
    pendingTerminal:
      pending?.kind === 'terminal' && pending.ref.device === device.id
        ? pending.ref.terminal
        : null,
    pendingSlot: pending?.kind === 'slot' && pending.device === device.id,
    overloaded: overloaded
      .filter((entry) => entry.ref.device === device.id)
      .map((entry) => entry.ref.terminal),
    flagged: state.flaggedOn(device.id),
    state: state.stateOf(device.id),
    lit: simulation.lit.filter((entry) => entry.device === device.id).map((entry) => entry.load),
    active: simulation.active.includes(device.id),
    protecting: simulation.protecting.includes(device.id),
  }));
}

export function wireViews(assembly: Assembly, options: WireOptions): WireView[] {
  const { selection, describe, liveAt, routes } = options;
  return assembly.wires.flatMap((wire) => {
    const route = routes.get(wire.id);
    if (route === undefined) {
      return [];
    }
    const name = `Cable ${WIRE_STYLE[wire.color].name} de ${describe(wire.from)} a ${describe(wire.to)}`;
    const selected = isSelected(selection, 'wire', wire.id);
    return [{ wire, route, path: routePath(route), selected, name, live: liveAt(wire.from) }];
  });
}

export function jumperViews(assembly: Assembly, selection: Selection | null): JumperView[] {
  return assembly.jumpers.flatMap((jumper) => {
    const a = assembly.devices.find((device) => device.id === jumper.from);
    const b = assembly.devices.find((device) => device.id === jumper.to);
    if (a === undefined || b === undefined) {
      return [];
    }
    return [
      {
        id: jumper.id,
        from: slotCentre(a, panelOf(assembly)),
        to: slotCentre(b, panelOf(assembly)),
        name: `Puente entre ${a.label} y ${b.label}`,
        selected: isSelected(selection, 'jumper', jumper.id),
      },
    ];
  });
}

/** Where a terminal is and which way its wire leaves, or `null` if it is not on the panel. */
export function wireEnd(assembly: Assembly, ref: TerminalRef): WireEnd | null {
  const device = assembly.devices.find((candidate) => candidate.id === ref.device);
  if (device === undefined) {
    return null;
  }
  const point = terminalPoint(device, ref.terminal, panelOf(assembly));
  const terminal = deviceDef(device.type).terminals.find(
    (candidate) => candidate.id === ref.terminal,
  );
  return point === undefined || terminal === undefined ? null : { point, side: terminal.side };
}

function slotCentre(device: Device, panel: PanelDef): Point {
  const box = deviceBox(device, panel);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

function isSelected(selection: Selection | null, kind: Selection['kind'], id: string): boolean {
  return selection?.kind === kind && selection.id === id;
}
