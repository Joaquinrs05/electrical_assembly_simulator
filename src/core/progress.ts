import type { Verdict } from './checker/checker';
import { isFields, parseJson } from './json';

/** The best verdict reached on each exercise, by its name. */
export type Progress = Readonly<Record<string, Verdict>>;

/** Version of the saved progress. Changing the format means a new version and a migration. */
export const PROGRESS_FORMAT_VERSION = 1;

/** From worst to best. */
const RANK: readonly Verdict[] = [
  'incomplete',
  'does-not-work',
  'works-not-as-drawn',
  'untidy',
  'correct',
];

/** The progress with a new verdict on an exercise, if it is better than the one there. */
export function recordVerdict(progress: Progress, exercise: string, verdict: Verdict): Progress {
  const best = progress[exercise];
  return best !== undefined && RANK.indexOf(best) >= RANK.indexOf(verdict)
    ? progress
    : { ...progress, [exercise]: verdict };
}

/** The progress as versioned JSON, for localStorage. */
export function serializeProgress(progress: Progress): string {
  return JSON.stringify({ version: PROGRESS_FORMAT_VERSION, best: progress });
}

/** Reads progress saved by `serializeProgress`, or none if it cannot. */
export function parseProgress(text: string): Progress {
  const root = parseJson(text);
  if (!isFields(root)) {
    return {};
  }
  const best = root['best'];
  if (root['version'] !== PROGRESS_FORMAT_VERSION || !isFields(best)) {
    return {};
  }
  const entries = Object.entries(best);
  const valid = entries.every(([, verdict]) => RANK.includes(verdict as Verdict));
  return valid ? Object.fromEntries(entries as [string, Verdict][]) : {};
}
