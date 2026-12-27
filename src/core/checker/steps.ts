/** A button or sensor the test operates. */
export interface TestInput {
  readonly element: number;
  readonly device: string;
  readonly actuator: string;
  /** A push button acts while held; a sensor or an emergency stop changes on each press. */
  readonly momentary: boolean;
}

/** One step of the behaviour test: operate a button or sensor of the schematic, or wait. */
export type TestStep =
  | {
      readonly kind: 'press' | 'release';
      /** The schematic part operated. */
      readonly element: number;
      readonly device: string;
      readonly actuator: string;
    }
  | { readonly kind: 'wait'; readonly seconds: number };

const RANDOM_STEPS = 40;
const MAX_PAIRS = 30;
const SEED = 20261206;

function operate(kind: 'press' | 'release', input: TestInput): TestStep {
  return { kind, element: input.element, device: input.device, actuator: input.actuator };
}

/** At most `count` items, taken evenly from the whole list. */
function spread<T>(items: readonly T[], count: number): T[] {
  const step = items.length / count;
  return step <= 1
    ? [...items]
    : items.filter((_, i) => Math.floor(i / step) !== Math.floor((i - 1) / step));
}

/** Press and let go of a push button; press a sensor once, which switches it. */
function use(input: TestInput): TestStep[] {
  return input.momentary
    ? [operate('press', input), operate('release', input)]
    : [operate('press', input)];
}

/**
 * The steps of the behaviour test: each input on its own, then pairs of inputs one after the
 * other, then a fixed pseudo-random sequence that also holds buttons down while waiting. Waits
 * last longer than the longest timer, or half the shortest one, and only happen if there are timers.
 */
export function testSteps(inputs: readonly TestInput[], delays: readonly number[]): TestStep[] {
  const long = delays.length === 0 ? 0 : Math.max(...delays) + 0.5;
  const short = delays.length === 0 ? 0 : Math.min(...delays) / 2;
  const waitLong: TestStep[] = long > 0 ? [{ kind: 'wait', seconds: long }] : [];
  const singles = inputs.flatMap((input) => [
    ...use(input),
    ...waitLong,
    ...(input.momentary ? [] : [...use(input), ...waitLong]),
  ]);
  const ordered = inputs.flatMap((a) => inputs.filter((b) => b !== a).map((b) => [a, b] as const));
  const pairs = spread(ordered, MAX_PAIRS).flatMap(([a, b]) => [...use(a), ...use(b), ...waitLong]);
  const waits: TestStep[] =
    long > 0
      ? [
          { kind: 'wait', seconds: long },
          { kind: 'wait', seconds: short },
        ]
      : [];
  return [...singles, ...pairs, ...shuffled(inputs, waits)];
}

/** A fixed pseudo-random run of presses, releases and waits, the same every time. */
function shuffled(inputs: readonly TestInput[], waits: readonly TestStep[]): TestStep[] {
  const choices = [
    ...inputs.flatMap((input) => [operate('press', input), operate('release', input)]),
    ...waits,
  ];
  const steps: TestStep[] = [];
  let seed = SEED;
  for (let index = 0; index < RANDOM_STEPS && choices.length > 0; index++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const choice = choices[seed % choices.length];
    if (choice !== undefined) {
      steps.push(choice);
    }
  }
  return steps;
}
