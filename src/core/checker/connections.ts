import type { Circuit } from '../cade-simu/circuit';
import { deviceDef } from '../catalog';
import { terminalKey, type NetGraph } from '../nets';
import type { Assembly, TerminalRef } from '../types';
import type { Placement } from './placements';

/** A wiring mistake: a schematic net split over the panel, two nets joined, or a stray wire. */
export type ConnectionIssue =
  | {
      readonly kind: 'missing-join';
      readonly net: number;
      /** The pieces the net is split into on the panel. */
      readonly groups: readonly (readonly TerminalRef[])[];
    }
  | {
      readonly kind: 'wrong-join';
      readonly nets: readonly number[];
      /** The panel terminals of those nets that are joined. */
      readonly terminals: readonly TerminalRef[];
    }
  | { readonly kind: 'extra-wire'; readonly terminal: TerminalRef };

/** The panel terminals of each schematic net, as placed. */
export function terminalsByNet(
  circuit: Circuit,
  placements: readonly (Placement | null)[],
): Map<number, TerminalRef[]> {
  const byNet = new Map<number, TerminalRef[]>();
  placements.forEach((placement, element) => {
    circuit.elements[element]?.nets.forEach((net, index) => {
      const terminal = placement?.terminals[index];
      if (placement === null || terminal === undefined) {
        return;
      }
      const ref = { device: placement.device, terminal };
      const known = byNet.get(net) ?? [];
      if (!known.some((other) => terminalKey(other) === terminalKey(ref))) {
        byNet.set(net, [...known, ref]);
      }
    });
  });
  return byNet;
}

/**
 * Compares the panel's nets (wires, jumpers and what is joined for good inside devices) with the
 * schematic's: every schematic net must be one panel net, no panel net may join two schematic
 * nets, and wires on terminals the schematic leaves free are pointed out.
 */
export function connectionIssues(
  circuit: Circuit,
  placements: readonly (Placement | null)[],
  graph: NetGraph,
  assembly: Assembly,
): ConnectionIssue[] {
  const byNet = terminalsByNet(circuit, placements);
  return [...splitNets(byNet, graph), ...joinedNets(byNet, graph), ...strayWires(byNet, assembly)];
}

function splitNets(byNet: ReadonlyMap<number, TerminalRef[]>, graph: NetGraph): ConnectionIssue[] {
  return [...byNet].flatMap(([net, terminals]) => {
    const groups = new Map<number, TerminalRef[]>();
    for (const ref of terminals) {
      const group = graph.netOf.get(terminalKey(ref)) ?? -1;
      groups.set(group, [...(groups.get(group) ?? []), ref]);
    }
    return groups.size > 1 ? [{ kind: 'missing-join', net, groups: [...groups.values()] }] : [];
  });
}

function joinedNets(byNet: ReadonlyMap<number, TerminalRef[]>, graph: NetGraph): ConnectionIssue[] {
  const byGroup = new Map<number, { nets: number[]; terminals: TerminalRef[] }>();
  for (const [net, terminals] of byNet) {
    for (const ref of terminals) {
      const group = graph.netOf.get(terminalKey(ref)) ?? -1;
      const found = byGroup.get(group) ?? { nets: [], terminals: [] };
      byGroup.set(group, {
        nets: found.nets.includes(net) ? found.nets : [...found.nets, net],
        terminals: [...found.terminals, ref],
      });
    }
  }
  return [...byGroup.values()].flatMap(({ nets, terminals }) =>
    nets.length > 1 ? [{ kind: 'wrong-join', nets, terminals }] : [],
  );
}

/**
 * Wired terminals that no part of the schematic uses, on the devices it uses. The earth (PE) is
 * not drawn in the schematics, so wiring it is never stray.
 */
function strayWires(
  byNet: ReadonlyMap<number, TerminalRef[]>,
  assembly: Assembly,
): ConnectionIssue[] {
  const used = usedTerminals(byNet, assembly);
  const devices = new Set([...byNet.values()].flat().map((ref) => ref.device));
  const stray = assembly.wires
    .flatMap((wire) => [wire.from, wire.to])
    .filter(
      (ref) => devices.has(ref.device) && ref.terminal !== 'PE' && !used.has(terminalKey(ref)),
    );
  const unique = [...new Map(stray.map((ref) => [terminalKey(ref), ref])).values()];
  return unique.map((terminal) => ({ kind: 'extra-wire', terminal }));
}

/** The terminals the placed parts use, and their twins joined for good inside the same device. */
function usedTerminals(byNet: ReadonlyMap<number, TerminalRef[]>, assembly: Assembly): Set<string> {
  const used = new Set([...byNet.values()].flat().map(terminalKey));
  for (const device of assembly.devices) {
    for (const [a, b] of deviceDef(device.type).bridges ?? []) {
      const [keyA, keyB] = [`${device.id}:${a}`, `${device.id}:${b}`];
      if (used.has(keyA) || used.has(keyB)) {
        used.add(keyA).add(keyB);
      }
    }
  }
  return used;
}
