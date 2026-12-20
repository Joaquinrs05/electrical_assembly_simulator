import type { AnalogKind } from './program';
import { math } from './math-rule';
import {
  clamp,
  next,
  param,
  pin,
  reached,
  rose,
  scaled,
  triggered,
  word,
  type Rule,
  type Step,
} from './rule';

function levels(step: Step) {
  return { on: param(step, 'onLevel'), off: param(step, 'offLevel'), was: step.own.out };
}

/** How long the ramp holds its start and stop level. */
const RAMP_HOLD_S = 0.1;
/** What the ramp is doing: stopped, holding the start level, moving, holding to stop, or stopped until En and St go. */
const RAMP = { idle: 0, starting: 1, moving: 2, stopping: 3, stopped: 4 } as const;

function toward(from: number, to: number, change: number): number {
  return from < to ? Math.min(to, from + change) : Math.max(to, from - change);
}

interface RampState {
  readonly level: number;
  readonly count: number;
  readonly timeS: number;
}

/** The ramp's level and phase after this cycle. `timeS` counts the holds. */
function rampState(step: Step): RampState {
  const floor = param(step, 'startStop') + param(step, 'offset');
  const timeS = step.own.timeS + step.dtS;
  const phase = step.own.count;
  switch (phase) {
    case RAMP.idle:
      return { level: floor, count: RAMP.starting, timeS: 0 };
    case RAMP.starting:
      return reached(timeS, RAMP_HOLD_S)
        ? moved(step, floor, Math.max(0, timeS - RAMP_HOLD_S))
        : { level: floor, count: phase, timeS };
    case RAMP.moving:
      return moved(step, floor, step.dtS);
    case RAMP.stopping:
      return { level: floor, count: reached(timeS, RAMP_HOLD_S) ? RAMP.stopped : phase, timeS };
    default:
      return { level: floor, count: RAMP.stopped, timeS: 0 };
  }
}

/** The ramp after moving for some seconds to its level, or back to the stop level with St. */
function moved(step: Step, floor: number, seconds: number): RampState {
  const stopping = pin(step, 2);
  const wanted = param(step, pin(step, 1) ? 'level2' : 'level1');
  const target = stopping ? floor : Math.min(wanted, param(step, 'maxLevel'));
  const [from = floor] = step.own.store;
  const level = toward(from, target, param(step, 'rate') * seconds);
  return { level, count: stopping && level === floor ? RAMP.stopping : RAMP.moving, timeS: 0 };
}

const ramp: Rule = (step) => {
  if (!pin(step, 0)) {
    return next(step, {});
  }
  const { level, count, timeS } = rampState(step);
  const share = (level - param(step, 'offset')) / param(step, 'rampGain');
  const value = count === RAMP.stopped ? 0 : clamp(Math.round(share), 0, 32_767);
  return next(step, { value, count, timeS, store: [level] });
};

const PI_SAMPLE_S = 0.5;
/** At this integral time, 99:59, the controller has no integral part. */
const NO_INTEGRAL_S = 99 * 60 + 59;
/** The longest time it works out in one go, so a long wait does not take for ever. */
const MAX_SAMPLES = 20_000;

/** `store` keeps the integral sum, which starts at Mq; it grows every 500 ms, as in the LOGO. */
const pi: Rule = (step) => {
  if (pin(step, 1)) {
    return next(step, {});
  }
  if (!pin(step, 0)) {
    return next(step, { value: clamp(param(step, 'manual'), 0, 1000) });
  }
  const error = (param(step, 'setPoint') - scaled(step, 2)) * param(step, 'direction');
  const [kc, integralS] = [param(step, 'kc'), param(step, 'integralS')];
  const [kept = param(step, 'manual')] = step.own.store;
  const timeS = step.own.store.length === 0 ? 0 : step.own.timeS + step.dtS;
  const samples = Math.min(MAX_SAMPLES, Math.floor((timeS + 1e-9) / PI_SAMPLE_S));
  const change = integralS >= NO_INTEGRAL_S ? 0 : ((kc || 1) * error * PI_SAMPLE_S) / integralS;
  const sum = clamp(kept + change * samples, 0, 1000);
  return next(step, {
    value: clamp(Math.round(kc * error + sum), 0, 1000),
    timeS: Math.max(0, timeS - samples * PI_SAMPLE_S),
    store: [sum],
  });
};

const pwm: Rule = (step) => {
  const period = param(step, 'periodS');
  if (!pin(step, 0) || period === 0) {
    return next(step, {});
  }
  const ran = rose(step, 0) ? step.dtS : step.own.timeS + step.dtS;
  const timeS = Math.max(0, ran - Math.floor((ran + 1e-9) / period) * period);
  const [min, max] = [param(step, 'rangeMin'), param(step, 'rangeMax')];
  const share = max > min ? clamp((scaled(step, 1) - min) / (max - min), 0, 1) : 0;
  return next(step, { out: share > 0 && !(share < 1 && reached(timeS, share * period)), timeS });
};

/** `store` keeps the last samples, one for each cycle in which time went by. */
const filter: Rule = (step) => {
  const now = step.levels[0] ?? 0;
  const kept =
    step.dtS > 0 || step.own.store.length === 0 ? [...step.own.store, now] : step.own.store;
  const store = kept.slice(-param(step, 'samples'));
  return next(step, {
    value: word(store.reduce((sum, value) => sum + value, 0) / store.length),
    store,
  });
};

/** `store` keeps the minimum and the maximum. */
const minMax: Rule = (step) => {
  if (!pin(step, 0)) {
    const { value, store } = step.own;
    return next(step, param(step, 'resetExtremes') === 1 ? {} : { value, store });
  }
  const now = step.levels[2] ?? 0;
  const [min = now, max = now] = step.own.store;
  const store = [Math.min(min, now), Math.max(max, now)] as const;
  const mode = param(step, 'mode');
  const high = mode === 1 || (mode === 2 && pin(step, 1));
  return next(step, { value: mode === 3 ? now : store[high ? 1 : 0], store });
};

/** `count` is the samples taken and `store` their sum; `timeS` runs to the next one. */
const average: Rule = (step) => {
  if (pin(step, 1)) {
    return next(step, {});
  }
  const { own } = step;
  if (!pin(step, 0)) {
    return next(step, { value: own.value });
  }
  const now = step.levels[2] ?? 0;
  const [sum = 0] = own.store;
  const wanted = param(step, 'sampleCount');
  const everyS = param(step, 'averageS') / wanted;
  const timeS = own.timeS + (rose(step, 0) ? 0 : step.dtS);
  const taken = Math.floor((timeS + 1e-9) / everyS);
  const left = Math.max(0, timeS - taken * everyS);
  const total = own.count + taken;
  if (total < wanted) {
    return next(step, { value: own.value, timeS: left, count: total, store: [sum + taken * now] });
  }
  const full = sum + (wanted - own.count) * now;
  return next(step, { value: word(full / wanted), timeS: left });
};

export const ANALOG_RULES: Readonly<Record<AnalogKind, Rule>> = {
  math,
  comparator: (step) => {
    const value = scaled(step, 0) - scaled(step, 1);
    return next(step, { out: triggered(value, levels(step)), value });
  },
  'analog-threshold': (step) => {
    const value = scaled(step, 0);
    return next(step, { out: triggered(value, levels(step)), value });
  },
  amplifier: (step) => next(step, { value: word(scaled(step, 0)) }),
  /** `store` keeps Aen, the value of Ax when En came. */
  watchdog: (step) => {
    if (!pin(step, 0)) {
      return next(step, {});
    }
    const now = scaled(step, 1);
    const [kept = now] = rose(step, 0) ? [now] : step.own.store;
    const out = now > kept + param(step, 'above') || now < kept - param(step, 'below');
    return next(step, { out, value: now, store: [kept] });
  },
  'analog-difference': (step) => {
    const [value, on] = [scaled(step, 0), param(step, 'onLevel')];
    const limits = { on, off: on + param(step, 'delta'), was: step.own.out };
    return next(step, { out: triggered(value, limits), value });
  },
  mux: (step) => {
    const chosen = 1 + (pin(step, 1) ? 2 : 0) + (pin(step, 2) ? 1 : 0);
    return next(step, {
      value: pin(step, 0) ? word(param(step, `v${String(chosen)}`)) : 0,
    });
  },
  ramp,
  pi,
  pwm,
  filter,
  'min-max': minMax,
  average,
};
