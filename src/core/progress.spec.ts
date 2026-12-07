import { describe, expect, it } from 'vitest';
import {
  PROGRESS_FORMAT_VERSION,
  parseProgress,
  recordVerdict,
  serializeProgress,
} from './progress';

describe('progress', () => {
  it('keeps the best verdict of each exercise', () => {
    let progress = recordVerdict({}, 'Ejercicio 4', 'does-not-work');
    progress = recordVerdict(progress, 'Ejercicio 4', 'untidy');
    progress = recordVerdict(progress, 'Ejercicio 4', 'incomplete');
    progress = recordVerdict(progress, 'Ejercicio 5', 'correct');
    expect(progress).toEqual({ 'Ejercicio 4': 'untidy', 'Ejercicio 5': 'correct' });
  });

  it('saves it with a version and reads it back, and ignores what it cannot read', () => {
    const progress = { 'Ejercicio 4': 'works-not-as-drawn' } as const;
    const text = serializeProgress(progress);
    expect(JSON.parse(text)).toMatchObject({ version: PROGRESS_FORMAT_VERSION });
    expect(parseProgress(text)).toEqual(progress);
    for (const bad of [
      'nope',
      '[]',
      '{"version":9,"best":{}}',
      '{"version":1,"best":{"a":"great"}}',
    ]) {
      expect(parseProgress(bad)).toEqual({});
    }
  });
});
