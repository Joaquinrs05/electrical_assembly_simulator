import { describe, expect, it } from 'vitest';
import { setDelay, setTimerMode } from './assembly';
import { device } from './test-circuits';
import type { Assembly, Result } from './types';

/** A timer KT1 and a push button S1, whose ids are their labels. */
const PANEL: Assembly = {
  devices: [device('KT1', 'timer'), device('S1', 'np9-green')],
  wires: [],
  jumpers: [],
};

function unwrap(result: Result<Assembly, string>): Assembly {
  if (!result.ok) {
    throw new Error(`Expected success, got ${result.error}`);
  }
  return result.value;
}

describe('setDelay', () => {
  it('sets the delay of a timer relay, rounded to a tenth of a second', () => {
    expect(unwrap(setDelay(PANEL, 'KT1', 4.56)).devices[0]?.settings).toEqual({ delayS: 4.6 });
  });

  it('refuses devices that are not timers, and delays out of range', () => {
    expect(setDelay(PANEL, 'S1', 3)).toEqual({ ok: false, error: 'not-a-timer' });
    expect(setDelay(PANEL, 'K9', 3)).toEqual({ ok: false, error: 'unknown-device' });
    expect(setDelay(PANEL, 'KT1', 0)).toEqual({ ok: false, error: 'delay-out-of-range' });
    expect(setDelay(PANEL, 'KT1', 1000)).toEqual({ ok: false, error: 'delay-out-of-range' });
    expect(setDelay(PANEL, 'KT1', Number.NaN)).toEqual({ ok: false, error: 'delay-out-of-range' });
  });
});

describe('setTimerMode', () => {
  it('turns the function dial of a timer relay, keeping its delay', () => {
    const delayed = unwrap(setDelay(PANEL, 'KT1', 5));
    expect(unwrap(setTimerMode(delayed, 'KT1', 'off-delay')).devices[0]?.settings).toEqual({
      delayS: 5,
      mode: 'off-delay',
    });
  });

  it('refuses devices that are not timers', () => {
    expect(setTimerMode(PANEL, 'S1', 'off-delay')).toEqual({ ok: false, error: 'not-a-timer' });
    expect(setTimerMode(PANEL, 'K9', 'off-delay')).toEqual({ ok: false, error: 'unknown-device' });
  });
});
