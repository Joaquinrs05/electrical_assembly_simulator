import { terminalKey, type Circuit, type Issue, type Placement } from '../../../core';

/** What to mark for the issue in focus: panel terminals, and schematic nets and parts. */
export interface Highlight {
  /** Panel terminals, as `device:terminal`. */
  readonly terminals: ReadonlySet<string>;
  /** Circuit nets. */
  readonly nets: ReadonlySet<number>;
  /** Circuit elements. */
  readonly elements: ReadonlySet<number>;
}

export const NOTHING: Highlight = { terminals: new Set(), nets: new Set(), elements: new Set() };

/** What the highlights are worked out from. */
export interface HighlightContext {
  readonly circuit: Circuit;
  readonly placements: readonly (Placement | null)[];
  /** Every terminal of a panel device, as `device:terminal`. */
  readonly terminalsOf: (panel: string) => readonly string[];
  /** The two terminals of a wire, as `device:terminal`. */
  readonly wireEnds: (wire: string) => readonly string[];
}

type Handlers = {
  readonly [K in Issue['kind']]: (
    issue: Extract<Issue, { kind: K }>,
    context: HighlightContext,
  ) => Highlight;
};

function mark(parts: {
  readonly terminals?: readonly string[];
  readonly nets?: readonly number[];
  readonly elements?: readonly number[];
}): Highlight {
  return {
    terminals: new Set(parts.terminals),
    nets: new Set(parts.nets),
    elements: new Set(parts.elements),
  };
}

function elementsOf(context: HighlightContext, device: number): readonly number[] {
  return context.circuit.devices[device]?.elements ?? [];
}

/** The panel terminals where some schematic parts were placed. */
function placedTerminals(context: HighlightContext, elements: readonly number[]): string[] {
  return elements.flatMap((element) => {
    const placement = context.placements[element];
    return placement === null || placement === undefined
      ? []
      : placement.terminals.map((terminal) => `${placement.device}:${terminal}`);
  });
}

const HANDLERS: Handlers = {
  'missing-device': (issue, context) => mark({ elements: elementsOf(context, issue.device) }),
  unavailable: (issue, context) => mark({ elements: elementsOf(context, issue.device) }),
  'wrong-type': (issue, context) =>
    mark({
      elements: elementsOf(context, issue.device),
      terminals: context.terminalsOf(issue.panel),
    }),
  'wrong-delay': (issue, context) =>
    mark({
      elements: elementsOf(context, issue.device),
      terminals: context.terminalsOf(issue.panel),
    }),
  'wrong-mode': (issue, context) =>
    mark({
      elements: elementsOf(context, issue.device),
      terminals: context.terminalsOf(issue.panel),
    }),
  'no-slot': (issue, context) =>
    mark({ elements: [issue.element], terminals: context.terminalsOf(issue.panel) }),
  'extra-device': (issue, context) => mark({ terminals: context.terminalsOf(issue.panel) }),
  'missing-join': (issue) =>
    mark({ nets: [issue.net], terminals: issue.groups.flat().map(terminalKey) }),
  'wrong-join': (issue) =>
    mark({ nets: issue.nets, terminals: issue.groups.flat().map(terminalKey) }),
  'extra-wire': (issue) => mark({ terminals: [terminalKey(issue.terminal)] }),
  workmanship: ({ issue }, context) => {
    if (issue.kind === 'crowded-terminal') {
      return mark({ terminals: [terminalKey(issue.terminal)] });
    }
    if (issue.kind === 'no-earth') {
      return mark({ terminals: [`${issue.device}:PE`] });
    }
    return mark({ terminals: context.wireEnds(issue.wire) });
  },
  behaviour: (issue, context) => {
    const elements = issue.failure.differences.map((difference) => difference.element);
    return mark({ elements, terminals: placedTerminals(context, elements) });
  },
};

/** What to mark on the panel and on the schematic for an issue. */
export function highlightOf(issue: Issue, context: HighlightContext): Highlight {
  const handler = HANDLERS[issue.kind] as (issue: Issue, context: HighlightContext) => Highlight;
  return handler(issue, context);
}
