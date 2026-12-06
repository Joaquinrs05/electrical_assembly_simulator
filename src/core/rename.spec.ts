import { describe, expect, it } from 'vitest';
import { MAINS_FEED_DEVICE, renameDevice } from './assembly';
import { device } from './test-circuits';
import type { Assembly } from './types';

/** K1, S1 and H1, whose ids are their first labels. */
const PANEL: Assembly = {
  devices: [
    MAINS_FEED_DEVICE,
    device('K1', 'relay-3co'),
    device('S1', 'np9-green'),
    device('H1', 'nd9-24v'),
  ],
  wires: [],
  jumpers: [],
};

function labels(result: ReturnType<typeof renameDevice>): string[] {
  if (!result.ok) {
    throw new Error(`Expected success, got ${result.error}`);
  }
  return result.value.devices.map((placed) => placed.label);
}

describe('renameDevice', () => {
  it('gives a device the label of the schematic, trimmed', () => {
    expect(labels(renameDevice(PANEL, 'S1', '  M '))).toEqual(['Red', 'K1', 'M', 'H1']);
  });

  it('lets one device carry several names, such as the two lights of a double pilot', () => {
    expect(labels(renameDevice(PANEL, 'H1', 'L1/L2'))).toEqual(['Red', 'K1', 'S1', 'L1/L2']);
  });

  it('refuses empty, long or odd labels, and a name twice', () => {
    for (const label of [
      '',
      '   ',
      'ABCDEFGHIJKLM',
      'K 1',
      'L1/',
      '/L1',
      'K1//K2',
      'K1;',
      'L1/l1',
    ]) {
      expect(renameDevice(PANEL, 'K1', label)).toEqual({ ok: false, error: 'invalid-label' });
    }
  });

  it('refuses a name another device already has, whatever its case or its other names', () => {
    const named: Assembly = {
      ...PANEL,
      devices: PANEL.devices.map((placed) =>
        placed.id === 'H1' ? { ...placed, label: 'L1/L2' } : placed,
      ),
    };
    expect(renameDevice(named, 'K1', 'h1').ok).toBe(true);
    expect(renameDevice(named, 'S1', 'k1')).toEqual({ ok: false, error: 'duplicate-label' });
    expect(renameDevice(named, 'S1', 'M/l2')).toEqual({ ok: false, error: 'duplicate-label' });
    expect(renameDevice(named, 'H1', 'L2').ok).toBe(true);
  });

  it('fails for an unknown device and for the mains feed', () => {
    expect(renameDevice(PANEL, 'K9', 'K2')).toEqual({ ok: false, error: 'unknown-device' });
    expect(renameDevice(PANEL, MAINS_FEED_DEVICE.id, 'L')).toEqual({
      ok: false,
      error: 'fixed-device',
    });
  });
});
