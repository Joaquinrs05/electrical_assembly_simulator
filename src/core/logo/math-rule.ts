import { ANALOG_LIMIT } from './params';
import { next, param, pin, word, type Rule, type Step } from './rule';

/** What went wrong in an arithmetic block, kept in its `count` for the error detector to read. */
export const MATH_ERROR = { none: 0, zeroDivision: 1, overflow: 2 } as const;

const OPERATIONS: readonly ((a: number, b: number) => number)[] = [
  (a, b) => a + b,
  (a, b) => a - b,
  (a, b) => a * b,
  (a, b) => a / b,
];
const DIVIDE = 3;

interface Operator {
  readonly operator: number;
  readonly priority: number;
}

/** Where the operator of highest priority is; the first of them if there are several. */
function strongest(operators: readonly Operator[]): number {
  const highest = Math.max(...operators.map((item) => item.priority));
  return operators.findIndex((item) => item.priority === highest);
}

/** Works V1 op V2 op V3 op V4 out, the operator of highest priority first; `null` divides by 0. */
function calculate(step: Step): number | null {
  const values = ['v1', 'v2', 'v3', 'v4'].map((key) => word(param(step, key)));
  const operators = ['1', '2', '3'].map((at): Operator => ({
    operator: param(step, `op${at}`),
    priority: param(step, `priority${at}`),
  }));
  while (operators.length > 0) {
    const at = strongest(operators);
    const [{ operator } = { operator: 0 }] = operators.splice(at, 1);
    const [a = 0, b = 0] = values.slice(at, at + 2);
    if (operator === DIVIDE && b === 0) {
      return null;
    }
    values.splice(at, 2, OPERATIONS[operator]?.(a, b) ?? 0);
  }
  return Math.round(values[0] ?? 0);
}

export const math: Rule = (step) => {
  if (!pin(step, 0)) {
    return next(step, { value: param(step, 'hold') === 1 ? step.own.value : 0 });
  }
  const result = calculate(step);
  if (result === null) {
    return next(step, { value: ANALOG_LIMIT.max, count: MATH_ERROR.zeroDivision });
  }
  const value = word(result);
  return next(step, { value, count: value === result ? MATH_ERROR.none : MATH_ERROR.overflow });
};
