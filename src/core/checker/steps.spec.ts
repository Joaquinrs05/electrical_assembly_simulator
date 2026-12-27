import { describe, expect, it } from 'vitest';
import { testSteps, type TestInput, type TestStep } from './steps';

const INPUTS: readonly TestInput[] = Array.from({ length: 8 }, (_, element) => ({
  element,
  device: `S${String(element + 1)}`,
  actuator: 'button',
  momentary: true,
}));

/** The inputs operated in each pair: with no delays, 4 steps each after 2 steps per input. */
function pairsOf(steps: readonly TestStep[]): (string | undefined)[][] {
  const singles = 2 * INPUTS.length;
  const pairs = steps.slice(singles, -40);
  return Array.from({ length: pairs.length / 4 }, (_, index) =>
    [pairs[4 * index], pairs[4 * index + 2]].map((step) =>
      step?.kind === 'press' ? step.device : undefined,
    ),
  );
}

describe('testSteps', () => {
  it('presses every input first in some pair, keeping to the most pairs', () => {
    const pairs = pairsOf(testSteps(INPUTS, []));
    expect(pairs).toHaveLength(30);
    expect(new Set(pairs.map(([first]) => first))).toEqual(
      new Set(INPUTS.map((input) => input.device)),
    );
  });
});
