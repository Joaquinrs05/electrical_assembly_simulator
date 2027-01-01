/** Steps that can be undone and done again, oldest first. */
export interface History<Step> {
  readonly steps: readonly Step[];
  /** How many of them are done. The ones after were undone, and can be done again. */
  readonly done: number;
}

/** The most steps kept: a longer history forgets the oldest. */
export const MAX_STEPS = 100;

export const NO_HISTORY: History<never> = { steps: [], done: 0 };

/** Adds a step. What had been undone is forgotten: it does not follow from the new step. */
export function record<Step>({ steps, done }: History<Step>, step: Step): History<Step> {
  const kept = [...steps.slice(0, done), step].slice(-MAX_STEPS);
  return { steps: kept, done: kept.length };
}

/** The step that undoing takes back, if there is one. */
export function stepToUndo<Step>({ steps, done }: History<Step>): Step | undefined {
  return done === 0 ? undefined : steps[done - 1];
}

/** The step that redoing does again, if there is one. */
export function stepToRedo<Step>({ steps, done }: History<Step>): Step | undefined {
  return steps[done];
}

/** The history with its last step undone. */
export function undone<Step>({ steps, done }: History<Step>): History<Step> {
  return { steps, done: Math.max(0, done - 1) };
}

/** The history with the step that was undone last done again. */
export function redone<Step>({ steps, done }: History<Step>): History<Step> {
  return { steps, done: Math.min(steps.length, done + 1) };
}
