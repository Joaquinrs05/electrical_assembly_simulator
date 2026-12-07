import { deviceDef } from './catalog';
import type { Link } from './electrical';
import type { Assembly, Device, TerminalRef } from './types';

/** The groups of terminals that are joined together, so they are always at the same potential. */
export interface NetGraph {
  /** Each net, with its terminals in the order the devices list them. */
  readonly nets: readonly (readonly TerminalRef[])[];
  /** The net each terminal belongs to, by `terminalKey`. */
  readonly netOf: ReadonlyMap<string, number>;
}

/** A terminal written as `device:terminal`, such as `Q1:2`. */
export function terminalKey(ref: TerminalRef): string {
  return `${ref.device}:${ref.terminal}`;
}

/**
 * Groups the terminals into nets (the connected components of the circuit) with a union-find over
 * the wires, the jumpers and what each device joins inside (`linksOf`). Jumpers plug into terminal
 * blocks, whose two clamps are one point, so a jumper joins clamp 1 of each block.
 */
export function buildNets(
  assembly: Assembly,
  linksOf: (device: Device) => readonly Link[],
): NetGraph {
  const sets = new DisjointSets();
  const refs = assembly.devices.flatMap((device) =>
    deviceDef(device.type).terminals.map((terminal) => ({
      device: device.id,
      terminal: terminal.id,
    })),
  );
  refs.forEach((ref) => {
    sets.add(terminalKey(ref));
  });
  for (const device of assembly.devices) {
    for (const [a, b] of linksOf(device)) {
      sets.join(`${device.id}:${a}`, `${device.id}:${b}`);
    }
  }
  for (const wire of assembly.wires) {
    sets.join(terminalKey(wire.from), terminalKey(wire.to));
  }
  for (const jumper of assembly.jumpers) {
    sets.join(`${jumper.from}:1`, `${jumper.to}:1`);
  }
  return group(refs, sets);
}

/** Whether two terminals are in the same net. */
export function sameNet(graph: NetGraph, a: TerminalRef, b: TerminalRef): boolean {
  const net = graph.netOf.get(terminalKey(a));
  return net !== undefined && net === graph.netOf.get(terminalKey(b));
}

function group(refs: readonly TerminalRef[], sets: DisjointSets): NetGraph {
  const indexOfRoot = new Map<string, number>();
  const nets: TerminalRef[][] = [];
  const netOf = new Map<string, number>();
  for (const ref of refs) {
    const root = sets.find(terminalKey(ref));
    let index = indexOfRoot.get(root);
    if (index === undefined) {
      index = nets.length;
      indexOfRoot.set(root, index);
      nets.push([]);
    }
    nets[index]?.push(ref);
    netOf.set(terminalKey(ref), index);
  }
  return { nets, netOf };
}

/** Union-find with path halving. Joining keys that were never added does nothing. */
export class DisjointSets {
  private readonly parent = new Map<string, string>();

  add(key: string): void {
    this.parent.set(key, key);
  }

  find(key: string): string {
    let current = key;
    let parent = this.parent.get(current) ?? current;
    while (parent !== current) {
      const grandparent = this.parent.get(parent) ?? parent;
      this.parent.set(current, grandparent);
      current = grandparent;
      parent = this.parent.get(current) ?? current;
    }
    return current;
  }

  join(a: string, b: string): void {
    if (!this.parent.has(a) || !this.parent.has(b)) {
      return;
    }
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA !== rootB) {
      this.parent.set(rootB, rootA);
    }
  }
}
