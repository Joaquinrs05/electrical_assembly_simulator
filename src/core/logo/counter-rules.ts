import { MAX_COUNT } from './params';
import type { CounterKind } from './program';
import { next, param, pin, reached, rose, triggered, type Rule, type Step } from './rule';

const HOUR_S = 3600;

/** The count after this cycle: back to the start on R, one up or down on each rising edge of Cnt. */
function countAfter(step: Step, start: number): number {
  if (pin(step, 0)) {
    return start;
  }
  const current = step.own.last.length === 0 ? start : step.own.count;
  if (!rose(step, 1)) {
    return current;
  }
  return Math.min(MAX_COUNT, Math.max(0, current + (pin(step, 2) ? -1 : 1)));
}

/** On at On or more and off under Off; with On under Off, on only between them. */
function counterOutput(
  count: number,
  limits: { readonly on: number; readonly off: number; readonly was: boolean },
): boolean {
  if (limits.on >= limits.off) {
    if (count >= limits.on) {
      return true;
    }
    return count < limits.off ? false : limits.was;
  }
  return count >= limits.on && count < limits.off;
}

/**
 * The operating time OT and the time worked since the last maintenance, in seconds. They start
 * from the OT the user set, as if the counter had always run; R clears the second, Ral both.
 */
function hoursWorked(step: Step, interval: number): { total: number; worked: number } {
  const start = param(step, 'totalMin') * 60;
  const spent = pin(step, 1) && !rose(step, 1) ? step.dtS : 0;
  if (pin(step, 2)) {
    return { total: 0, worked: 0 };
  }
  const fresh = step.own.last.length === 0;
  const total = (fresh ? start : step.own.timeS) + spent;
  const before = fresh ? start % Math.max(1, interval) : step.own.count;
  return { total, worked: pin(step, 0) ? 0 : Math.min(interval, before + spent) };
}

export const COUNTER_RULES: Readonly<Record<CounterKind, Rule>> = {
  counter: (step) => {
    const count = countAfter(step, param(step, 'start'));
    const limits = { on: param(step, 'on'), off: param(step, 'off'), was: step.own.out };
    const out = !pin(step, 0) && counterOutput(count, limits);
    return next(step, { out, count, value: count });
  },
  /** `timeS` is the operating time OT; `count`, the seconds worked since the last maintenance. */
  hours: (step) => {
    const interval = param(step, 'intervalMin') * 60;
    const { total, worked } = hoursWorked(step, interval);
    const reset = pin(step, 0) || pin(step, 2);
    const held = pin(step, 1) || param(step, 'resetOnEnable') === 0;
    const out = reached(worked, interval) && held && !reset;
    return next(step, {
      out,
      timeS: total,
      count: worked,
      value: Math.floor(total / HOUR_S + 1e-9),
    });
  },
  /** `count` is the pulses of the gate time under way; `value`, those of the last one. */
  threshold: (step) => {
    const gate = Math.max(0.05, param(step, 'gateS'));
    const timeS = step.own.timeS + step.dtS;
    const count = step.own.count + (rose(step, 0) ? 1 : 0);
    if (!reached(timeS, gate)) {
      return next(step, { out: step.own.out, timeS, count, value: step.own.value });
    }
    const limits = {
      on: param(step, 'onFrequency'),
      off: param(step, 'offFrequency'),
      was: step.own.out,
    };
    const left = Math.max(0, timeS - Math.floor((timeS + 1e-9) / gate) * gate);
    return next(step, { out: triggered(count, limits), timeS: left, count: 0, value: count });
  },
};
