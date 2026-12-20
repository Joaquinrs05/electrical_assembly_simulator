import type {
  AnalogKind,
  BlockKind,
  CounterKind,
  GateKind,
  IoKind,
  OtherKind,
  TimerKind,
} from './program';

/** What a block gives: a bit, an analog value, or nothing. */
export type BlockOutput = 'digital' | 'analog' | 'none';

/** What each kind of block is like. */
export interface BlockSpec {
  /** The names of its input pins, as LOGO!Soft names them. */
  readonly pins: readonly string[];
  /** Which of those pins take an analog value. */
  readonly analog: readonly string[];
  readonly out: BlockOutput;
  /** Its parameters, with their defaults. */
  readonly params: Readonly<Record<string, number>>;
  /** What it watches in other blocks, which has no value of its own. */
  readonly watches: readonly string[];
  /** Whether other blocks' parameters can take its actual value: its time, count or analog value. */
  readonly measures: boolean;
  /** The text it starts with, if it has one. */
  readonly text?: string;
}

type Details = Partial<Omit<BlockSpec, 'pins' | 'params'>>;

const spec = (
  pins: readonly string[],
  params: Readonly<Record<string, number>> = {},
  details: Details = {},
): BlockSpec => ({
  analog: [],
  out: 'digital',
  watches: [],
  measures: details.out === 'analog',
  ...details,
  pins,
  params,
});

const FOUR = ['1', '2', '3', '4'];
const ANALOG: Details = { out: 'analog' };
const TIMED: Details = { measures: true };
const SCALE = { gain: 1, offset: 0, point: 0 };

const IO: Readonly<Record<IoKind, BlockSpec>> = {
  input: spec([], { number: 1 }),
  cursor: spec([], { number: 1 }),
  'function-key': spec([], { number: 1 }),
  'shift-bit': spec([], { number: 1, bit: 1 }),
  lo: spec([]),
  hi: spec([]),
  output: spec(['1'], { number: 1 }),
  open: spec(['1'], { number: 1 }, { out: 'none' }),
  flag: spec(['1'], { number: 1 }),
  'analog-input': spec([], { number: 1 }, ANALOG),
  'analog-output': spec(['1'], { number: 1 }, { ...ANALOG, analog: ['1'] }),
  'analog-flag': spec(['1'], { number: 1 }, { ...ANALOG, analog: ['1'] }),
  'net-input': spec([], { number: 1, byte: 0, vbit: 0 }),
  'net-analog-input': spec([], { number: 1, byte: 0 }, ANALOG),
  'net-output': spec(['1'], { number: 1, byte: 0, vbit: 0 }, { out: 'none' }),
  'net-analog-output': spec(['1'], { number: 1, byte: 0 }, { out: 'none', analog: ['1'] }),
};

const GATES: Readonly<Record<GateKind, BlockSpec>> = {
  and: spec(FOUR),
  'and-edge': spec(FOUR),
  nand: spec(FOUR),
  'nand-edge': spec(FOUR),
  or: spec(FOUR),
  nor: spec(FOUR),
  xor: spec(['1', '2']),
  not: spec(['1']),
};

const TIMERS: Readonly<Record<TimerKind, BlockSpec>> = {
  'on-delay': spec(['Trg'], { delayS: 3 }, TIMED),
  'off-delay': spec(['Trg', 'R'], { delayS: 3 }, TIMED),
  'on-off-delay': spec(['Trg'], { onS: 3, offS: 3 }, TIMED),
  'retentive-on-delay': spec(['Trg', 'R'], { delayS: 3 }, TIMED),
  wiping: spec(['Trg'], { delayS: 3 }, TIMED),
  'edge-wiping': spec(['Trg', 'R'], { offS: 0, onS: 3, pulses: 1 }, TIMED),
  'pulse-generator': spec(['En', 'Inv'], { onS: 1, offS: 1 }, TIMED),
  random: spec(['En'], { onS: 3, offS: 3 }),
  'stair-light': spec(['Trg'], { delayS: 15, warnS: 15, warnOffS: 1 }, TIMED),
  'dual-switch': spec(['Trg', 'R'], { delayS: 3, permanentS: 2, warnS: 0, warnOffS: 0 }, TIMED),
  weekly: spec([], {
    days1: 0,
    on1: -1,
    off1: -1,
    days2: 0,
    on2: -1,
    off2: -1,
    days3: 0,
    on3: -1,
    off3: -1,
    pulse: 0,
  }),
  yearly: spec([], { onDate: 20_000_101, offDate: 20_990_101, yearly: 1, monthly: 0, pulse: 0 }),
  astro: spec([], { longitude: 0, latitude: 0, zone: 0, sunriseMin: 0, sunsetMin: 0 }),
  stopwatch: spec(['En', 'Lap', 'R'], { base: 2 }, ANALOG),
};

const COUNTERS: Readonly<Record<CounterKind, BlockSpec>> = {
  counter: spec(['R', 'Cnt', 'Dir'], { on: 10, off: 10, start: 0 }, { measures: true }),
  hours: spec(
    ['R', 'En', 'Ral'],
    { intervalMin: 0, totalMin: 0, resetOnEnable: 1 },
    { measures: true },
  ),
  threshold: spec(['Fre'], { onFrequency: 0, offFrequency: 0, gateS: 1 }, { measures: true }),
};

const ON_OFF = { onLevel: 0, offLevel: 0 };
const VALUES = { v1: 0, v2: 0, v3: 0, v4: 0 };

const ANALOGS: Readonly<Record<AnalogKind, BlockSpec>> = {
  math: spec(
    ['En'],
    {
      ...VALUES,
      op1: 0,
      op2: 0,
      op3: 0,
      priority1: 3,
      priority2: 2,
      priority3: 1,
      hold: 0,
      point: 0,
    },
    ANALOG,
  ),
  comparator: spec(['Ax', 'Ay'], { ...ON_OFF, ...SCALE }, { analog: ['Ax', 'Ay'], measures: true }),
  'analog-threshold': spec(['Ax'], { ...SCALE, ...ON_OFF }, { analog: ['Ax'], measures: true }),
  amplifier: spec(['Ax'], SCALE, { ...ANALOG, analog: ['Ax'] }),
  watchdog: spec(['En', 'Ax'], { above: 0, below: 0, ...SCALE }, { analog: ['Ax'] }),
  'analog-difference': spec(['Ax'], { ...SCALE, onLevel: 0, delta: 0 }, { analog: ['Ax'] }),
  mux: spec(['En', 'S1', 'S2'], { ...VALUES, point: 0 }, ANALOG),
  ramp: spec(
    ['En', 'Sel', 'St'],
    {
      rampGain: 1,
      offset: 0,
      point: 0,
      rate: 10,
      maxLevel: 1000,
      startStop: 0,
      level1: 0,
      level2: 0,
    },
    ANALOG,
  ),
  pi: spec(
    ['A/M', 'R', 'PV'],
    { ...SCALE, setPoint: 0, manual: 0, kc: 0.5, integralS: 30, direction: 1 },
    { ...ANALOG, analog: ['PV'] },
  ),
  pwm: spec(
    ['En', 'Ax'],
    { rangeMax: 1000, rangeMin: 0, periodS: 3, ...SCALE },
    { analog: ['Ax'] },
  ),
  filter: spec(['Ax'], { samples: 64 }, { ...ANALOG, analog: ['Ax'] }),
  'min-max': spec(['En', 'S1', 'Ax'], { mode: 0, resetExtremes: 0 }, { ...ANALOG, analog: ['Ax'] }),
  average: spec(
    ['En', 'R', 'Ax'],
    { averageS: 86_400, sampleCount: 1 },
    { ...ANALOG, analog: ['Ax'] },
  ),
};

const OTHERS: Readonly<Record<OtherKind, BlockSpec>> = {
  latch: spec(['S', 'R']),
  'pulse-relay': spec(['Trg', 'S', 'R']),
  message: spec(['En'], { messagePriority: 0, acknowledge: 0 }, { text: 'Texto' }),
  softkey: spec(['En'], { closed: 0 }),
  'shift-register': spec(['In', 'Trg', 'Dir', 'R'], { number: 1, bit: 1 }),
  'math-error': spec(
    ['En', 'R'],
    { zeroDivision: 1, overflow: 1, autoReset: 0 },
    { watches: ['source'] },
  ),
  'float-to-int': spec([], { byte: 0, resolution: 0.1 }, ANALOG),
  'int-to-float': spec(['Ax'], { byte: 0, resolution: 0.1 }, { ...ANALOG, analog: ['Ax'] }),
  'data-log': spec(
    ['En'],
    { number: 1 },
    { out: 'none', watches: ['log1', 'log2', 'log3', 'log4'] },
  ),
};

/**
 * Every kind of block of LOGO!Soft Comfort V8.3, with its pins and its defaults. The times that
 * LOGO!Soft leaves at 00:00 start at a few seconds here, so a new block already does something.
 */
export const BLOCK_SPECS: Readonly<Record<BlockKind, BlockSpec>> = {
  ...IO,
  ...GATES,
  ...TIMERS,
  ...COUNTERS,
  ...ANALOGS,
  ...OTHERS,
};

/** Whether an input pin takes an analog value. */
export function isAnalogPin(kind: BlockKind, pin: number): boolean {
  const { pins, analog } = BLOCK_SPECS[kind];
  return analog.includes(pins[pin] ?? '');
}
