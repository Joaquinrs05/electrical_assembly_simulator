import { describe, expect, it } from 'vitest';
import { SENSOR_LAMP, START_STOP } from '../cade-simu/test-cad';
import { circuit, device } from '../test-circuits';
import { tickFor } from './behaviour';
import { START_STOP_DEVICES, check, circuitOf, startStopPanel } from './test-check';

describe('checkAssembly: behaviour', () => {
  it('shows the steps after which a panel without self-holding behaves differently', () => {
    const result = check(START_STOP, startStopPanel({ without: [['K1:14', 'K1:A1']] }));
    const behaviour = result.issues.find((issue) => issue.kind === 'behaviour');
    if (behaviour?.kind !== 'behaviour') {
      throw new Error('Expected a behaviour issue');
    }
    const elements = circuitOf(START_STOP).elements;
    const devices = circuitOf(START_STOP).devices;
    const nameOf = (element: number) => devices[elements[element]?.device ?? -1]?.name;
    const last = behaviour.failure.steps.at(-1);
    expect(last?.kind === 'release' ? nameOf(last.element) : '').toBe('M');
    expect(
      behaviour.failure.differences.map((difference) => [
        nameOf(difference.element),
        elements[difference.element]?.kind,
        difference.expected,
        difference.actual,
      ]),
    ).toContainEqual(['K1', 'coil', true, false]);
  });

  it('runs the same test twice with the same result', () => {
    const panel = startStopPanel({ without: [['K1:14', 'K1:A1']] });
    expect(check(START_STOP, panel)).toEqual(check(START_STOP, panel));
  });

  it('switches a two-wire sensor and leaves it switched, like the real one', () => {
    const wired = (pairs: readonly (readonly [string, string])[]) =>
      circuit([device('B', 'sensor-2w'), device('H1', 'nd9')], ...pairs);
    const asDrawn = wired([
      ['V1:+V1', 'B:BU'],
      ['B:BN', 'H1:X1'],
      ['H1:X2', 'V1:-V1'],
    ]);
    expect(check(SENSOR_LAMP, asDrawn).verdict).toBe('correct');
    const bypassed = wired([
      ['V1:+V1', 'B:BU'],
      ['V1:+V1', 'H1:X1'],
      ['H1:X2', 'V1:-V1'],
    ]);
    expect(check(SENSOR_LAMP, bypassed).verdict).toBe('does-not-work');
  });

  it('gives the same verdict however long a spare timer is set', () => {
    const verdict = (delayS: number) => {
      const devices = [...START_STOP_DEVICES, device('KT9', 'timer', { delayS })];
      return check(START_STOP, startStopPanel({ devices })).verdict;
    };
    expect(verdict(600)).toBe(verdict(3));
  });

  it('takes longer steps in the longer waits, so checking stays quick', () => {
    expect(tickFor(3)).toBe(0.25);
    expect(tickFor(15)).toBe(0.25);
    expect(tickFor(600)).toBe(10);
  });
});
