import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Link } from './electrical';
import { buildNets, sameNet, terminalKey } from './nets';
import type { Assembly, Device, DeviceType, TerminalRef, Wire } from './types';

function device(id: string, type: DeviceType): Device {
  return { id, type, label: id, mount: { kind: 'rail', rail: 0, x: 0 } };
}

function ref(text: string): TerminalRef {
  const [deviceId = '', terminal = ''] = text.split(':');
  return { device: deviceId, terminal };
}

function wire(id: string, from: string, to: string): Wire {
  return { id, from: ref(from), to: ref(to), color: 'black' };
}

const NO_LINKS = (): readonly Link[] => [];

const blocks: Assembly = {
  devices: [
    device('X1', 'terminal-block'),
    device('X2', 'terminal-block'),
    device('S1', 'np9-green'),
  ],
  wires: [wire('w1', 'X1:2', 'S1:13')],
  jumpers: [],
};

describe('terminalKey', () => {
  it('writes a terminal as device:terminal', () => {
    expect(terminalKey(ref('Q1:2'))).toBe('Q1:2');
  });
});

describe('buildNets', () => {
  it('gives every terminal of every device a net', () => {
    const graph = buildNets(blocks, NO_LINKS);
    const terminals = graph.nets.flat().map(terminalKey).sort();
    expect(terminals).toEqual([
      'S1:13',
      'S1:14',
      'S1:X1',
      'S1:X2',
      ...['X1', 'X2'].flatMap((block) => ['1', '2', '3', '4'].map((clamp) => `${block}:${clamp}`)),
    ]);
  });

  it('joins the two ends of each wire', () => {
    const graph = buildNets(blocks, NO_LINKS);
    expect(sameNet(graph, ref('X1:2'), ref('S1:13'))).toBe(true);
    expect(sameNet(graph, ref('X1:2'), ref('S1:14'))).toBe(false);
  });

  it('joins what each device links inside', () => {
    const graph = buildNets(blocks, (d) => (d.id === 'X1' ? [['1', '2']] : []));
    expect(sameNet(graph, ref('X1:1'), ref('S1:13'))).toBe(true);
  });

  it('joins neighbouring terminal blocks through their jumper', () => {
    const jumped: Assembly = { ...blocks, jumpers: [{ id: 'j1', from: 'X1', to: 'X2' }] };
    const graph = buildNets(jumped, NO_LINKS);
    expect(sameNet(graph, ref('X1:1'), ref('X2:1'))).toBe(true);
  });

  it('ignores wires to terminals that are not on the panel', () => {
    const stray: Assembly = { ...blocks, wires: [wire('w9', 'Q9:1', 'X1:1')] };
    const graph = buildNets(stray, NO_LINKS);
    expect(graph.netOf.has('Q9:1')).toBe(false);
  });

  it('finds the same nets whatever the order of the wires', () => {
    const terminals = ['X1:1', 'X1:2', 'X2:1', 'X2:2', 'S1:13', 'S1:14', 'S1:X1', 'S1:X2'];
    const wireArb = fc
      .tuple(fc.constantFrom(...terminals), fc.constantFrom(...terminals))
      .filter(([a, b]) => a !== b);
    fc.assert(
      fc.property(
        fc.array(wireArb, { maxLength: 8 }),
        fc.integer({ min: 0, max: 1000 }),
        (pairs, seed) => {
          const wires = pairs.map(([a, b], index) => wire(`w${String(index)}`, a, b));
          const shuffled = [...wires].sort((x, y) => hash(x.id, seed) - hash(y.id, seed));
          const first = partition(buildNets({ ...blocks, wires }, NO_LINKS).nets);
          const second = partition(buildNets({ ...blocks, wires: shuffled }, NO_LINKS).nets);
          expect(second).toEqual(first);
        },
      ),
    );
  });
});

function partition(nets: readonly (readonly TerminalRef[])[]): string[] {
  return nets.map((net) => net.map(terminalKey).sort().join(' ')).sort();
}

function hash(text: string, seed: number): number {
  let value = seed;
  for (const char of text) {
    value = (value * 31 + char.charCodeAt(0)) % 1_000_003;
  }
  return value;
}
