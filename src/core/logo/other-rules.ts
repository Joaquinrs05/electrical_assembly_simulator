import { MATH_ERROR } from './math-rule';
import type { OtherKind } from './program';
import { next, param, pin, rose, word, type Rule, type Step } from './rule';

const BITS = 8;

/** The bits of a shift register after this cycle, the first in the lowest bit. */
function shifted(step: Step): number {
  if (pin(step, 3)) {
    return 0;
  }
  const bits = step.own.count;
  if (!rose(step, 1)) {
    return bits;
  }
  const entering = pin(step, 0) ? 1 : 0;
  return pin(step, 2)
    ? (bits >> 1) | (entering << (BITS - 1))
    : ((bits << 1) | entering) & (2 ** BITS - 1);
}

/** Whether the arithmetic block it watches has an error of those it looks for. */
function hasError(step: Step): boolean {
  const error = step.watched('source')?.count ?? MATH_ERROR.none;
  return (
    (error === MATH_ERROR.zeroDivision && param(step, 'zeroDivision') === 1) ||
    (error === MATH_ERROR.overflow && param(step, 'overflow') === 1)
  );
}

export const OTHER_RULES: Readonly<Record<OtherKind, Rule>> = {
  latch: (step) => next(step, { out: !pin(step, 1) && (pin(step, 0) || step.own.out) }),
  'pulse-relay': (step) => {
    const toggled = rose(step, 0) ? !step.own.out : step.own.out;
    return next(step, { out: !pin(step, 2) && (pin(step, 1) || toggled) });
  },
  message: (step) => {
    const kept = param(step, 'acknowledge') === 1 && step.own.out && !step.inputs.ok;
    return next(step, { out: pin(step, 0) || kept });
  },
  softkey: (step) => next(step, { out: pin(step, 0) && param(step, 'closed') === 1 }),
  /** `count` keeps its eight bits. */
  'shift-register': (step) => {
    const count = shifted(step);
    return next(step, { count, out: ((count >> (param(step, 'bit') - 1)) & 1) === 1 });
  },
  'math-error': (step) => {
    const kept = step.own.out && param(step, 'autoReset') === 0;
    return next(step, { out: !pin(step, 1) && (kept || (pin(step, 0) && hasError(step))) });
  },
  'float-to-int': (step) => {
    const value = step.bank.readFloat(param(step, 'byte')) / param(step, 'resolution');
    return next(step, { value: Number.isFinite(value) ? word(value) : 0 });
  },
  'int-to-float': (step) => {
    const value = step.levels[0] ?? 0;
    step.bank.writeFloat(param(step, 'byte'), value * param(step, 'resolution'));
    return next(step, { value });
  },
  'data-log': (step) => next(step, { out: pin(step, 0) }),
};
