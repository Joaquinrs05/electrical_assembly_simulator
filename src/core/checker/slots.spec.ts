import { describe, expect, it } from 'vitest';
import { CATALOG, deviceDef } from '../catalog';
import { DEFAULT_DEVICE_STATE } from '../electrical';
import type { DeviceType } from '../types';
import { slotsOf } from './slots';

const ALL_TYPES = Object.keys(CATALOG) as DeviceType[];

describe('slots', () => {
  it.each(ALL_TYPES)('%s offers only terminals, loads and actuators it has', (type) => {
    const def = deviceDef(type);
    const terminals = def.terminals.map((terminal) => terminal.id);
    for (const slot of slotsOf(type)) {
      expect(terminals).toEqual(expect.arrayContaining([...slot.terminals]));
      if (slot.load !== undefined) {
        const load = def.loads?.find((candidate) => candidate.id === slot.load);
        expect([load?.a, load?.b, load?.ratedV]).toEqual([
          ...slot.terminals.slice(0, 2),
          slot.ratedV,
        ]);
      }
      if (slot.actuator !== undefined) {
        expect(def.actuators?.map((actuator) => actuator.id)).toContain(slot.actuator);
      }
    }
  });

  it.each(ALL_TYPES)('%s has changeovers that switch from NC to NO with the coil', (type) => {
    const def = deviceDef(type);
    const coil = slotsOf(type).find((slot) => slot.kind === 'coil');
    const operated = {
      ...DEFAULT_DEVICE_STATE,
      energized: coil?.load === undefined ? [] : [coil.load],
      sinceS: 1000,
    };
    for (const slot of slotsOf(type).filter((candidate) => candidate.kind === 'changeover')) {
      const [common = '', nc = '', no = ''] = slot.terminals;
      expect(def.links?.(DEFAULT_DEVICE_STATE, {})).toContainEqual([common, nc]);
      expect(def.links?.(operated, { delayS: 1 })).toContainEqual([common, no]);
    }
  });

  it('gives every class device a slot except the terminal blocks', () => {
    const empty = ALL_TYPES.filter((type) => slotsOf(type).length === 0);
    expect(empty.sort()).toEqual(['terminal-block', 'terminal-block-pe']);
  });
});
