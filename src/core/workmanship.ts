import { overloadedTerminals } from './assembly';
import { deviceDef } from './catalog';
import { fittedPanel, type Duct, type PanelDef } from './geometry';
import { buildNets, sameNet, terminalKey } from './nets';
import { wireRoutes } from './routing';
import { INITIAL_SIM, actuate, plugIn, simulate } from './simulator';
import type { Assembly, Point, TerminalRef, Wire } from './types';

/** Something untidy about the panel, as the review sheet of the course would mark it. */
export type WorkmanshipIssue =
  | { readonly kind: 'crowded-terminal'; readonly terminal: TerminalRef; readonly wires: number }
  | { readonly kind: 'outside-duct'; readonly wire: string }
  | { readonly kind: 'earth-colour'; readonly wire: string }
  | { readonly kind: 'green-yellow-not-earth'; readonly wire: string }
  | { readonly kind: 'blue-not-neutral'; readonly wire: string }
  | { readonly kind: 'field-wiring'; readonly wire: string; readonly device: string }
  | { readonly kind: 'no-earth'; readonly device: string };

/** A level stretch of a wire longer than this outside the ducts is out of place. */
const LOOSE_STRETCH = 15;

/**
 * Reviews how tidy a panel is, whatever it does: no more than two wires per terminal, wires
 * through the ducts, green-yellow for earth and only for earth, light blue only for the neutral,
 * the push-button station and the sensors wired through terminal blocks, and the power supply
 * earthed.
 */
export function reviewWorkmanship(
  assembly: Assembly,
  panel: PanelDef = fittedPanel(assembly.extras),
): WorkmanshipIssue[] {
  return [
    ...overloadedTerminals(assembly).map((entry): WorkmanshipIssue => ({
      kind: 'crowded-terminal',
      terminal: entry.ref,
      wires: entry.wires,
    })),
    ...looseWires(assembly, panel),
    ...colourIssues(assembly),
    ...fieldWiring(assembly),
    ...earthing(assembly),
  ];
}

function looseWires(assembly: Assembly, panel: PanelDef): WorkmanshipIssue[] {
  const routes = wireRoutes(assembly, panel);
  return assembly.wires.flatMap((wire): WorkmanshipIssue[] => {
    const route = routes.get(wire.id) ?? [];
    const loose = route.slice(1).some((to, index) => {
      const from = route[index] ?? to;
      const level = from.y === to.y && Math.abs(to.x - from.x) > LOOSE_STRETCH;
      return level && !panel.ducts.some((duct) => runsInside(duct, from, to));
    });
    return loose ? [{ kind: 'outside-duct', wire: wire.id }] : [];
  });
}

function runsInside(duct: Duct, from: Point, to: Point): boolean {
  const left = Math.min(from.x, to.x);
  const right = Math.max(from.x, to.x);
  return (
    from.y > duct.y &&
    from.y < duct.y + duct.height &&
    left >= duct.x &&
    right <= duct.x + duct.width
  );
}

/** Colours, by what reaches each wire with the panel powered and every breaker on. */
function colourIssues(assembly: Assembly): WorkmanshipIssue[] {
  const breakers = assembly.devices.flatMap((device) => {
    const lever = deviceDef(device.type).breaker?.lever;
    return lever === undefined ? [] : [{ device: device.id, actuator: lever }];
  });
  const state = breakers.reduce(
    (current, { device, actuator }) =>
      actuate(assembly, current, { device, actuator, action: 'press' }),
    plugIn(INITIAL_SIM),
  );
  const simulation = simulate(assembly, state);
  const reaching = (wire: Wire) =>
    simulation.potentials[simulation.netOf.get(terminalKey(wire.from)) ?? -1] ?? [];
  return assembly.wires.flatMap((wire): WorkmanshipIssue[] => {
    const potentials = reaching(wire);
    const earth = potentials.length === 1 && potentials[0] === 'PE';
    if (earth !== (wire.color === 'green-yellow')) {
      return [{ kind: earth ? 'earth-colour' : 'green-yellow-not-earth', wire: wire.id }];
    }
    const live = potentials.length > 0 && !potentials.includes('N');
    return wire.color === 'blue' && live ? [{ kind: 'blue-not-neutral', wire: wire.id }] : [];
  });
}

/** Devices out on the plate, such as the push-button station and the sensors, but not the mains feed. */
function isField(assembly: Assembly, id: string): boolean {
  const device = assembly.devices.find((candidate) => candidate.id === id);
  const def = device === undefined ? undefined : deviceDef(device.type);
  return def?.mounting.kind === 'plate' && def.fixed !== true;
}

function isTerminalBlock(assembly: Assembly, id: string): boolean {
  const type = assembly.devices.find((candidate) => candidate.id === id)?.type;
  return type === 'terminal-block' || type === 'terminal-block-pe';
}

function fieldWiring(assembly: Assembly): WorkmanshipIssue[] {
  return assembly.wires.flatMap((wire): WorkmanshipIssue[] => {
    const [a, b] = [wire.from.device, wire.to.device];
    if (a === b) {
      return [];
    }
    const field = [a, b].find((end) => isField(assembly, end));
    const other = field === a ? b : a;
    return field !== undefined && !isTerminalBlock(assembly, other)
      ? [{ kind: 'field-wiring', wire: wire.id, device: field }]
      : [];
  });
}

/** Devices with an earth terminal, other than the mains feed, whose earth is not wired to it. */
function earthing(assembly: Assembly): WorkmanshipIssue[] {
  const feed = assembly.devices.find((device) => deviceDef(device.type).fixed === true);
  if (feed === undefined) {
    return [];
  }
  const graph = buildNets(assembly, (device) => deviceDef(device.type).bridges ?? []);
  const earth = { device: feed.id, terminal: 'PE' };
  return assembly.devices.flatMap((device): WorkmanshipIssue[] => {
    const hasEarth = deviceDef(device.type).terminals.some((terminal) => terminal.id === 'PE');
    const earthed = sameNet(graph, { device: device.id, terminal: 'PE' }, earth);
    return device.id !== feed.id && hasEarth && !earthed
      ? [{ kind: 'no-earth', device: device.id }]
      : [];
  });
}
