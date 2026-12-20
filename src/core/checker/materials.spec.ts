import { describe, expect, it } from 'vitest';
import {
  THREE_CONTACTS,
  START_STOP,
  TIMED_SENSOR,
  TIMER_COMMONS,
  TIMER_TWO_SUPPLIES,
  cad,
  symbol,
} from '../cade-simu/test-cad';
import { circuit, device } from '../test-circuits';
import type { Device, DeviceSettings } from '../types';
import { START_STOP_DEVICES, check, circuitOf, startStopPanel } from './test-check';

function replacing(label: string, replacement: Device): Device[] {
  return START_STOP_DEVICES.map((placed) => (placed.id === label ? replacement : placed));
}

/**
 * B1 gives the signal to the off-delay timer KT1, powered for good on A1-A2, whose NC contact
 * lights H1 at 24 V.
 */
function timedSensorPanel(
  settings: DeviceSettings,
  signal: readonly [string, string] = ['B1:BK', 'KT1:S'],
) {
  return circuit(
    [device('B1', 'sensor-3w'), device('KT1', 'timer', settings), device('H1', 'nd9')],
    ['V1:+V1', 'B1:BN'],
    ['B1:BU', 'V1:-V1'],
    signal,
    ['V1:+V1', 'KT1:A1'],
    ['KT1:A2', 'V1:-V1'],
    ['V1:+V2', 'KT1:15'],
    ['KT1:16', 'H1:X1'],
    ['H1:X2', 'V1:-V2'],
  );
}

describe('checkAssembly: materials', () => {
  it('asks for a device the schematic has and the panel does not', () => {
    const devices = START_STOP_DEVICES.filter((placed) => placed.id !== 'H1');
    const result = check(START_STOP, startStopPanel({ devices }));
    expect(result.verdict).toBe('incomplete');
    expect(result.tested).toBe(false);
    const missing = result.issues.find((issue) => issue.kind === 'missing-device');
    const circuitDevices = circuitOf(START_STOP).devices;
    expect(missing?.kind === 'missing-device' ? circuitDevices[missing.device]?.name : '').toBe(
      'H1',
    );
  });

  it('refuses a device of another kind under the label of the lamp', () => {
    const result = check(
      START_STOP,
      startStopPanel({
        devices: replacing('H1', device('H1', 'relay-2co')),
        without: [
          ['K1:24', 'H1:X1'],
          ['H1:X2', 'Q1:4'],
        ],
      }),
    );
    expect(result.verdict).toBe('incomplete');
    expect(result.issues).toContainEqual({
      kind: 'wrong-type',
      device: expect.any(Number) as number,
      panel: 'H1',
    });
  });

  it('matches by label, so a lamp called otherwise is missing and left over', () => {
    const renamed = START_STOP_DEVICES.map((placed) =>
      placed.id === 'H1' ? { ...placed, label: 'H2' } : placed,
    );
    const result = check(START_STOP, startStopPanel({ devices: renamed }));
    expect(result.issues.map((issue) => issue.kind)).toEqual(
      expect.arrayContaining(['missing-device', 'extra-device']),
    );
  });

  it('lets the push-button station play the stop and start buttons with the label P/M', () => {
    const devices = [
      { ...device('S', 'push-button-station'), label: 'P/M' },
      device('K1', 'relay-3co'),
      device('H1', 'nd9'),
    ];
    const wiring = [
      ['V1:+V1', 'S:11'],
      ['S:12', 'S:23'],
      ['S:24', 'K1:A1'],
      ['K1:A2', 'V1:-V1'],
      ['S:12', 'K1:11'],
      ['K1:14', 'K1:A1'],
      ['Q1:2', 'K1:21'],
      ['K1:24', 'H1:X1'],
      ['H1:X2', 'Q1:4'],
    ] as const;
    const result = check(START_STOP, circuit(devices, ...wiring));
    expect(result.issues).toEqual([]);
    expect(result.verdict).toBe('correct');
  });

  it('finds the breaker and the power supply whatever their labels', () => {
    const panel = startStopPanel();
    const renamed = {
      ...panel,
      devices: panel.devices.map((placed) =>
        placed.id === 'Q1' || placed.id === 'V1' ? { ...placed, label: `Z${placed.id}` } : placed,
      ),
    };
    expect(check(START_STOP, renamed).verdict).toBe('correct');
  });

  it('says when a relay has no changeover left for a contact', () => {
    const result = check(
      THREE_CONTACTS,
      startStopPanel({ devices: replacing('K1', device('K1', 'relay-2co')) }),
    );
    expect(result.verdict).toBe('incomplete');
    expect(result.issues.map((issue) => issue.kind)).toContain('no-slot');
  });

  it('says when no class device can play a part of the schematic', () => {
    const odd = cad(
      symbol(9008, '-X1', ['X1', 'X2'], [10, 10]),
      symbol(6008, '-X1', ['1', '3', '2', '4'], [30, 10]),
    );
    const result = check(odd, circuit([]));
    expect(result.issues.map((issue) => issue.kind)).toContain('unavailable');
  });

  it('checks the delay of a timer relay, which changes how the circuit behaves', () => {
    expect(check(TIMED_SENSOR, timedSensorPanel({ delayS: 5, mode: 'off-delay' })).verdict).toBe(
      'correct',
    );
    const result = check(TIMED_SENSOR, timedSensorPanel({ delayS: 3, mode: 'off-delay' }));
    expect(result.issues).toContainEqual({
      kind: 'wrong-delay',
      device: expect.any(Number) as number,
      panel: 'KT1',
      expectedS: 5,
      actualS: 3,
    });
    expect(result.verdict).toBe('does-not-work');
  });

  it('cannot tell which breaker feeds the panel when there are two and none is labelled', () => {
    const devices = [...START_STOP_DEVICES, device('Q2', 'mcb-2p')];
    const result = check(START_STOP, startStopPanel({ devices }));
    expect(result.verdict).toBe('incomplete');
    expect(result.issues.map((issue) => issue.kind)).toContain('missing-device');
  });

  it('checks the function of a timer relay', () => {
    const result = check(TIMED_SENSOR, timedSensorPanel({ delayS: 5, mode: 'on-delay' }));
    expect(result.issues).toContainEqual({
      kind: 'wrong-mode',
      device: expect.any(Number) as number,
      panel: 'KT1',
      expected: 'off-delay',
      actual: 'on-delay',
    });
    expect(result.verdict).toBe('does-not-work');
  });

  it('wants the signal of an off-delay timer on S, not on A1', () => {
    const result = check(
      TIMED_SENSOR,
      timedSensorPanel({ delayS: 5, mode: 'off-delay' }, ['B1:BK', 'KT1:A1']),
    );
    expect(result.verdict).toBe('does-not-work');
  });

  it('passes a timer whose two contacts come out of 15, as the class timer is wired', () => {
    const panel = circuit(
      [
        device('M', 'np9-green'),
        device('K1', 'relay-3co'),
        device('KT1', 'timer', { delayS: 3, mode: 'on-delay' }),
        device('H1', 'nd9'),
        device('H2', 'nd9'),
      ],
      ['V1:+V1', 'M:13'],
      ['M:14', 'K1:A1'],
      ['K1:A1', 'KT1:A1'],
      ['K1:A2', 'V1:-V1'],
      ['KT1:A2', 'K1:A2'],
      ['V1:+V2', 'K1:11'],
      ['K1:14', 'KT1:15'],
      ['KT1:16', 'H1:X1'],
      ['KT1:18', 'H2:X1'],
      ['H1:X2', 'V1:-V2'],
      ['H2:X2', 'H1:X2'],
    );
    const result = check(TIMER_COMMONS, panel);
    expect(result.issues).toEqual([]);
    expect(result.verdict).toBe('correct');
  });

  it('says a timer has one changeover when its contacts are on different supplies', () => {
    const panel = circuit([
      device('M', 'np9-green'),
      device('T1', 'timer', { delayS: 3, mode: 'on-delay' }),
      device('T2', 'timer', { delayS: 3, mode: 'on-delay' }),
      device('L2', 'jd9'),
    ]);
    const result = check(TIMER_TWO_SUPPLIES, panel);
    expect(result.issues.map((issue) => issue.kind)).toContain('no-slot');
    expect(result.verdict).toBe('incomplete');
  });
});
