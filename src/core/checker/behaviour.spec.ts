import { describe, expect, it } from 'vitest';
import { SENSOR_LAMP, START_STOP } from '../cade-simu/test-cad';
import { circuit, device } from '../test-circuits';
import { check, circuitOf, startStopPanel } from './test-check';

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
      circuit([device('B', 'sensor-2w'), device('H1', 'nd9-24v')], ...pairs);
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
});
