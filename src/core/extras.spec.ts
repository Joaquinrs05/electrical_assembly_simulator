import { describe, expect, it } from 'vitest';
import { EMPTY_ASSEMBLY, addDevice, withFeed } from './assembly';
import { deviceDef } from './catalog';
import { fitExtra, removeExtra, toggleExtra } from './extras';
import { CLASS_PANEL, fittedPanel, mountForDrop } from './geometry';
import type { Assembly, Result } from './types';

const NEW_PANEL = withFeed(EMPTY_ASSEMBLY);

function unwrap(result: Result<Assembly, string>): Assembly {
  if (!result.ok) {
    throw new Error(`Expected success, got ${result.error}`);
  }
  return result.value;
}

describe('the class panel and its extras', () => {
  it('has a top duct, the upper rail and a duct under it, with a lower rail and a second duct to fit', () => {
    const bare = fittedPanel([]);
    expect([bare.rails.length, bare.ducts.length]).toEqual([1, 2]);
    const full = fittedPanel(['lower-rail', 'second-duct']);
    expect(full).toEqual({ ...CLASS_PANEL });
  });

  it('leaves room for a sensor between the devices of the upper rail and the duct under them', () => {
    const rail = CLASS_PANEL.rails[0];
    const psu = deviceDef('psu-24v');
    const offset = psu.mounting.kind === 'rail' ? psu.mounting.railOffset : 0;
    const bottom = (rail?.y ?? 0) - offset + psu.height;
    const duct = fittedPanel([]).ducts[1];
    expect((duct?.y ?? 0) - bottom).toBeGreaterThanOrEqual(deviceDef('sensor-3w').height + 10);
  });

  it('keeps the extra rails after the fixed ones, so rail numbers do not change', () => {
    const extras = CLASS_PANEL.rails.map((rail) => rail.extra !== undefined);
    expect(extras).toEqual([...extras].sort((a, b) => Number(a) - Number(b)));
  });

  it('clips devices onto the lower rail only once it is fitted', () => {
    const lowerY = CLASS_PANEL.rails[1]?.y ?? Number.NaN;
    expect(mountForDrop('mcb-2p', { x: 100, y: lowerY }, fittedPanel([]))).toBeNull();
    const fitted = unwrap(fitExtra(NEW_PANEL, 'lower-rail'));
    expect(fitted.extras).toEqual(['lower-rail']);
    const at = mountForDrop('mcb-2p', { x: 100, y: lowerY }, fittedPanel(fitted.extras));
    expect(at).toEqual({ kind: 'rail', rail: 1, x: expect.any(Number) as number });
    expect(addDevice(NEW_PANEL, { type: 'mcb-2p', at: { kind: 'rail', rail: 1, x: 0 } })).toEqual({
      ok: false,
      error: 'out-of-bounds',
    });
    expect(addDevice(fitted, { type: 'mcb-2p', at: { kind: 'rail', rail: 1, x: 0 } }).ok).toBe(
      true,
    );
  });

  it('leaves the plate free where the second duct goes until it is fitted', () => {
    const where = { kind: 'plate', x: 300, y: 337 } as const;
    const placed = addDevice(NEW_PANEL, { type: 'sensor-3w', at: where });
    expect(placed.ok).toBe(true);
    const fitted = unwrap(fitExtra(NEW_PANEL, 'second-duct'));
    expect(addDevice(fitted, { type: 'sensor-3w', at: where })).toEqual({
      ok: false,
      error: 'overlap',
    });
    if (placed.ok) {
      expect(fitExtra(placed.value.assembly, 'second-duct')).toEqual({
        ok: false,
        error: 'overlap',
      });
    }
  });

  it('takes an extra away, but not a rail with devices on it', () => {
    const fitted = unwrap(fitExtra(NEW_PANEL, 'lower-rail'));
    expect(fitExtra(fitted, 'lower-rail')).toEqual({ ok: false, error: 'already-fitted' });
    const used = addDevice(fitted, { type: 'mcb-2p', at: { kind: 'rail', rail: 1, x: 0 } });
    if (used.ok) {
      expect(removeExtra(used.value.assembly, 'lower-rail')).toEqual({
        ok: false,
        error: 'rail-in-use',
      });
    }
    expect(unwrap(removeExtra(fitted, 'lower-rail')).extras).toEqual([]);
    expect(removeExtra(NEW_PANEL, 'second-duct')).toEqual({ ok: false, error: 'not-fitted' });
  });

  it('fits an extra that is off and takes off one that is on', () => {
    const fitted = unwrap(toggleExtra(NEW_PANEL, 'second-duct'));
    expect(fitted.extras).toEqual(['second-duct']);
    expect(unwrap(toggleExtra(fitted, 'second-duct')).extras).toEqual([]);
  });
});
