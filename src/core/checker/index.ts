/** Checks a panel against the circuit of its schematic. */
export { checkAssembly, type CheckResult, type Issue, type Verdict } from './checker';
export { type BehaviourFailure, type Difference, type TestStep } from './behaviour';
export { terminalsByNet, type ConnectionIssue } from './connections';
export { matchDevices, type DeviceMatch, type MatchProblem } from './matching';
export { type Placement } from './placements';
export { reviewAssembly } from './review';
export { slotsOf, type Slot, type SlotKind } from './slots';
