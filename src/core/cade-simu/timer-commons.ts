import { CONDUCTING, conductingEnds, type Part } from './parts';

/** The net a net is joined into. */
type Find = (net: number) => number;

/** The nets each net reaches through one closing part, both ways. */
type Graph = ReadonlyMap<number, readonly number[]>;

/** The end of a contact taken as its common: which pin, its net and how far it is from a supply. */
interface Common {
  readonly index: number;
  readonly net: number;
  readonly depth: number;
}

/**
 * The class timer has one changeover, so its NO and NC timed contacts come out of one common, 15.
 * When the schematic draws them with different commons, and one common is further down the same
 * branch than the other, the other contact takes its common from there too, as the class does:
 * the branch is not bridged, and the contact further up gains the conditions in between. Returns
 * the parts and the names of the timers changed.
 */
export function withSharedTimerCommons(
  parts: readonly Part[],
  find: Find,
): { readonly parts: Part[]; readonly shared: ReadonlySet<string> } {
  let result = [...parts];
  const shared = new Set<string>();
  for (const pair of timedContactPairs(parts)) {
    const moved = sharedCommon(result, find, pair);
    if (moved !== null) {
      result = result.map((part) => (part === moved.from ? moved.to : part));
      shared.add(moved.from.name);
    }
  }
  return { parts: result, shared };
}

/** The NO and NC timed contacts of each timer that has exactly one of each. */
function timedContactPairs(parts: readonly Part[]): (readonly [Part, Part])[] {
  const byName = new Map<string, Part[]>();
  for (const part of parts.filter((candidate) => candidate.kind === 'timed-contact')) {
    byName.set(part.name, [...(byName.get(part.name) ?? []), part]);
  }
  return [...byName.values()].flatMap((contacts) => {
    const no = contacts.find((part) => part.contact === 'no');
    const nc = contacts.find((part) => part.contact === 'nc');
    return contacts.length === 2 && no !== undefined && nc !== undefined ? [[no, nc] as const] : [];
  });
}

/** The contact to change, and how, so that both contacts of a pair share one common; or `null`. */
function sharedCommon(
  parts: readonly Part[],
  find: Find,
  pair: readonly [Part, Part],
): { readonly from: Part; readonly to: Part } | null {
  const graph = graphOf(
    parts.filter((part) => !pair.includes(part)),
    find,
  );
  const depth = supplyDepths(parts, find, graph);
  const [a, b] = pair.map((contact) => commonOf(contact, find, depth));
  if (a === undefined || b === undefined || a.depth === b.depth) {
    return null;
  }
  const [upper, lower] = a.depth < b.depth ? [a, b] : [b, a];
  if (!downstream(upper.net, lower.net, graph, depth)) {
    return null;
  }
  const contact = upper === a ? pair[0] : pair[1];
  const nets = contact.nets.map((net, index) => (index === upper.index ? lower.net : net));
  return { from: contact, to: { ...contact, nets } };
}

/** The nets each net reaches through one of the given parts, when the part conducts. */
function graphOf(parts: readonly Part[], find: Find): Graph {
  const graph = new Map<number, number[]>();
  const link = (from: number, to: number): void => {
    graph.set(from, [...(graph.get(from) ?? []), to]);
  };
  for (const part of parts.filter((candidate) => CONDUCTING.includes(candidate.kind))) {
    const [a, b] = conductingEnds(part).map(find);
    if (a !== undefined && b !== undefined) {
      link(a, b);
      link(b, a);
    }
  }
  return graph;
}

/** How many closing parts away each net is from a supply: the line, the neutral and the power supply's outputs. */
function supplyDepths(
  parts: readonly Part[],
  find: Find,
  graph: Graph,
): ReadonlyMap<number, number> {
  const sources = parts.flatMap((part) => {
    if (part.kind === 'line' || part.kind === 'neutral') {
      return part.nets;
    }
    return part.kind === 'power-supply' ? part.nets.slice(2) : [];
  });
  const depth = new Map(sources.map((net) => [find(net), 0]));
  let frontier = [...depth.keys()];
  for (let level = 1; frontier.length > 0; level += 1) {
    const next = new Set(frontier.flatMap((net) => graph.get(net) ?? []));
    frontier = [...next].filter((net) => !depth.has(net));
    frontier.forEach((net) => depth.set(net, level));
  }
  return depth;
}

/** The common of a contact: its end nearer a supply, if exactly one end is the nearer. */
function commonOf(
  contact: Part,
  find: Find,
  depth: ReadonlyMap<number, number>,
): Common | undefined {
  const [first, second] = contact.nets.map((net, index) => {
    const root = find(net);
    return { index, net: root, depth: depth.get(root) ?? Infinity };
  });
  if (first === undefined || second === undefined || first.depth === second.depth) {
    return undefined;
  }
  return first.depth < second.depth ? first : second;
}

/** Whether a net can be reached from another going only away from the supply, one part at a time. */
function downstream(
  from: number,
  to: number,
  graph: Graph,
  depth: ReadonlyMap<number, number>,
): boolean {
  const seen = new Set([from]);
  const pending = [from];
  for (let net = pending.pop(); net !== undefined; net = pending.pop()) {
    const deeper = (depth.get(net) ?? Infinity) + 1;
    const next = (graph.get(net) ?? []).filter(
      (other) => !seen.has(other) && depth.get(other) === deeper,
    );
    next.forEach((other) => seen.add(other));
    pending.push(...next);
  }
  return seen.has(to);
}
