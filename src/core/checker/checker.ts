import type { Circuit, CircuitDevice } from '../cade-simu/circuit';
import { delayOf, deviceDef, modeOf } from '../catalog';
import type { TimerMode } from '../electrical';
import { buildNets } from '../nets';
import type { Assembly, Device } from '../types';
import type { WorkmanshipIssue } from '../workmanship';
import { assign } from './assign';
import { testBehaviour, type BehaviourFailure } from './behaviour';
import { connectionIssues, type ConnectionIssue } from './connections';
import { matchDevices, type DeviceMatch } from './matching';
import { modeWanted } from './modes';
import type { Placement } from './placements';
import { slotsOf } from './slots';

/** Something wrong with the panel, measured against the schematic. */
export type Issue =
  | { readonly kind: 'missing-device'; readonly device: number }
  | { readonly kind: 'wrong-type'; readonly device: number; readonly panel: string }
  | { readonly kind: 'unavailable'; readonly device: number }
  | { readonly kind: 'no-slot'; readonly element: number; readonly panel: string }
  | {
      readonly kind: 'wrong-delay';
      readonly device: number;
      readonly panel: string;
      readonly expectedS: number;
      readonly actualS: number;
    }
  | {
      readonly kind: 'wrong-mode';
      readonly device: number;
      readonly panel: string;
      readonly expected: TimerMode;
      readonly actual: TimerMode;
    }
  | { readonly kind: 'extra-device'; readonly panel: string }
  | ConnectionIssue
  | { readonly kind: 'workmanship'; readonly issue: WorkmanshipIssue }
  | { readonly kind: 'behaviour'; readonly failure: BehaviourFailure };

/**
 * The verdict: as drawn and working; as drawn and working but untidy; working but wired otherwise
 * than the schematic; not behaving like the schematic; or not checkable yet because devices are
 * missing or wrong.
 */
export type Verdict = 'correct' | 'untidy' | 'works-not-as-drawn' | 'does-not-work' | 'incomplete';

export interface CheckResult {
  readonly verdict: Verdict;
  readonly issues: readonly Issue[];
  /** Where each part of the schematic was found on the panel, by element. */
  readonly placements: readonly (Placement | null)[];
  /** Whether the behaviour test ran: it needs every device in place. */
  readonly tested: boolean;
}

const BLOCKING: readonly Issue['kind'][] = [
  'missing-device',
  'wrong-type',
  'unavailable',
  'no-slot',
];
const NOT_AS_DRAWN: readonly Issue['kind'][] = [
  'missing-join',
  'wrong-join',
  'wrong-delay',
  'wrong-mode',
];

/**
 * Checks a panel against the circuit of its schematic: the devices, by label; the wiring, net by
 * net; and, when every device is there, the behaviour, by operating both side by side.
 */
export function checkAssembly(circuit: Circuit, assembly: Assembly): CheckResult {
  const matches = matchDevices(circuit, assembly);
  const graph = buildNets(assembly, (device) => deviceDef(device.type).bridges ?? []);
  const placements = assign(circuit, matches, graph);
  const material = [
    ...deviceIssues(circuit, matches),
    ...slotIssues(circuit, matches, placements),
    ...extraDevices(matches, assembly),
  ];
  const connections = connectionIssues(circuit, placements, graph, assembly);
  const tested = !material.some((issue) => BLOCKING.includes(issue.kind));
  const failure = tested ? testBehaviour(circuit, placements, assembly) : null;
  const issues: Issue[] = [
    ...material,
    ...connections,
    ...(failure === null ? [] : [{ kind: 'behaviour' as const, failure }]),
  ];
  return { verdict: verdictOf(issues), issues, placements, tested };
}

function verdictOf(issues: readonly Issue[]): Verdict {
  if (issues.some((issue) => BLOCKING.includes(issue.kind))) {
    return 'incomplete';
  }
  if (issues.some((issue) => issue.kind === 'behaviour')) {
    return 'does-not-work';
  }
  return issues.some((issue) => NOT_AS_DRAWN.includes(issue.kind))
    ? 'works-not-as-drawn'
    : 'correct';
}

function deviceIssues(circuit: Circuit, matches: readonly DeviceMatch[]): Issue[] {
  return matches.flatMap((match, device): Issue[] => {
    const { panel, problem } = match;
    if (problem === 'unavailable' || problem === 'missing') {
      return [{ kind: problem === 'missing' ? 'missing-device' : 'unavailable', device }];
    }
    if (panel === null) {
      return [];
    }
    if (problem === 'wrong-type') {
      return [{ kind: 'wrong-type', device, panel: panel.id }];
    }
    return timerIssues(circuit.devices[device], device, panel);
  });
}

/** A timer relay set to another function or delay than the schematic's. */
function timerIssues(wanted: CircuitDevice | undefined, device: number, panel: Device): Issue[] {
  const timer = deviceDef(panel.type).timer;
  if (wanted === undefined || timer === undefined) {
    return [];
  }
  const issues: Issue[] = [];
  const expected = modeWanted(wanted);
  const actual = modeOf(timer, panel.settings);
  if (expected !== null && expected !== actual) {
    issues.push({ kind: 'wrong-mode', device, panel: panel.id, expected, actual });
  }
  const actualS = delayOf(timer, panel.settings);
  const expectedS = wanted.delayS;
  if (expectedS !== null && Math.abs(expectedS - actualS) > 1e-6) {
    issues.push({ kind: 'wrong-delay', device, panel: panel.id, expectedS, actualS });
  }
  return issues;
}

/** Parts whose device is on the panel but has no free slot for them. */
function slotIssues(
  circuit: Circuit,
  matches: readonly DeviceMatch[],
  placements: readonly (Placement | null)[],
): Issue[] {
  return circuit.elements.flatMap((element, index): Issue[] => {
    const match = matches[element.device];
    const panel = match?.problem === null ? match.panel : null;
    return panel !== null && placements[index] === null
      ? [{ kind: 'no-slot', element: index, panel: panel.id }]
      : [];
  });
}

/** Devices on the panel that no schematic device uses; terminal blocks and the mains feed do not count. */
function extraDevices(matches: readonly DeviceMatch[], assembly: Assembly): Issue[] {
  const used = new Set(matches.map((match) => match.panel?.id));
  return assembly.devices
    .filter(
      (device) =>
        !used.has(device.id) &&
        deviceDef(device.type).fixed !== true &&
        slotsOf(device.type).length > 0,
    )
    .map((device) => ({ kind: 'extra-device', panel: device.id }));
}
