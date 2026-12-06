import { describe, expect, it } from 'vitest';
import {
  CLASS_PANEL,
  RAIL_WIDTH,
  deviceBox,
  mountForDrop,
  railBox,
  terminalPoint,
  type PanelDef,
} from './geometry';
import { deviceDef } from './catalog';
import type { Device } from './types';

const TOP_RAIL = { x: 20, y: 100, length: 300 };

const PANEL: PanelDef = {
  width: 400,
  height: 300,
  rails: [TOP_RAIL, { x: 20, y: 220, length: 200 }],
  ducts: [{ x: 10, y: 10, width: 380, height: 40 }],
  verified: false,
};

const breaker: Device = {
  id: 'd1',
  type: 'mcb-2p',
  label: 'Q1',
  mount: { kind: 'rail', rail: 0, x: 10 },
};
const station: Device = {
  id: 'd2',
  type: 'push-button-station',
  label: 'S1',
  mount: { kind: 'plate', x: 300, y: 120 },
};

describe('railBox', () => {
  it('is the 35 mm rail centred on its line', () => {
    expect(railBox(TOP_RAIL)).toEqual({
      x: 20,
      y: 100 - RAIL_WIDTH / 2,
      width: 300,
      height: RAIL_WIDTH,
    });
  });
});

describe('deviceBox', () => {
  it('hangs a rail device from the rail centre line at its rail offset', () => {
    const def = deviceDef('mcb-2p');
    const offset = def.mounting.kind === 'rail' ? def.mounting.railOffset : 0;
    expect(deviceBox(breaker, PANEL)).toEqual({
      x: 30,
      y: 100 - offset,
      width: def.width,
      height: def.height,
    });
  });

  it('places a plate device at its own corner', () => {
    const def = deviceDef('push-button-station');
    expect(deviceBox(station, PANEL)).toEqual({
      x: 300,
      y: 120,
      width: def.width,
      height: def.height,
    });
  });

  it('rejects a mount on a rail that does not exist', () => {
    const lost: Device = { ...breaker, mount: { kind: 'rail', rail: 7, x: 0 } };
    expect(() => deviceBox(lost, PANEL)).toThrow(RangeError);
  });
});

describe('terminalPoint', () => {
  it('adds the terminal offset to the device corner', () => {
    const box = deviceBox(breaker, PANEL);
    const terminal = deviceDef('mcb-2p').terminals.find((candidate) => candidate.id === '1');
    expect(terminalPoint(breaker, '1', PANEL)).toEqual({
      x: box.x + (terminal?.x ?? Number.NaN),
      y: box.y + (terminal?.y ?? Number.NaN),
    });
  });

  it('returns undefined for a terminal the device does not have', () => {
    expect(terminalPoint(breaker, 'A1', PANEL)).toBeUndefined();
  });
});

describe('mountForDrop', () => {
  it('snaps a rail device to the nearest rail, centred on the pointer', () => {
    const def = deviceDef('mcb-2p');
    expect(mountForDrop('mcb-2p', { x: 120, y: 210 }, PANEL)).toEqual({
      kind: 'rail',
      rail: 1,
      x: 120 - 20 - def.width / 2,
    });
  });

  it('refuses a rail device dropped far from every rail', () => {
    expect(mountForDrop('mcb-2p', { x: 120, y: 290 }, PANEL)).toBeNull();
  });

  it('centres a plate device on the pointer', () => {
    const def = deviceDef('push-button-station');
    expect(mountForDrop('push-button-station', { x: 340, y: 200 }, PANEL)).toEqual({
      kind: 'plate',
      x: 340 - def.width / 2,
      y: 200 - def.height / 2,
    });
  });
});

describe('CLASS_PANEL', () => {
  it('has two rails and three ducts inside the plate, pending a check on the real panel', () => {
    expect(CLASS_PANEL.rails).toHaveLength(2);
    expect(CLASS_PANEL.ducts).toHaveLength(3);
    expect(CLASS_PANEL.verified).toBe(false);
    for (const rail of CLASS_PANEL.rails) {
      expect(rail.x + rail.length).toBeLessThanOrEqual(CLASS_PANEL.width);
    }
  });
});
