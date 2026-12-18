import { brokenLinks, withoutCutWires } from './breakdowns';
import { deviceDef } from './catalog';
import type { LoadDef, Potential, SourceDef, SourceOutput } from './electrical';
import { buildNets, type NetGraph } from './nets';
import { deviceState, type SimState } from './sim-state';
import type { Assembly, TerminalRef } from './types';

/** Voltage of the classroom supply and of the power supply's output. */
export const MAINS_V = 230;
export const DC_V = 24;

/** The order potentials are listed in. */
const ORDER: readonly Potential[] = ['L', 'N', 'PE', '+24', '0V'];

/** A net that two different potentials reach: a short circuit. */
export interface Fault {
  readonly potentials: readonly Potential[];
  readonly terminals: readonly TerminalRef[];
}

/** The nets of the circuit in one state, with the potentials that reach each of them. */
export interface Evaluation {
  readonly graph: NetGraph;
  readonly potentials: readonly (readonly Potential[])[];
  readonly active: readonly string[];
  readonly protecting: readonly string[];
  readonly faults: readonly Fault[];
}

type Converter = Extract<SourceDef, { kind: 'converter' }>;

interface Marks {
  readonly graph: NetGraph;
  readonly sets: readonly Set<Potential>[];
}

/**
 * Builds the nets for the current state, marks the potentials of the sources (the mains feed when
 * plugged in, then each power supply that gets L and N) and lists the nets with more than one.
 */
export function evaluate(assembly: Assembly, state: SimState): Evaluation {
  const breakdowns = state.breakdowns ?? [];
  const graph = buildNets(withoutCutWires(assembly, breakdowns), (device) => {
    const def = deviceDef(device.type);
    const switched = def.links?.(deviceState(state, device.id), device.settings ?? {}) ?? [];
    return brokenLinks(device.id, [...(def.bridges ?? []), ...switched], breakdowns);
  });
  const marks: Marks = { graph, sets: graph.nets.map(() => new Set<Potential>()) };
  if (state.supply) {
    for (const device of assembly.devices) {
      const source = deviceDef(device.type).source;
      if (source?.kind === 'fixed') {
        source.outputs.forEach((output) => {
          mark(marks, device.id, output);
        });
      }
    }
  }
  const { active, protecting } = runConverters(assembly, marks);
  const potentials = marks.sets.map((set) => ORDER.filter((potential) => set.has(potential)));
  const faults = potentials.flatMap((found, index) =>
    found.length > 1 ? [{ potentials: found, terminals: graph.nets[index] ?? [] }] : [],
  );
  return { graph, potentials, active, protecting, faults };
}

/** The voltage across a load: 230 V between L and N (or PE), 24 V between +24 and 0V, else 0. */
export function voltageAcross(evaluation: Evaluation, device: string, load: LoadDef): number {
  const at = (terminal: string): readonly Potential[] => {
    const net = evaluation.graph.netOf.get(`${device}:${terminal}`);
    return net === undefined ? [] : (evaluation.potentials[net] ?? []);
  };
  const both = new Set([...at(load.a), ...at(load.b)]);
  if (both.has('L') && (both.has('N') || both.has('PE'))) {
    return MAINS_V;
  }
  return both.has('+24') && both.has('0V') ? DC_V : 0;
}

/** Power supplies give their outputs when their inputs get L and N, unless +V and −V are joined. */
function runConverters(
  assembly: Assembly,
  marks: Marks,
): { active: string[]; protecting: string[] } {
  const converters = assembly.devices.flatMap((device) => {
    const source = deviceDef(device.type).source;
    return source?.kind === 'converter' ? [{ id: device.id, source }] : [];
  });
  const active: string[] = [];
  const protecting: string[] = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (const { id, source } of converters) {
      if (active.includes(id) || protecting.includes(id) || !isFed(marks, id, source)) {
        continue;
      }
      changed = true;
      if (outputsJoined(marks.graph, id, source)) {
        protecting.push(id);
      } else {
        active.push(id);
        source.outputs.forEach((output) => {
          mark(marks, id, output);
        });
      }
    }
  }
  return { active, protecting };
}

function isFed(marks: Marks, device: string, source: Converter): boolean {
  const [a, b] = source.inputs.map((terminal) => potentialsAt(marks, device, terminal));
  const [first, second] = source.needs;
  const only = (found: readonly Potential[] | undefined, potential: Potential): boolean =>
    found?.length === 1 && found[0] === potential;
  return (only(a, first) && only(b, second)) || (only(a, second) && only(b, first));
}

function outputsJoined(graph: NetGraph, device: string, source: Converter): boolean {
  const nets = source.outputs.map((output) => ({
    net: graph.netOf.get(`${device}:${output.terminal}`),
    potential: output.potential,
  }));
  return nets.some((a) =>
    nets.some((b) => a.potential !== b.potential && a.net !== undefined && a.net === b.net),
  );
}

function potentialsAt(marks: Marks, device: string, terminal: string): readonly Potential[] {
  const net = marks.graph.netOf.get(`${device}:${terminal}`);
  const set = net === undefined ? undefined : marks.sets[net];
  return set === undefined ? [] : [...set];
}

function mark(marks: Marks, device: string, output: SourceOutput): void {
  const net = marks.graph.netOf.get(`${device}:${output.terminal}`);
  if (net !== undefined) {
    marks.sets[net]?.add(output.potential);
  }
}
