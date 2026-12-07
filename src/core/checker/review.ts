import type { Circuit } from '../cade-simu/circuit';
import type { Assembly } from '../types';
import { reviewWorkmanship } from '../workmanship';
import { checkAssembly, type CheckResult } from './checker';

/**
 * Checks a panel against its schematic and reviews its workmanship, as the class review sheet
 * does: a panel that is as drawn and works, but is untidy, is not yet correct.
 */
export function reviewAssembly(circuit: Circuit, assembly: Assembly): CheckResult {
  const result = checkAssembly(circuit, assembly);
  const untidy = reviewWorkmanship(assembly).map((issue) => ({
    kind: 'workmanship' as const,
    issue,
  }));
  const verdict = result.verdict === 'correct' && untidy.length > 0 ? 'untidy' : result.verdict;
  return { ...result, verdict, issues: [...result.issues, ...untidy] };
}
