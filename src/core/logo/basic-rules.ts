import type { GateKind, IoKind } from './program';
import { clamp, next, param, pin, type Rule, type Step } from './rule';

const level = (step: Step): number => step.levels[0] ?? 0;
const numbered = (step: Step): number => param(step, 'number') - 1;

/** Inputs, outputs, flags, constants, and the network, which is the variable memory. */
export const IO_RULES: Readonly<Record<IoKind, Rule>> = {
  input: (step) => next(step, { out: step.inputs.digital[numbered(step)] ?? false }),
  cursor: (step) => next(step, { out: step.inputs.cursor[numbered(step)] ?? false }),
  'function-key': (step) => next(step, { out: step.inputs.functionKeys[numbered(step)] ?? false }),
  'shift-bit': (step) => {
    const bits = step.register(param(step, 'number'));
    return next(step, { out: ((bits >> (param(step, 'bit') - 1)) & 1) === 1 });
  },
  lo: (step) => next(step, { out: false }),
  hi: (step) => next(step, { out: true }),
  output: (step) => next(step, { out: pin(step, 0) }),
  open: (step) => next(step, {}),
  flag: (step) => next(step, { out: pin(step, 0) }),
  'analog-input': (step) => next(step, { value: step.inputs.analog[numbered(step)] ?? 0 }),
  'analog-output': (step) => next(step, { value: clamp(level(step), 0, 1000) }),
  'analog-flag': (step) => next(step, { value: level(step) }),
  'net-input': (step) =>
    next(step, { out: step.bank.readBit(param(step, 'byte'), param(step, 'vbit')) }),
  'net-analog-input': (step) => next(step, { value: step.bank.readWord(param(step, 'byte')) }),
  'net-output': (step) => {
    step.bank.writeBit(param(step, 'byte'), param(step, 'vbit'), { value: pin(step, 0) });
    return next(step, {});
  },
  'net-analog-output': (step) => {
    step.bank.writeWord(param(step, 'byte'), level(step));
    return next(step, {});
  },
};

/** Each pin, set or not; free pins are left out, so they count as 1 in an AND and 0 in an OR. */
function connected(step: Step): boolean[] {
  return step.pins.flatMap((value) => (value === null ? [] : [value]));
}

/** Whether every connected pin was 1 in the last cycle, if there was one. */
function wereAllOn(step: Step): boolean {
  return (
    step.own.last.length > 0 &&
    step.pins.every((value, index) => value === null || step.own.last[index])
  );
}

/** A pulse lasts one cycle: until time goes by or an input changes. */
function edge(step: Step, now: { readonly came: boolean }): boolean {
  const same = step.pins.every((value, index) => (value ?? false) === step.own.last[index]);
  return now.came || (step.dtS === 0 && same && step.own.out);
}

export const GATE_RULES: Readonly<Record<GateKind, Rule>> = {
  and: (step) => next(step, { out: connected(step).every(Boolean) }),
  'and-edge': (step) =>
    next(step, { out: edge(step, { came: connected(step).every(Boolean) && !wereAllOn(step) }) }),
  nand: (step) => next(step, { out: !connected(step).every(Boolean) }),
  'nand-edge': (step) =>
    next(step, { out: edge(step, { came: !connected(step).every(Boolean) && wereAllOn(step) }) }),
  or: (step) => next(step, { out: connected(step).some(Boolean) }),
  nor: (step) => next(step, { out: !connected(step).some(Boolean) }),
  xor: (step) => next(step, { out: pin(step, 0) !== pin(step, 1) }),
  not: (step) => next(step, { out: !pin(step, 0) }),
};
