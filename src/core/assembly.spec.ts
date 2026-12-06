import { describe, expect, it } from 'vitest';
import {
  EMPTY_ASSEMBLY,
  MAINS_FEED_DEVICE,
  MAX_WIRES_PER_TERMINAL,
  addDevice,
  addJumper,
  addWire,
  moveDevice,
  overloadedTerminals,
  removeDevice,
  removeJumper,
  removeWire,
  renameDevice,
  setDelay,
  withFeed,
} from './assembly';
import type { PanelDef } from './geometry';
import type { Assembly, DeviceType, Mount, Result, TerminalRef } from './types';

/** Upper rail at y = 60, lower rail at y = 200 (100 mm long), a duct in between. */
const PANEL: PanelDef = {
  width: 300,
  height: 500,
  rails: [
    { x: 10, y: 60, length: 200 },
    { x: 10, y: 200, length: 100 },
  ],
  ducts: [{ x: 0, y: 120, width: 300, height: 30 }],
  verified: false,
};

function onRail(rail: number, x: number): Mount {
  return { kind: 'rail', rail, x };
}

function onPlate(x: number, y: number): Mount {
  return { kind: 'plate', x, y };
}

function unwrap<T>(result: Result<T, string>): T {
  if (!result.ok) {
    throw new Error(`Expected success, got ${result.error}`);
  }
  return result.value;
}

/** Adds devices in order and returns the assembly. */
function build(...items: (readonly [DeviceType, Mount])[]): Assembly {
  return items.reduce(
    (assembly, [type, at]) => unwrap(addDevice(assembly, { type, at }, PANEL)).assembly,
    EMPTY_ASSEMBLY,
  );
}

function ref(device: string, terminal: string): TerminalRef {
  return { device, terminal };
}

describe('addDevice', () => {
  it('gives each device an id and the next free label of its kind', () => {
    const assembly = build(
      ['mcb-2p', onRail(0, 0)],
      ['terminal-block', onRail(0, 50)],
      ['terminal-block', onRail(0, 80)],
    );
    expect(assembly.devices.map((device) => [device.id, device.label])).toEqual([
      ['d1', 'Q1'],
      ['d2', 'X1'],
      ['d3', 'X2'],
    ]);
    const without = unwrap(removeDevice(assembly, 'd2'));
    const again = unwrap(addDevice(without, { type: 'terminal-block', at: onRail(0, 120) }, PANEL));
    expect([again.added.id, again.added.label]).toEqual(['d2', 'X1']);
  });

  it('clips a rail device onto its neighbour', () => {
    const assembly = build(['np9-green', onRail(0, 0)], ['np9-red', onRail(0, 21)]);
    expect(assembly.devices[1]?.mount).toEqual(onRail(0, 18));
  });

  it('refuses a device when its rail has no room left', () => {
    const full = build(
      ['mcb-2p', onRail(1, 0)],
      ['mcb-2p', onRail(1, 36)],
      ['np9-green', onRail(1, 72)],
    );
    expect(addDevice(full, { type: 'np9-red', at: onRail(1, 0) }, PANEL)).toEqual({
      ok: false,
      error: 'no-room',
    });
  });

  it('refuses a rail device on the plate, a plate device on a rail and a missing rail', () => {
    expect(addDevice(EMPTY_ASSEMBLY, { type: 'mcb-2p', at: onPlate(0, 0) }, PANEL)).toEqual({
      ok: false,
      error: 'wrong-mount',
    });
    expect(
      addDevice(EMPTY_ASSEMBLY, { type: 'push-button-station', at: onRail(0, 0) }, PANEL),
    ).toEqual({ ok: false, error: 'wrong-mount' });
    expect(addDevice(EMPTY_ASSEMBLY, { type: 'mcb-2p', at: onRail(5, 0) }, PANEL)).toEqual({
      ok: false,
      error: 'out-of-bounds',
    });
  });

  it('places a plate device where it is dropped, kept inside the plate', () => {
    const placed = build(['push-button-station', onPlate(220, 160)]);
    expect(placed.devices[0]?.mount).toEqual(onPlate(220, 160));
    const clamped = build(['push-button-station', onPlate(290, 450)]);
    expect(clamped.devices[0]?.mount).toEqual(onPlate(230, 310));
  });

  it('refuses a plate device over a duct, a rail or another device', () => {
    const overDuct = addDevice(
      EMPTY_ASSEMBLY,
      { type: 'push-button-station', at: onPlate(0, 100) },
      PANEL,
    );
    expect(overDuct).toEqual({ ok: false, error: 'overlap' });
    const one = build(['push-button-station', onPlate(220, 160)]);
    expect(addDevice(one, { type: 'push-button-station', at: onPlate(200, 200) }, PANEL)).toEqual({
      ok: false,
      error: 'overlap',
    });
  });

  it('refuses a rail device whose body would cover a plate device', () => {
    const station = build(['push-button-station', onPlate(20, 225)]);
    expect(addDevice(station, { type: 'mcb-2p', at: onRail(1, 0) }, PANEL)).toEqual({
      ok: false,
      error: 'overlap',
    });
  });
});

describe('moveDevice', () => {
  const assembly = build(['mcb-2p', onRail(0, 0)], ['np9-green', onRail(0, 100)]);

  it('moves a device along its rail without bumping into itself', () => {
    const moved = unwrap(moveDevice(assembly, 'd1', onRail(0, 3), PANEL));
    expect(moved.devices[0]?.mount).toEqual(onRail(0, 0));
    const further = unwrap(moveDevice(assembly, 'd1', onRail(0, 40), PANEL));
    expect(further.devices[0]?.mount).toEqual(onRail(0, 40));
  });

  it('moves a device to the other rail and keeps its wires', () => {
    const wired = unwrap(addWire(assembly, ref('d1', '2'), ref('d2', '13'), 'black')).assembly;
    const moved = unwrap(moveDevice(wired, 'd2', onRail(1, 50), PANEL));
    expect(moved.devices[1]?.mount).toEqual(onRail(1, 50));
    expect(moved.wires).toEqual(wired.wires);
  });

  it('drops the jumpers of terminal blocks that are no longer neighbours', () => {
    const blocks = build(['terminal-block', onRail(0, 0)], ['terminal-block', onRail(0, 6.2)]);
    const jumped = unwrap(addJumper(blocks, 'd1', 'd2')).assembly;
    const moved = unwrap(moveDevice(jumped, 'd2', onRail(0, 50), PANEL));
    expect(moved.jumpers).toEqual([]);
  });

  it('fails for an unknown device or a place with no room', () => {
    expect(moveDevice(assembly, 'd9', onRail(0, 0), PANEL)).toEqual({
      ok: false,
      error: 'unknown-device',
    });
    const full = build(
      ['mcb-2p', onRail(1, 0)],
      ['mcb-2p', onRail(1, 36)],
      ['mcb-2p', onRail(0, 0)],
    );
    expect(moveDevice(full, 'd3', onRail(1, 0), PANEL)).toEqual({ ok: false, error: 'no-room' });
  });
});

describe('removeDevice', () => {
  it('takes away the device with its wires and jumpers', () => {
    const blocks = build(
      ['terminal-block', onRail(0, 0)],
      ['terminal-block', onRail(0, 6.2)],
      ['np9-green', onRail(0, 50)],
    );
    const jumped = unwrap(addJumper(blocks, 'd1', 'd2')).assembly;
    const wired = unwrap(addWire(jumped, ref('d1', '1'), ref('d3', '13'), 'black')).assembly;
    const kept = unwrap(addWire(wired, ref('d2', '2'), ref('d3', '14'), 'blue')).assembly;
    const removed = unwrap(removeDevice(kept, 'd1'));
    expect(removed.devices.map((device) => device.id)).toEqual(['d2', 'd3']);
    expect(removed.wires.map((wire) => wire.id)).toEqual(['w2']);
    expect(removed.jumpers).toEqual([]);
  });

  it('fails for an unknown device', () => {
    expect(removeDevice(EMPTY_ASSEMBLY, 'd1')).toEqual({ ok: false, error: 'unknown-device' });
  });
});

describe('wires', () => {
  const assembly = build(['mcb-2p', onRail(0, 0)], ['np9-green', onRail(0, 50)]);

  it('runs a wire of the chosen colour between two terminals', () => {
    const { assembly: wired, added } = unwrap(
      addWire(assembly, ref('d1', '2'), ref('d2', '13'), 'brown'),
    );
    expect(added).toEqual({ id: 'w1', from: ref('d1', '2'), to: ref('d2', '13'), color: 'brown' });
    expect(wired.wires).toEqual([added]);
  });

  it('refuses a wire to the same terminal, to a missing terminal or twice', () => {
    expect(addWire(assembly, ref('d1', '2'), ref('d1', '2'), 'black')).toEqual({
      ok: false,
      error: 'same-terminal',
    });
    expect(addWire(assembly, ref('d1', '2'), ref('d2', 'A1'), 'black')).toEqual({
      ok: false,
      error: 'unknown-terminal',
    });
    expect(addWire(assembly, ref('d7', '2'), ref('d2', '13'), 'black')).toEqual({
      ok: false,
      error: 'unknown-terminal',
    });
    const wired = unwrap(addWire(assembly, ref('d1', '2'), ref('d2', '13'), 'black')).assembly;
    expect(addWire(wired, ref('d2', '13'), ref('d1', '2'), 'red')).toEqual({
      ok: false,
      error: 'duplicate-wire',
    });
  });

  it('removes a wire, and fails for an unknown one', () => {
    const wired = unwrap(addWire(assembly, ref('d1', '2'), ref('d2', '13'), 'black')).assembly;
    expect(unwrap(removeWire(wired, 'w1')).wires).toEqual([]);
    expect(removeWire(wired, 'w5')).toEqual({ ok: false, error: 'unknown-wire' });
  });

  it('reports the terminals that carry more than two wires', () => {
    const three = [
      ['13', 'X1'],
      ['13', 'X2'],
      ['13', '14'],
    ].reduce(
      (current, [a, b]) =>
        unwrap(addWire(current, ref('d2', a ?? ''), ref('d2', b ?? ''), 'grey')).assembly,
      assembly,
    );
    expect(MAX_WIRES_PER_TERMINAL).toBe(2);
    expect(overloadedTerminals(three)).toEqual([{ ref: ref('d2', '13'), wires: 3 }]);
    expect(overloadedTerminals(assembly)).toEqual([]);
  });
});

describe('jumpers', () => {
  const blocks = build(
    ['terminal-block', onRail(0, 0)],
    ['terminal-block', onRail(0, 6.2)],
    ['terminal-block', onRail(0, 100)],
    ['terminal-block-pe', onRail(0, 12.4)],
    ['np9-green', onRail(0, 150)],
  );

  it('joins two neighbouring feed-through blocks', () => {
    const { assembly, added } = unwrap(addJumper(blocks, 'd2', 'd1'));
    expect(added).toEqual({ id: 'j1', from: 'd2', to: 'd1' });
    expect(assembly.jumpers).toEqual([added]);
  });

  it('refuses blocks that do not touch, earth blocks and other devices', () => {
    expect(addJumper(blocks, 'd1', 'd3')).toEqual({ ok: false, error: 'not-adjacent' });
    expect(addJumper(blocks, 'd1', 'd1')).toEqual({ ok: false, error: 'not-adjacent' });
    expect(addJumper(blocks, 'd2', 'd4')).toEqual({ ok: false, error: 'not-terminal-blocks' });
    expect(addJumper(blocks, 'd3', 'd5')).toEqual({ ok: false, error: 'not-terminal-blocks' });
    expect(addJumper(blocks, 'd1', 'd9')).toEqual({ ok: false, error: 'unknown-device' });
  });

  it('refuses the same jumper twice, in either direction', () => {
    const jumped = unwrap(addJumper(blocks, 'd1', 'd2')).assembly;
    expect(addJumper(jumped, 'd2', 'd1')).toEqual({ ok: false, error: 'duplicate-jumper' });
  });

  it('removes a jumper, and fails for an unknown one', () => {
    const jumped = unwrap(addJumper(blocks, 'd1', 'd2')).assembly;
    expect(unwrap(removeJumper(jumped, 'j1')).jumpers).toEqual([]);
    expect(removeJumper(jumped, 'j3')).toEqual({ ok: false, error: 'unknown-jumper' });
  });
});

describe('the mains feed', () => {
  it('is added once to an assembly that does not have it', () => {
    const fed = withFeed(EMPTY_ASSEMBLY);
    expect(fed.devices).toEqual([MAINS_FEED_DEVICE]);
    expect(withFeed(fed)).toBe(fed);
  });

  it('cannot be added, moved or removed', () => {
    const fed = withFeed(EMPTY_ASSEMBLY);
    expect(addDevice(fed, { type: 'mains-feed', at: onPlate(200, 200) }, PANEL)).toEqual({
      ok: false,
      error: 'fixed-device',
    });
    expect(moveDevice(fed, MAINS_FEED_DEVICE.id, onPlate(200, 200), PANEL)).toEqual({
      ok: false,
      error: 'fixed-device',
    });
    expect(removeDevice(fed, MAINS_FEED_DEVICE.id)).toEqual({ ok: false, error: 'fixed-device' });
  });

  it('can be wired like any other device', () => {
    const fed = withFeed(build(['mcb-2p', onRail(0, 0)]));
    const wired = addWire(fed, ref(MAINS_FEED_DEVICE.id, 'L'), ref('d1', '1'), 'brown');
    expect(wired.ok).toBe(true);
  });
});

describe('setDelay', () => {
  const timed = build(['timer-on', onRail(0, 0)], ['np9-green', onRail(0, 40)]);

  it('sets the delay of a timer relay, rounded to a tenth of a second', () => {
    const set = unwrap(setDelay(timed, 'd1', 4.56));
    expect(set.devices[0]?.settings).toEqual({ delayS: 4.6 });
  });

  it('refuses devices that are not timers, and delays out of range', () => {
    expect(setDelay(timed, 'd2', 3)).toEqual({ ok: false, error: 'not-a-timer' });
    expect(setDelay(timed, 'd9', 3)).toEqual({ ok: false, error: 'unknown-device' });
    expect(setDelay(timed, 'd1', 0)).toEqual({ ok: false, error: 'delay-out-of-range' });
    expect(setDelay(timed, 'd1', 1000)).toEqual({ ok: false, error: 'delay-out-of-range' });
    expect(setDelay(timed, 'd1', Number.NaN)).toEqual({ ok: false, error: 'delay-out-of-range' });
  });
});

describe('labels of new devices', () => {
  it('keeps clear of every name already in use, also inside a label with several names', () => {
    const panel = build(['np9-green', onRail(0, 0)]);
    const named = unwrap(renameDevice(panel, 'd1', 'S1/S2'));
    const added = unwrap(addDevice(named, { type: 'np9-red', at: onRail(0, 100) }, PANEL));
    expect(added.added.label).toBe('S3');
  });
});
