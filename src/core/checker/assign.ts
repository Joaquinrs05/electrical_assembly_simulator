import type { Circuit } from '../cade-simu/circuit';
import type { NetGraph } from '../nets';
import type { DeviceMatch } from './matching';
import { placementsFor, sideFree, sideKey, type Placement } from './placements';

/** The search gives up looking for a perfect fit after this many steps, and settles for the best. */
const SEARCH_LIMIT = 20000;

/**
 * Parts placed so far, and what that says: which panel net plays each schematic net, which
 * schematic net each panel net plays, which net each terminal carries and which slot sides are taken.
 */
interface State {
  readonly placements: ReadonlyMap<number, Placement>;
  readonly netToGroup: ReadonlyMap<number, number>;
  readonly groupToNet: ReadonlyMap<number, number>;
  readonly terminalNet: ReadonlyMap<string, number>;
  readonly taken: ReadonlySet<string>;
}

const EMPTY: State = {
  placements: new Map(),
  netToGroup: new Map(),
  groupToNet: new Map(),
  terminalNet: new Map(),
  taken: new Set(),
};

interface Search {
  readonly circuit: Circuit;
  readonly graph: NetGraph;
  readonly options: ReadonlyMap<number, readonly Placement[]>;
  steps: number;
}

/**
 * Puts each part of the schematic in a slot of the panel device that plays it. It first looks for
 * a placement where every schematic net is exactly one panel net; if the wiring has mistakes there
 * is none, and it places each part where it agrees best with the wiring instead. Parts that find
 * no free slot stay unplaced.
 */
export function assign(
  circuit: Circuit,
  matches: readonly DeviceMatch[],
  graph: NetGraph,
): (Placement | null)[] {
  const options = new Map<number, readonly Placement[]>();
  circuit.elements.forEach((element, index) => {
    const match = matches[element.device];
    if (match?.panel != null && match.problem === null) {
      options.set(index, placementsFor(element, match.panel));
    }
  });
  const search: Search = { circuit, graph, options, steps: 0 };
  const exact = solve(search, EMPTY, [...options.keys()]);
  const state = exact ?? closest(search);
  return circuit.elements.map((_, index) => state.placements.get(index) ?? null);
}

/** Depth-first search for a perfect placement, trying first the part with fewest options. */
function solve(search: Search, state: State, pending: readonly number[]): State | null {
  search.steps += 1;
  if (pending.length === 0) {
    return state;
  }
  const best = search.steps > SEARCH_LIMIT ? null : mostConstrained(search, state, pending);
  const rest = pending.filter((element) => element !== best?.element);
  for (const next of best?.next ?? []) {
    const solved = solve(search, next, rest);
    if (solved !== null) {
      return solved;
    }
  }
  return null;
}

/** The pending part with the fewest ways to be placed, and the states each way leads to. */
function mostConstrained(
  search: Search,
  state: State,
  pending: readonly number[],
): { readonly element: number; readonly next: State[] } | null {
  let best: { element: number; next: State[] } | null = null;
  for (const element of pending) {
    const next = (search.options.get(element) ?? []).flatMap((placement) => {
      const placed = place(search, state, element, placement);
      return placed === null ? [] : [placed];
    });
    if (best === null || next.length < best.next.length) {
      best = { element, next };
    }
  }
  return best;
}

/** One end of a placed part: the panel terminal, the schematic net it carries and the panel net it is on. */
interface End {
  readonly key: string;
  readonly net: number;
  readonly group: number;
}

function endsOf(search: Search, element: number, placement: Placement): End[] {
  const nets = search.circuit.elements[element]?.nets ?? [];
  return nets.map((net, index) => {
    const key = `${placement.device}:${placement.terminals[index] ?? ''}`;
    return { key, net, group: search.graph.netOf.get(key) ?? -1 };
  });
}

/** Copies of the maps of a state, to change. */
function copyMaps(state: State): {
  readonly netToGroup: Map<number, number>;
  readonly groupToNet: Map<number, number>;
  readonly terminalNet: Map<string, number>;
} {
  return {
    netToGroup: new Map(state.netToGroup),
    groupToNet: new Map(state.groupToNet),
    terminalNet: new Map(state.terminalNet),
  };
}

/** The state with a part placed, or `null` if that would put two schematic nets on one panel net or split one. */
function place(search: Search, state: State, element: number, placement: Placement): State | null {
  if (!sideFree(state.taken, placement)) {
    return null;
  }
  const maps = copyMaps(state);
  for (const end of endsOf(search, element, placement)) {
    const clash =
      (maps.terminalNet.get(end.key) ?? end.net) !== end.net ||
      (maps.netToGroup.get(end.net) ?? end.group) !== end.group ||
      (maps.groupToNet.get(end.group) ?? end.net) !== end.net;
    if (clash) {
      return null;
    }
    maps.terminalNet.set(end.key, end.net);
    maps.netToGroup.set(end.net, end.group);
    maps.groupToNet.set(end.group, end.net);
  }
  return withPlacement(state, maps, element, placement);
}

function withPlacement(
  state: State,
  maps: Pick<State, 'netToGroup' | 'groupToNet' | 'terminalNet'>,
  element: number,
  placement: Placement,
): State {
  return {
    ...maps,
    placements: new Map(state.placements).set(element, placement),
    taken: new Set(state.taken).add(sideKey(placement)),
  };
}

/**
 * Places the parts one by one, each time the part and slot that agree best with what is already
 * placed and with the wiring. A clash costs points instead of ruling the slot out.
 */
function closest(search: Search): State {
  let state = EMPTY;
  const pending = new Set(search.options.keys());
  for (let best = bestStep(search, state, pending); best !== null;) {
    state = force(search, state, best.element, best.placement);
    pending.delete(best.element);
    best = bestStep(search, state, pending);
  }
  return state;
}

/** The pending part and free slot that agree best with the state, if any part still fits somewhere. */
function bestStep(
  search: Search,
  state: State,
  pending: ReadonlySet<number>,
): { readonly element: number; readonly placement: Placement } | null {
  let best: { element: number; placement: Placement; score: number } | null = null;
  for (const element of pending) {
    for (const placement of search.options.get(element) ?? []) {
      const ends = endsOf(search, element, placement);
      const free = sideFree(state.taken, placement) && !sharesTerminal(state, ends);
      const score = free ? agreement(search, state, ends) : null;
      if (score !== null && (best === null || score > best.score)) {
        best = { element, placement, score };
      }
    }
  }
  return best;
}

/** Whether a terminal of the placement already carries another net, like a changeover's common. */
function sharesTerminal(state: State, ends: readonly End[]): boolean {
  return ends.some(({ key, net }) => (state.terminalNet.get(key) ?? net) !== net);
}

/** How well a part's ends agree with the nets placed so far and with the wiring. */
function agreement(search: Search, state: State, ends: readonly End[]): number {
  return ends.reduce((score, { net, group }) => {
    const mapped = state.netToGroup.get(net);
    const owner = state.groupToNet.get(group);
    if (mapped === group) {
      return score + 4;
    }
    if (mapped !== undefined || (owner !== undefined && owner !== net)) {
      return score - 2;
    }
    const wired = (search.graph.nets[group]?.length ?? 0) > 1;
    return score + (wired ? 1 : 0);
  }, 0);
}

/** The state with a part placed, keeping the first panel net found for each schematic net. */
function force(search: Search, state: State, element: number, placement: Placement): State {
  const maps = copyMaps(state);
  for (const { key, net, group } of endsOf(search, element, placement)) {
    maps.terminalNet.set(key, net);
    if (!maps.netToGroup.has(net)) {
      maps.netToGroup.set(net, group);
    }
    if (!maps.groupToNet.has(group)) {
      maps.groupToNet.set(group, net);
    }
  }
  return withPlacement(state, maps, element, placement);
}
