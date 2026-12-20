import type { TimerKind } from './program';
import { fell, next, param, pin, reached, rose, type Rule, type Step } from './rule';

/** A timer's state: its time is also the actual value other blocks can take, in whole seconds. */
function timed(step: Step, timeS: number, rest: Parameters<typeof next>[1]) {
  return next(step, { timeS, value: Math.floor(timeS + 1e-9), ...rest });
}

/** Whether the light is off for a moment, `warnS` before the time is up, as a warning. */
function warning(step: Step, timeS: number): boolean {
  const from = param(step, 'delayS') - param(step, 'warnS');
  return (
    param(step, 'warnS') > 0 &&
    reached(timeS, from) &&
    !reached(timeS, from + param(step, 'warnOffS'))
  );
}

/** A number from 0 to 1 and the seed for the next one: a fixed sequence, so tests can repeat it. */
function random(seed: number): { readonly seed: number; readonly share: number } {
  const following = (seed * 48_271) % 2_147_483_647;
  return { seed: following, share: following / 2_147_483_647 };
}

/** A seed of its own for each block, from its id. */
function seedOf(id: string): number {
  return Array.from(id).reduce(
    (sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 2_147_483_647,
    7,
  );
}

const BASES_S = [0.01, 1, 60, 3600];
/** What a timer that keeps its state in `count` is doing. */
const IDLE = 0;
const RUNNING = 1;
const PERMANENT = 2;

type Timers = Exclude<TimerKind, 'weekly' | 'yearly' | 'astro'>;

export const TIMER_RULES: Readonly<Record<Timers, Rule>> = {
  'on-delay': (step) => {
    const trigger = pin(step, 0);
    const timeS = trigger && !rose(step, 0) ? step.own.timeS + step.dtS : 0;
    return timed(step, timeS, { out: trigger && reached(timeS, param(step, 'delayS')) });
  },
  'off-delay': (step) => {
    const trigger = pin(step, 0);
    const timeS = trigger || !step.own.out ? 0 : step.own.timeS + step.dtS;
    const waiting = step.own.out && !reached(timeS, param(step, 'delayS'));
    const out = !pin(step, 1) && (trigger || waiting);
    return timed(step, out ? timeS : 0, { out });
  },
  'on-off-delay': (step) => {
    const trigger = pin(step, 0);
    const changing = trigger !== step.own.out;
    const edge = rose(step, 0) || fell(step, 0);
    const timeS = changing && !edge ? step.own.timeS + step.dtS : 0;
    const done = changing && reached(timeS, param(step, trigger ? 'onS' : 'offS'));
    const out = done ? trigger : step.own.out;
    return timed(step, out === trigger ? 0 : timeS, { out });
  },
  'retentive-on-delay': (step) => {
    if (pin(step, 1)) {
      return next(step, {});
    }
    const running = step.own.count === RUNNING;
    const timeS = running ? step.own.timeS + step.dtS : 0;
    const count = running || rose(step, 0) ? RUNNING : IDLE;
    return timed(step, timeS, {
      count,
      out: count === RUNNING && reached(timeS, param(step, 'delayS')),
    });
  },
  wiping: (step) => {
    const trigger = pin(step, 0);
    const running = trigger && (rose(step, 0) || step.own.out);
    const timeS = running && !rose(step, 0) ? step.own.timeS + step.dtS : 0;
    return timed(step, timeS, { out: running && !reached(timeS, param(step, 'delayS')) });
  },
  'edge-wiping': (step) => {
    const start = rose(step, 0);
    if (pin(step, 1) || (!start && step.own.count === IDLE)) {
      return next(step, {});
    }
    const timeS = start ? 0 : step.own.timeS + step.dtS;
    const [low, cycle] = [param(step, 'offS'), param(step, 'offS') + param(step, 'onS')];
    const round = cycle === 0 ? 0 : Math.floor((timeS + 1e-9) / cycle);
    if (cycle === 0 || round >= param(step, 'pulses')) {
      return next(step, {});
    }
    return timed(step, timeS, { count: RUNNING, out: reached(timeS - round * cycle, low) });
  },
  'pulse-generator': (step) => {
    const cycle = param(step, 'onS') + param(step, 'offS');
    if (!pin(step, 0) || cycle === 0) {
      return next(step, {});
    }
    const ran = rose(step, 0) ? 0 : step.own.timeS + step.dtS;
    const timeS = Math.max(0, ran - Math.floor((ran + 1e-9) / cycle) * cycle);
    return timed(step, timeS, { out: !reached(timeS, param(step, 'onS')) !== pin(step, 1) });
  },
  random: (step) => {
    const enabled = pin(step, 0);
    const [seed = seedOf(step.block.id), limit = 0] = step.own.store;
    if (rose(step, 0) || fell(step, 0)) {
      const drawn = random(seed);
      const limitS = drawn.share * param(step, enabled ? 'onS' : 'offS');
      return next(step, { out: step.own.out, store: [drawn.seed, limitS] });
    }
    const timeS = step.own.out === enabled ? 0 : step.own.timeS + step.dtS;
    const out = step.own.out !== enabled && reached(timeS, limit) ? enabled : step.own.out;
    return next(step, { out, timeS: out === enabled ? 0 : timeS, store: [seed, limit] });
  },
  'stair-light': (step) => {
    if (pin(step, 0)) {
      return next(step, { out: true, count: RUNNING });
    }
    const timeS = fell(step, 0) ? 0 : step.own.timeS + step.dtS;
    if (step.own.count === IDLE || reached(timeS, param(step, 'delayS'))) {
      return next(step, {});
    }
    return timed(step, timeS, { count: RUNNING, out: !warning(step, timeS) });
  },
  'dual-switch': (step) => {
    const was = step.own.count;
    if (pin(step, 1) || (rose(step, 0) && was !== IDLE)) {
      return next(step, {});
    }
    if (rose(step, 0)) {
      return next(step, { out: true, count: RUNNING });
    }
    if (was !== RUNNING) {
      return next(step, { out: was === PERMANENT, count: was });
    }
    const timeS = fell(step, 0) ? 0 : step.own.timeS + step.dtS;
    if (pin(step, 0)) {
      const permanent = reached(timeS, param(step, 'permanentS'));
      return timed(step, timeS, { out: true, count: permanent ? PERMANENT : RUNNING });
    }
    return reached(timeS, param(step, 'delayS'))
      ? next(step, {})
      : timed(step, timeS, { count: RUNNING, out: !warning(step, timeS) });
  },
  stopwatch: (step) => {
    if (pin(step, 2)) {
      return next(step, {});
    }
    const counting = pin(step, 0) && !rose(step, 0);
    const timeS = step.own.timeS + (counting ? step.dtS : 0);
    const elapsed = Math.floor(timeS / (BASES_S[param(step, 'base')] ?? 1) + 1e-6);
    return next(step, { timeS, value: pin(step, 1) ? step.own.value : elapsed });
  },
};
