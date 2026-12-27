import { describe, expect, it } from 'vitest';
import { EMPTY_ASSEMBLY, addDevice } from './assembly';
import { panelOf } from './geometry';
import { addRail } from './layout';
import { parseAssembly, serializeAssembly } from './serialization';
import type { Assembly } from './types';

/** An assembly saved without its plate, with a lamp on each of the rails given. */
function savedWithoutPlate(rails: readonly number[]): string {
  const devices = rails.map((rail) => ({
    id: `d${String(rail + 1)}`,
    type: 'nd9',
    label: `H${String(rail + 1)}`,
    mount: { kind: 'rail', rail, x: 0 },
  }));
  const root = JSON.parse(serializeAssembly(EMPTY_ASSEMBLY)) as Record<string, unknown>;
  return JSON.stringify({ ...root, devices });
}

function lowerRailLamp(): Assembly {
  const twoRails = addRail(EMPTY_ASSEMBLY);
  if (!twoRails.ok) {
    throw new Error(twoRails.error);
  }
  const placed = addDevice(twoRails.value.assembly, {
    type: 'nd9',
    at: { kind: 'rail', rail: 1, x: 0 },
  });
  if (!placed.ok) {
    throw new Error(placed.error);
  }
  return placed.value.assembly;
}

describe('a panel that lost its plate', () => {
  it('is read with the lower rail when devices are on it', () => {
    const { devices, layout } = lowerRailLamp();
    const result = parseAssembly(savedWithoutPlate([1]));
    expect(result.ok ? result.value.devices.map((device) => device.mount) : result.error).toEqual(
      devices.map((device) => device.mount),
    );
    expect(result.ok ? panelOf(result.value).rails : []).toHaveLength(2);
    expect(layout).toBeDefined();
  });

  it.each([2, 3])('is still refused with a device on rail %i', (rail) => {
    expect(parseAssembly(savedWithoutPlate([rail]))).toEqual({
      ok: false,
      error: 'invalid-shape',
    });
  });
});
