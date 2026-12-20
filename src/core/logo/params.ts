/** How a parameter is written and what values it takes. */
export type ParamKind =
  | 'integer'
  | 'decimal'
  /** Seconds. */
  | 'time'
  /** 0 or 1. */
  | 'switch'
  /** One of a few numbers. */
  | 'choice'
  /** Days of the week, a bit each, Monday first. */
  | 'days'
  /** Minutes after midnight, or −1 for none. */
  | 'clock'
  /** A date as the number yyyymmdd. */
  | 'date';

export interface ParamRule {
  readonly kind: ParamKind;
  readonly min: number;
  readonly max: number;
  readonly options?: readonly number[];
  /** Whether it can take the actual value of another block, as «Referencia» does in LOGO!Soft. */
  readonly ref?: boolean;
}

/** The longest time a timer block can be set to, in seconds: 99:59 h. */
export const MAX_TIME_S = 99 * 3600 + 59 * 60;
/** The highest a counter can count to. */
export const MAX_COUNT = 999_999;
/** What an analog value can be inside the LOGO. */
export const ANALOG_LIMIT = { min: -32_768, max: 32_767 } as const;
/** The last byte of the variable memory. */
export const MAX_BYTE = 850;

const integer = (min: number, max: number): ParamRule => ({ kind: 'integer', min, max });
const decimal = (min: number, max: number): ParamRule => ({ kind: 'decimal', min, max });
const analog = (min: number, max: number): ParamRule => ({ kind: 'integer', min, max, ref: true });
const choice = (...options: number[]): ParamRule => ({
  kind: 'choice',
  min: Math.min(...options),
  max: Math.max(...options),
  options,
});
const TIME: ParamRule = { kind: 'time', min: 0, max: MAX_TIME_S, ref: true };
const SWITCH: ParamRule = { kind: 'switch', min: 0, max: 1 };
const COUNT = analog(0, MAX_COUNT);
const LEVEL = analog(-20_000, 20_000);
const WORD = analog(ANALOG_LIMIT.min, ANALOG_LIMIT.max);
const DAYS: ParamRule = { kind: 'days', min: 0, max: 127 };
const CLOCK: ParamRule = { kind: 'clock', min: -1, max: 24 * 60 - 1 };
const DATE: ParamRule = { kind: 'date', min: 20_000_101, max: 20_991_231 };
const OPERATOR = choice(0, 1, 2, 3);
const PRIORITY = choice(3, 2, 1);

/** Every parameter a block can have, but the number of inputs, outputs and flags. */
export const PARAM_RULES: Readonly<Record<string, ParamRule>> = {
  bit: integer(1, 8),
  byte: integer(0, MAX_BYTE),
  vbit: integer(0, 7),
  delayS: TIME,
  onS: TIME,
  offS: TIME,
  permanentS: TIME,
  warnS: TIME,
  warnOffS: TIME,
  pulses: integer(1, 9),
  days1: DAYS,
  on1: CLOCK,
  off1: CLOCK,
  days2: DAYS,
  on2: CLOCK,
  off2: CLOCK,
  days3: DAYS,
  on3: CLOCK,
  off3: CLOCK,
  pulse: SWITCH,
  onDate: DATE,
  offDate: DATE,
  yearly: SWITCH,
  monthly: SWITCH,
  longitude: decimal(-180, 180),
  latitude: decimal(-90, 90),
  zone: integer(-11, 12),
  sunriseMin: integer(-59, 59),
  sunsetMin: integer(-59, 59),
  base: choice(0, 1, 2, 3),
  on: COUNT,
  off: COUNT,
  start: COUNT,
  intervalMin: integer(0, 9999 * 60 + 59),
  totalMin: integer(0, 99_999 * 60 + 59),
  resetOnEnable: SWITCH,
  onFrequency: analog(0, 9999),
  offFrequency: analog(0, 9999),
  gateS: { kind: 'time', min: 0.05, max: 99.99, ref: true },
  v1: WORD,
  v2: WORD,
  v3: WORD,
  v4: WORD,
  op1: OPERATOR,
  op2: OPERATOR,
  op3: OPERATOR,
  priority1: PRIORITY,
  priority2: PRIORITY,
  priority3: PRIORITY,
  hold: SWITCH,
  gain: decimal(-10, 10),
  rampGain: decimal(0.01, 10),
  offset: integer(-10_000, 10_000),
  onLevel: LEVEL,
  offLevel: LEVEL,
  delta: LEVEL,
  above: analog(0, 20_000),
  below: analog(0, 20_000),
  point: integer(0, 3),
  level1: analog(-10_000, 20_000),
  level2: analog(-10_000, 20_000),
  maxLevel: integer(-10_000, 20_000),
  startStop: integer(0, 20_000),
  rate: integer(1, 10_000),
  setPoint: analog(-10_000, 20_000),
  manual: analog(0, 1000),
  kc: decimal(0, 99.99),
  integralS: { kind: 'time', min: 1, max: 99 * 60 + 59 },
  direction: choice(1, -1),
  rangeMin: integer(-20_000, 20_000),
  rangeMax: integer(-20_000, 20_000),
  periodS: TIME,
  samples: choice(8, 16, 32, 64, 128, 256),
  mode: choice(0, 1, 2, 3),
  resetExtremes: SWITCH,
  averageS: { kind: 'time', min: 1, max: 365 * 86_400 },
  sampleCount: integer(1, 32_767),
  messagePriority: integer(0, 127),
  acknowledge: SWITCH,
  closed: SWITCH,
  zeroDivision: SWITCH,
  overflow: SWITCH,
  autoReset: SWITCH,
  resolution: decimal(0.001, 1000),
};

/** Whether a value can be given to a parameter. */
export function fitsRule(rule: ParamRule, value: number): boolean {
  if (!Number.isFinite(value) || value < rule.min || value > rule.max) {
    return false;
  }
  if (rule.options !== undefined) {
    return rule.options.includes(value);
  }
  if (rule.kind === 'date') {
    return isDate(value);
  }
  return rule.kind === 'time' || rule.kind === 'decimal' || Number.isInteger(value);
}

function isDate(value: number): boolean {
  const [month, day] = [Math.floor(value / 100) % 100, value % 100];
  return Number.isInteger(value) && month >= 1 && month <= 12 && day >= 1 && day <= 31;
}
