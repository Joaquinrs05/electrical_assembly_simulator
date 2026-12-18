import { describe, expect, it } from 'vitest';
import { EMPTY_ASSEMBLY, addDevice, addWire, withFeed } from './assembly';
import { deviceDef } from './catalog';
import { CLASS_PANEL, deviceBox, mountForDrop, panelOf, railBox } from './geometry';
import {
  DUCT_SIZES,
  PLATE_LIMITS,
  addDuct,
  addRail,
  moveRail,
  removeDuct,
  removeRail,
  reshapeDuct,
  resizePlate,
  resizeRail,
} from './layout';
import { boxesOverlap } from './placement';
import type { Assembly, Device, Result } from './types';

const NEW_PANEL = withFeed(EMPTY_ASSEMBLY);

function unwrap<T>(result: Result<T, string>): T {
  if (!result.ok) {
    throw new Error(`Expected success, got ${result.error}`);
  }
  return result.value;
}

/** The new panel with a breaker on the upper rail and a second rail with a relay on it. */
function twoRails(): { assembly: Assembly; breaker: Device; relay: Device } {
  const one = unwrap(
    addDevice(NEW_PANEL, { type: 'mcb-2p', at: { kind: 'rail', rail: 0, x: 40 } }),
  );
  const added = unwrap(addRail(one.assembly));
  const two = unwrap(
    addDevice(added.assembly, { type: 'relay-2co', at: { kind: 'rail', rail: 1, x: 100 } }),
  );
  return { assembly: two.assembly, breaker: one.added, relay: two.added };
}

const boxOf = (assembly: Assembly, id: string) => {
  const device = assembly.devices.find((candidate) => candidate.id === id);
  if (device === undefined) {
    throw new Error(`no device ${id}`);
  }
  return deviceBox(device, panelOf(assembly));
};

describe('the class panel', () => {
  it('has a top duct, the upper rail and a duct under it, unless the assembly has its own plate', () => {
    expect(panelOf(NEW_PANEL)).toBe(CLASS_PANEL);
    expect([CLASS_PANEL.rails.length, CLASS_PANEL.ducts.length]).toEqual([1, 2]);
    expect([CLASS_PANEL.width, CLASS_PANEL.height]).toEqual([800, 600]);
  });

  it('leaves room for a sensor between the devices of the upper rail and the duct under them', () => {
    const rail = CLASS_PANEL.rails[0];
    const psu = deviceDef('psu-24v');
    const offset = psu.mounting.kind === 'rail' ? psu.mounting.railOffset : 0;
    const bottom = (rail?.y ?? 0) - offset + psu.height;
    const duct = CLASS_PANEL.ducts[1];
    expect((duct?.y ?? 0) - bottom).toBeGreaterThanOrEqual(deviceDef('sensor-3w').height + 10);
  });
});

describe('adding rails and ducts', () => {
  it('puts a new rail in the first free band of the plate, with room for its devices', () => {
    const { assembly, added } = unwrap(addRail(NEW_PANEL));
    const panel = panelOf(assembly);
    expect(added).toBe(1);
    expect(panel.rails).toHaveLength(2);
    const rail = panel.rails[1];
    if (rail === undefined) {
      throw new Error('no rail');
    }
    const box = railBox(rail);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(panel.height);
    expect(panel.ducts.some((duct) => boxesOverlap(duct, box))).toBe(false);
    const at = mountForDrop('mcb-2p', { x: rail.x + 50, y: rail.y }, panel);
    expect(at).toEqual({ kind: 'rail', rail: 1, x: expect.any(Number) as number });
    if (at !== null) {
      const placed = unwrap(addDevice(assembly, { type: 'mcb-2p', at }));
      const device = boxOf(placed.assembly, placed.added.id);
      expect(panel.ducts.some((duct) => boxesOverlap(duct, device))).toBe(false);
    }
  });

  it('adds ducts of the sizes sold, in a free band', () => {
    expect(DUCT_SIZES).toEqual([25, 40, 60]);
    const { assembly, added } = unwrap(addDuct(NEW_PANEL, 25));
    const duct = panelOf(assembly).ducts[added];
    expect(duct?.height).toBe(25);
    const others = panelOf(assembly).ducts.filter((_, index) => index !== added);
    expect(others.some((other) => duct !== undefined && boxesOverlap(other, duct))).toBe(false);
    expect(addDuct(NEW_PANEL, 33)).toEqual({ ok: false, error: 'duct-size' });
  });

  it('says so when the plate has no room left', () => {
    const full: Assembly = {
      ...EMPTY_ASSEMBLY,
      layout: {
        width: 300,
        height: 200,
        rails: [],
        ducts: [{ x: 0, y: 0, width: 300, height: 200 }],
      },
    };
    expect(addRail(full)).toEqual({ ok: false, error: 'plate-full' });
    expect(addDuct(full, 40)).toEqual({ ok: false, error: 'plate-full' });
  });
});

describe('moving and stretching rails', () => {
  it('moves a rail with its devices, to the millimetre', () => {
    const { assembly, relay } = twoRails();
    const rail = panelOf(assembly).rails[1];
    const before = boxOf(assembly, relay.id);
    const moved = unwrap(
      moveRail(assembly, 1, { x: (rail?.x ?? 0) + 10.4, y: (rail?.y ?? 0) + 20 }),
    );
    const after = boxOf(moved, relay.id);
    expect([after.x - before.x, after.y - before.y]).toEqual([10, 20]);
  });

  it('keeps a rail and its devices on the plate and off ducts, rails and plate devices', () => {
    const { assembly } = twoRails();
    const upper = CLASS_PANEL.rails[0];
    const duct = CLASS_PANEL.ducts[1];
    const lower = panelOf(assembly).rails[1];
    if (upper === undefined || duct === undefined || lower === undefined) {
      throw new Error('no layout');
    }
    expect(moveRail(assembly, 1, { x: lower.x, y: duct.y + 10 })).toEqual({
      ok: false,
      error: 'overlap',
    });
    expect(moveRail(assembly, 1, { x: lower.x, y: upper.y + 30 })).toEqual({
      ok: false,
      error: 'overlap',
    });
    expect(moveRail(assembly, 1, { x: 700, y: lower.y })).toEqual({
      ok: false,
      error: 'out-of-bounds',
    });
    expect(moveRail(assembly, 5, { x: 0, y: 0 })).toEqual({ ok: false, error: 'unknown-rail' });
    const sensor = unwrap(
      addDevice(assembly, { type: 'sensor-3w', at: { kind: 'plate', x: 600, y: lower.y + 60 } }),
    );
    expect(moveRail(sensor.assembly, 1, { x: lower.x, y: lower.y + 60 })).toEqual({
      ok: false,
      error: 'overlap',
    });
  });

  it('stretches a rail from either end, leaving its devices where they are', () => {
    const { assembly, relay } = twoRails();
    const rail = panelOf(assembly).rails[1];
    if (rail === undefined) {
      throw new Error('no rail');
    }
    const before = boxOf(assembly, relay.id);
    const longer = unwrap(resizeRail(assembly, 1, { x: rail.x - 20, length: rail.length + 20 }));
    expect(panelOf(longer).rails[1]?.length).toBe(rail.length + 20);
    expect(boxOf(longer, relay.id)).toEqual(before);
    const shorter = unwrap(resizeRail(assembly, 1, { x: rail.x + 60, length: rail.length - 60 }));
    expect(boxOf(shorter, relay.id)).toEqual(before);
    expect(resizeRail(assembly, 1, { x: rail.x + 120, length: rail.length - 120 })).toEqual({
      ok: false,
      error: 'rail-in-use',
    });
    expect(resizeRail(assembly, 1, { x: rail.x, length: 120 })).toEqual({
      ok: false,
      error: 'rail-in-use',
    });
    expect(resizeRail(assembly, 1, { x: rail.x, length: 10 })).toEqual({
      ok: false,
      error: 'too-short',
    });
  });
});

describe('moving, stretching and resizing ducts', () => {
  it('moves a duct, changes its length and its size', () => {
    const { assembly, added } = unwrap(addDuct(NEW_PANEL, 40));
    const duct = panelOf(assembly).ducts[added];
    if (duct === undefined) {
      throw new Error('no duct');
    }
    const moved = unwrap(reshapeDuct(assembly, added, { ...duct, x: duct.x + 30, width: 300 }));
    expect(panelOf(moved).ducts[added]).toEqual({ ...duct, x: duct.x + 30, width: 300 });
    const wide = unwrap(reshapeDuct(assembly, added, { ...duct, height: 60 }));
    expect(panelOf(wide).ducts[added]?.height).toBe(60);
    expect(reshapeDuct(assembly, added, { ...duct, height: 50 })).toEqual({
      ok: false,
      error: 'duct-size',
    });
    expect(reshapeDuct(assembly, added, { ...duct, width: 5 })).toEqual({
      ok: false,
      error: 'too-short',
    });
    expect(reshapeDuct(assembly, 9, duct)).toEqual({ ok: false, error: 'unknown-duct' });
  });

  it('keeps a duct off rails, their devices, other ducts and plate devices', () => {
    const top = CLASS_PANEL.ducts[0];
    const rail = CLASS_PANEL.rails[0];
    if (top === undefined || rail === undefined) {
      throw new Error('no layout');
    }
    expect(reshapeDuct(NEW_PANEL, 0, { ...top, y: rail.y - 10 })).toEqual({
      ok: false,
      error: 'overlap',
    });
    const placed = unwrap(
      addDevice(NEW_PANEL, { type: 'mcb-2p', at: { kind: 'rail', rail: 0, x: 40 } }),
    );
    const device = boxOf(placed.assembly, placed.added.id);
    expect(reshapeDuct(placed.assembly, 0, { ...top, y: device.y - top.height + 5 })).toEqual({
      ok: false,
      error: 'overlap',
    });
    expect(reshapeDuct(NEW_PANEL, 0, { ...top, y: -5 })).toEqual({
      ok: false,
      error: 'out-of-bounds',
    });
    const sensor = unwrap(
      addDevice(NEW_PANEL, { type: 'sensor-3w', at: { kind: 'plate', x: 300, y: 400 } }),
    );
    expect(reshapeDuct(sensor.assembly, 1, { ...top, y: 405 })).toEqual({
      ok: false,
      error: 'overlap',
    });
  });
});

describe('removing rails and ducts', () => {
  it('takes away only an empty rail, and the devices on the rails after it keep their place', () => {
    const { assembly, breaker, relay } = twoRails();
    expect(removeRail(assembly, 0)).toEqual({ ok: false, error: 'rail-in-use' });
    const third = unwrap(addRail(assembly));
    const onThird = unwrap(
      addDevice(third.assembly, { type: 'mcb-2p', at: { kind: 'rail', rail: third.added, x: 0 } }),
    );
    const emptied = unwrap(
      moveRail(onThird.assembly, 1, panelOf(onThird.assembly).rails[1] ?? { x: 0, y: 0 }),
    );
    const before = boxOf(emptied, onThird.added.id);
    const withoutRelay = { ...emptied, devices: emptied.devices.filter((d) => d.id !== relay.id) };
    const removed = unwrap(removeRail(withoutRelay, 1));
    expect(panelOf(removed).rails).toHaveLength(2);
    expect(boxOf(removed, onThird.added.id)).toEqual(before);
    expect(removed.devices.find((device) => device.id === onThird.added.id)?.mount).toMatchObject({
      rail: 1,
    });
    expect(boxOf(removed, breaker.id)).toEqual(boxOf(assembly, breaker.id));
    expect(removeRail(assembly, 7)).toEqual({ ok: false, error: 'unknown-rail' });
  });

  it('takes a duct away', () => {
    const removed = unwrap(removeDuct(NEW_PANEL, 1));
    expect(panelOf(removed).ducts).toEqual([CLASS_PANEL.ducts[0]]);
    expect(removeDuct(NEW_PANEL, 4)).toEqual({ ok: false, error: 'unknown-duct' });
  });
});

describe('resizing the plate', () => {
  it('grows the plate, and shrinks it no smaller than what is on it', () => {
    const bigger = unwrap(resizePlate(NEW_PANEL, { width: 1200.4, height: 900 }));
    expect([panelOf(bigger).width, panelOf(bigger).height]).toEqual([1200, 900]);
    expect(panelOf(bigger).rails).toEqual(CLASS_PANEL.rails);
    expect(resizePlate(NEW_PANEL, { width: 700, height: 600 })).toEqual({
      ok: false,
      error: 'plate-too-small',
    });
    const big = { width: PLATE_LIMITS.max.width + 10, height: 600 };
    expect(resizePlate(NEW_PANEL, big)).toEqual({ ok: false, error: 'plate-size' });
    const small = { width: 800, height: PLATE_LIMITS.min.height - 10 };
    expect(resizePlate(NEW_PANEL, small)).toEqual({ ok: false, error: 'plate-size' });
  });

  it('pulls the bends of wires back onto a smaller plate', () => {
    const grown = unwrap(resizePlate(NEW_PANEL, { width: 1200, height: 900 }));
    const one = unwrap(addDevice(grown, { type: 'mcb-2p', at: { kind: 'rail', rail: 0, x: 40 } }));
    const two = unwrap(
      addDevice(one.assembly, { type: 'mcb-2p', at: { kind: 'rail', rail: 0, x: 100 } }),
    );
    const wired = unwrap(
      addWire(
        two.assembly,
        { device: one.added.id, terminal: '1' },
        { device: two.added.id, terminal: '1' },
        'brown',
      ),
    );
    const routed: Assembly = {
      ...wired.assembly,
      wires: wired.assembly.wires.map((wire) => ({ ...wire, route: [{ x: 1100, y: 850 }] })),
    };
    const shrunk = unwrap(resizePlate(routed, { width: 800, height: 600 }));
    expect(shrunk.wires[0]?.route?.[0]).toEqual({ x: 798, y: 598 });
  });
});
