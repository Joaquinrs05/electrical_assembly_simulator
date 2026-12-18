import { MAINS_V, DC_V } from '../potentials';
import type { DeviceType } from '../types';
import { kindOf, typesOf, type CircuitDeviceKind, type RatedPart } from './devices';
import { CONDUCTING, conductingEnds, partsOf, type ElementKind, type Part } from './parts';
import { withSharedTimerCommons } from './timer-commons';
import type { Schematic } from './schematic';

export type { CircuitDeviceKind } from './devices';
export type { ElementKind } from './parts';

/** One part of a schematic device, on the nets of the circuit. */
export type CircuitElement = Omit<RatedPart, 'name' | 'delayS'> & {
  /** The device it belongs to, by index in `Circuit.devices`. */
  readonly device: number;
};

/** A device of the schematic and the class devices that can play it. */
export interface CircuitDevice {
  /** The name compared with the panel's labels: K1 for −K1. Empty for the mains and an added breaker. */
  readonly name: string;
  /** The label as the schematic writes it, such as −K1. */
  readonly label: string;
  readonly kind: CircuitDeviceKind;
  /** The class devices that can play it; empty if no class device can. */
  readonly types: readonly DeviceType[];
  /** The delay of a timer relay, in seconds. */
  readonly delayS: number | null;
  /** Added because the schematic leaves it out: the breaker of the common power section. */
  readonly added: boolean;
  /**
   * A timer whose NO and NC timed contacts the schematic draws with different commons, taken here
   * from one common, as on the class timer's single changeover.
   */
  readonly sharedCommon: boolean;
  readonly elements: readonly number[];
}

/** What a schematic asks for: its devices, their parts, and the nets that join them. */
export interface Circuit {
  readonly devices: readonly CircuitDevice[];
  readonly elements: readonly CircuitElement[];
  readonly netCount: number;
  /** The circuit net of each net of the drawing, to mark its wires. */
  readonly drawnNets: readonly number[];
}

/**
 * Turns a schematic into the circuit it asks for. Every L symbol is one line and every N symbol
 * one neutral. A coil, a power supply or a breaker drawn twice is one device: the breaker's poles
 * are paired by the phase that reaches them. When no breaker is drawn, the mains feeds the rest
 * through one, as on the class panel. Lamps and coils work at 230 V when contacts can bring them
 * the mains, and at 24 V otherwise.
 */
export function buildCircuit(schematic: Schematic): Circuit {
  const nets = new NetUnion(schematic.netCount);
  const drawn = schematic.symbols.flatMap((placed, index) => partsOf(placed, index));
  joinKind(nets, drawn, 'line');
  joinKind(nets, drawn, 'neutral');
  const supplied = withTimerSupply(withPowerSection(mergeDuplicates(drawn, nets), nets), nets);
  const { parts, shared } = withSharedTimerCommons(supplied, (net) => nets.find(net));
  const numbering = new Map<number, number>();
  const compact = (net: number): number => {
    const root = nets.find(net);
    const index = numbering.get(root) ?? numbering.size;
    numbering.set(root, index);
    return index;
  };
  const renumbered = parts.map((part) => ({ ...part, nets: part.nets.map(compact) }));
  const drawnNets = Array.from({ length: schematic.netCount }, (_, net) => compact(net));
  const rated = rate(renumbered, numbering.size);
  const labels = schematic.symbols.map((placed) => placed.label);
  return { ...group(rated, labels, shared), netCount: numbering.size, drawnNets };
}

function joinKind(nets: NetUnion, parts: readonly Part[], kind: ElementKind): void {
  const [first, ...rest] = parts.filter((part) => part.kind === kind);
  for (const part of rest) {
    nets.join(first?.nets[0] ?? -1, part.nets[0] ?? -1);
  }
}

/** Keeps one line, one neutral, and one of each coil, power supply and pole drawn more than once, joining their nets. */
function mergeDuplicates(parts: readonly Part[], nets: NetUnion): Part[] {
  const kept: Part[] = [];
  for (const part of parts) {
    const twin = twinOf(part, kept, nets);
    if (twin === null) {
      kept.push(part);
    } else {
      joinEnds(nets, twin, part);
    }
  }
  return kept;
}

const SINGLE: readonly ElementKind[] = ['coil', 'power-supply'];
const POLES: readonly ElementKind[] = ['breaker-pole', 'main-pole'];

/** The part already kept that `part` draws again, if any. */
function twinOf(part: Part, kept: readonly Part[], nets: NetUnion): Part | null {
  if (part.kind === 'line' || part.kind === 'neutral') {
    return kept.find((other) => other.kind === part.kind) ?? null;
  }
  const same = kept.filter(
    (other) => other.name === part.name && other.kind === part.kind && part.name !== '',
  );
  if (SINGLE.includes(part.kind)) {
    return same[0] ?? null;
  }
  if (!POLES.includes(part.kind)) {
    return null;
  }
  const otherDrawings = same.filter((other) => other.symbol !== part.symbol);
  const sharing = otherDrawings.find((other) =>
    other.nets.some((a) => part.nets.some((b) => nets.find(a) === nets.find(b))),
  );
  return sharing ?? otherDrawings.find((other) => other.pins.join() === part.pins.join()) ?? null;
}

/** Joins the ends of two drawings of the same part; poles are turned to meet at their shared end. */
function joinEnds(nets: NetUnion, kept: Part, again: Part): void {
  const [a0 = -1, a1 = -1] = kept.nets;
  const [b0 = -1, b1 = -1] = again.nets;
  const crossed = POLES.includes(kept.kind) && (nets.same(a0, b1) || nets.same(a1, b0));
  if (crossed) {
    nets.join(a0, b1);
    nets.join(a1, b0);
    return;
  }
  kept.nets.forEach((net, index) => {
    nets.join(net, again.nets[index] ?? net);
  });
}

/** Adds the breaker between the mains and the rest when the schematic draws none. */
function withPowerSection(parts: readonly Part[], nets: NetUnion): Part[] {
  const line = parts.find((part) => part.kind === 'line');
  const neutral = parts.find((part) => part.kind === 'neutral');
  if (
    parts.some((part) => part.kind === 'breaker-pole') ||
    line === undefined ||
    neutral === undefined
  ) {
    return [...parts];
  }
  const feed = { L: nets.fresh(), N: nets.fresh() };
  const fed = parts.map((part) => {
    if (part.kind === 'line' || part.kind === 'neutral') {
      return { ...part, nets: [part.kind === 'line' ? feed.L : feed.N] };
    }
    return part;
  });
  const pole = (pins: readonly string[], from: number, to: number): Part => ({
    name: '',
    kind: 'breaker-pole',
    contact: null,
    timer: null,
    pins,
    nets: [from, to],
    symbol: null,
    delayS: null,
  });
  return [
    ...fed,
    pole(['1', '2'], feed.L, line.nets[0] ?? -1),
    pole(['3', '4'], feed.N, neutral.nets[0] ?? -1),
  ];
}

/**
 * The class timer starts its off-delay on S and has to be powered for good on A1-A2, so the
 * signal the schematic draws on an off-delay coil's A1 goes to S, and A1 takes the + of the supply
 * its A2 is on (or L, at 230 V).
 */
function withTimerSupply(parts: readonly Part[], nets: NetUnion): Part[] {
  return parts.map((part) => {
    if (part.kind !== 'coil' || part.timer !== 'off-delay') {
      return part;
    }
    const [signal = -1, a2 = -1] = part.nets;
    const supply = supplyFor(parts, nets, a2);
    return supply === null
      ? { ...part, pins: ['S', 'A2'] }
      : { ...part, pins: ['S', 'A2', 'A1'], nets: [signal, a2, supply] };
  });
}

/** The other pole of the supply a net is on: + for 0 V, L after the breaker otherwise. */
function supplyFor(parts: readonly Part[], nets: NetUnion, net: number): number | null {
  const psu = parts.find((part) => part.kind === 'power-supply');
  if (psu !== undefined && nets.same(psu.nets[3] ?? -1, net)) {
    return psu.nets[2] ?? null;
  }
  const line = parts.find((part) => part.kind === 'line')?.nets[0];
  if (line === undefined) {
    return null;
  }
  const pole = parts.find(
    (part) => part.kind === 'breaker-pole' && part.nets.some((end) => nets.same(end, line)),
  );
  return pole?.nets.find((end) => !nets.same(end, line)) ?? line;
}

/** Rates lamps, coils and sensors at 230 V if closing contacts can bring them the mains, else 24 V. */
function rate(parts: readonly Part[], netCount: number): RatedPart[] {
  const paths = new NetUnion(netCount);
  for (const part of parts.filter((candidate) => CONDUCTING.includes(candidate.kind))) {
    paths.join(...conductingEnds(part));
  }
  const mains = new Set(
    parts
      .filter((part) => part.kind === 'line' || part.kind === 'neutral')
      .flatMap((part) => part.nets.map((net) => paths.find(net))),
  );
  const loads: readonly ElementKind[] = ['lamp', 'coil', 'sensor-2w', 'sensor-3w'];
  return parts.map((part) => {
    if (!loads.includes(part.kind)) {
      return { ...part, ratedV: null };
    }
    const onMains = part.nets.some((net) => mains.has(paths.find(net)));
    return { ...part, ratedV: onMains ? MAINS_V : DC_V };
  });
}

/** The device a part belongs to: its name, or for unnamed parts what they are. */
function deviceKey(part: RatedPart): string {
  if (part.name !== '') {
    return part.name;
  }
  return part.kind === 'line' || part.kind === 'neutral' ? ':mains' : `:${part.kind}`;
}

/** Groups the parts into devices by name. */
function group(
  parts: readonly RatedPart[],
  labels: readonly string[],
  shared: ReadonlySet<string>,
): Pick<Circuit, 'devices' | 'elements'> {
  const partKeys = parts.map(deviceKey);
  const keys = [...new Set(partKeys)];
  const devices = keys.map((key) => {
    const indexes = partKeys.flatMap((partKey, index) => (partKey === key ? [index] : []));
    return deviceOf(
      indexes.flatMap((index) => parts[index] ?? []),
      indexes,
      labels,
      shared,
    );
  });
  const elements = parts.map((part, index) => ({
    device: keys.indexOf(partKeys[index] ?? ''),
    kind: part.kind,
    contact: part.contact,
    timer: part.timer,
    pins: part.pins,
    nets: part.nets,
    symbol: part.symbol,
    ratedV: part.ratedV,
  }));
  return { devices, elements };
}

function deviceOf(
  own: readonly RatedPart[],
  elements: readonly number[],
  labels: readonly string[],
  shared: ReadonlySet<string>,
): CircuitDevice {
  const drawnAs = own.find((part) => part.symbol !== null);
  const name = own[0]?.name ?? '';
  return {
    name,
    label: name === '' ? '' : (labels[drawnAs?.symbol ?? -1] ?? ''),
    kind: kindOf(own),
    types: typesOf(own),
    delayS: own.find((part) => part.delayS !== null)?.delayS ?? null,
    added: drawnAs === undefined,
    sharedCommon: name !== '' && shared.has(name),
    elements,
  };
}

/** Union-find over net numbers, which can grow new nets. */
class NetUnion {
  private readonly parent: number[];

  constructor(count: number) {
    this.parent = Array.from({ length: count }, (_, net) => net);
  }

  fresh(): number {
    this.parent.push(this.parent.length);
    return this.parent.length - 1;
  }

  find(net: number): number {
    let current = net;
    while ((this.parent[current] ?? current) !== current) {
      current = this.parent[current] ?? current;
    }
    return current;
  }

  same(a: number, b: number): boolean {
    return this.find(a) === this.find(b);
  }

  join(a: number, b: number): void {
    const [rootA, rootB] = [this.find(a), this.find(b)];
    if (rootA !== rootB && rootA >= 0 && rootB >= 0) {
      this.parent[rootB] = rootA;
    }
  }
}
