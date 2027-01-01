import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  MAX_STEPS,
  NO_HISTORY,
  record,
  redone,
  stepToRedo,
  stepToUndo,
  undone,
  type History,
} from './history';

const historyOf = (...steps: number[]): History<number> =>
  steps.reduce<History<number>>(record, NO_HISTORY);

const times = (count: number, go: typeof undone<number>, history: History<number>) =>
  Array.from({ length: count }).reduce<History<number>>((current) => go(current), history);

describe('history', () => {
  it('has nothing to undo or redo at the start', () => {
    const empty = historyOf();
    expect(stepToUndo(empty)).toBeUndefined();
    expect(stepToRedo(empty)).toBeUndefined();
    expect(undone(empty)).toEqual(empty);
    expect(redone(empty)).toEqual(empty);
  });

  it('goes back and forth over its steps', () => {
    const back = undone(undone(historyOf(1, 2, 3)));
    expect(stepToUndo(back)).toBe(1);
    expect(stepToRedo(back)).toBe(2);
    expect(stepToRedo(redone(back))).toBe(3);
  });

  it('forgets what was undone when a new step comes', () => {
    const history = record(undone(historyOf(1, 2)), 3);
    expect(history.steps).toEqual([1, 3]);
    expect(stepToRedo(history)).toBeUndefined();
  });

  it('keeps the last steps only', () => {
    const history = historyOf(...Array.from({ length: MAX_STEPS + 5 }, (_, index) => index));
    expect(history.steps).toHaveLength(MAX_STEPS);
    expect(history.steps[0]).toBe(5);
    expect(history.done).toBe(MAX_STEPS);
  });

  it('comes back to the same after undoing and redoing as many times', () => {
    fc.assert(
      fc.property(fc.array(fc.integer(), { maxLength: 20 }), fc.nat(25), (steps, count) => {
        const history = historyOf(...steps);
        const back = times(count, undone, history);
        const again = times(Math.min(count, steps.length), redone, back);
        expect(again).toEqual(history);
      }),
    );
  });
});
