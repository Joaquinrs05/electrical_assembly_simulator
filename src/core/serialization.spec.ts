import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  EMPTY_ASSEMBLY,
  addDevice,
  addJumper,
  addWire,
  setDelay,
  setTimerMode,
  withFeed,
} from './assembly';
import { PARTS_BIN, deviceDef } from './catalog';
import { addRail } from './layout';
import { ASSEMBLY_FORMAT_VERSION, parseAssembly, serializeAssembly } from './serialization';
import { WIRE_COLORS, type Assembly, type Mount } from './types';

function sample(): Assembly {
  let assembly = EMPTY_ASSEMBLY;
  const steps: { type: (typeof PARTS_BIN)[number]; at: Mount }[] = [
    { type: 'mcb-2p', at: { kind: 'rail', rail: 0, x: 0 } },
    { type: 'terminal-block', at: { kind: 'rail', rail: 0, x: 40 } },
    { type: 'terminal-block', at: { kind: 'rail', rail: 0, x: 46.2 } },
    { type: 'push-button-station', at: { kind: 'plate', x: 620, y: 330 } },
  ];
  for (const step of steps) {
    const result = addDevice(assembly, step);
    if (result.ok) {
      assembly = result.value.assembly;
    }
  }
  const wired = addWire(
    assembly,
    { device: 'd1', terminal: '2' },
    { device: 'd2', terminal: '1' },
    'brown',
  );
  const jumped = wired.ok ? addJumper(wired.value.assembly, 'd2', 'd3') : wired;
  if (!jumped.ok) {
    throw new Error(jumped.error);
  }
  return jumped.value.assembly;
}

function withRoot(change: (root: Record<string, unknown>) => void): string {
  const root = JSON.parse(serializeAssembly(sample())) as Record<string, unknown>;
  change(root);
  return JSON.stringify(root);
}

describe('serializeAssembly and parseAssembly', () => {
  it('round-trips an assembly with rail and plate devices, wires and jumpers', () => {
    const assembly = sample();
    expect(assembly.devices).toHaveLength(4);
    expect(assembly.wires).toHaveLength(1);
    expect(assembly.jumpers).toHaveLength(1);
    expect(parseAssembly(serializeAssembly(assembly))).toEqual({ ok: true, value: assembly });
  });

  it('writes the format version', () => {
    const root = JSON.parse(serializeAssembly(EMPTY_ASSEMBLY)) as Record<string, unknown>;
    expect(root['version']).toBe(ASSEMBLY_FORMAT_VERSION);
  });

  it('reads assemblies saved before the mains feed existed (version 1)', () => {
    const text = withRoot((root) => (root['version'] = 1));
    expect(parseAssembly(text)).toEqual({ ok: true, value: sample() });
  });

  it('round-trips the mains feed and the wires to it', () => {
    const fed = withFeed(sample());
    const wired = addWire(
      fed,
      { device: 'feed', terminal: 'L' },
      { device: 'd1', terminal: '1' },
      'brown',
    );
    if (!wired.ok) {
      throw new Error(wired.error);
    }
    const assembly = wired.value.assembly;
    expect(parseAssembly(serializeAssembly(assembly))).toEqual({ ok: true, value: assembly });
  });

  it('reads assemblies saved before devices had settings (version 2)', () => {
    const text = withRoot((root) => (root['version'] = 2));
    expect(parseAssembly(text)).toEqual({ ok: true, value: sample() });
  });

  it('round-trips the delay and the function set on a timer relay', () => {
    const placed = addDevice(EMPTY_ASSEMBLY, {
      type: 'timer',
      at: { kind: 'rail', rail: 0, x: 0 },
    });
    if (!placed.ok) {
      throw new Error(placed.error);
    }
    const delayed = setDelay(placed.value.assembly, 'd1', 7.5);
    const timed = delayed.ok ? setTimerMode(delayed.value, 'd1', 'off-delay') : delayed;
    if (!timed.ok) {
      throw new Error(timed.error);
    }
    expect(timed.value.devices[0]?.settings).toEqual({ delayS: 7.5, mode: 'off-delay' });
    expect(parseAssembly(serializeAssembly(timed.value))).toEqual({ ok: true, value: timed.value });
  });

  it('reads the 24 V and 230 V pilots of version 9 as the ones for both voltages', () => {
    const old = (type: string, x: number) => ({
      id: `${type}-${String(x)}`,
      type,
      label: `H${String(x)}`,
      mount: { kind: 'rail', rail: 0, x },
    });
    const text = JSON.stringify({
      version: 9,
      devices: [old('nd9-24v', 0), old('nd9-230v', 20), old('jd9-230v', 40)],
      wires: [],
      jumpers: [],
    });
    const result = parseAssembly(text);
    expect(result.ok ? result.value.devices.map((device) => device.type) : result.error).toEqual([
      'nd9',
      'nd9',
      'jd9',
    ]);
  });

  it('refuses text that is not JSON', () => {
    expect(parseAssembly('{ not json')).toEqual({ ok: false, error: 'invalid-json' });
  });

  it('refuses another format version', () => {
    expect(parseAssembly(withRoot((root) => (root['version'] = 11)))).toEqual({
      ok: false,
      error: 'unsupported-version',
    });
    expect(parseAssembly('[]')).toEqual({ ok: false, error: 'invalid-shape' });
  });

  it('refuses a device type the catalog does not know', () => {
    const text = withRoot((root) => {
      const devices = root['devices'] as Record<string, unknown>[];
      devices[0] = { ...devices[0], type: 'flux-capacitor' };
    });
    expect(parseAssembly(text)).toEqual({ ok: false, error: 'unknown-device-type' });
  });

  it.each([
    ['devices that are not a list', (root: Record<string, unknown>) => (root['devices'] = {})],
    [
      'a device without a label',
      (root: Record<string, unknown>) => {
        const devices = root['devices'] as Record<string, unknown>[];
        devices[0] = { ...devices[0], label: 7 };
      },
    ],
    [
      'a mount of an unknown kind',
      (root: Record<string, unknown>) => {
        const devices = root['devices'] as Record<string, unknown>[];
        devices[0] = { ...devices[0], mount: { kind: 'wall', x: 0, y: 0 } };
      },
    ],
    [
      'a rail the panel does not have',
      (root: Record<string, unknown>) => {
        const devices = root['devices'] as Record<string, unknown>[];
        devices[0] = { ...devices[0], mount: { kind: 'rail', rail: 9, x: 0 } };
      },
    ],
    [
      'a plate mount without coordinates',
      (root: Record<string, unknown>) => {
        const devices = root['devices'] as Record<string, unknown>[];
        devices[3] = { ...devices[3], mount: { kind: 'plate', x: 'left' } };
      },
    ],
    [
      'a wire colour outside the palette',
      (root: Record<string, unknown>) => {
        const wires = root['wires'] as Record<string, unknown>[];
        wires[0] = { ...wires[0], color: 'pink' };
      },
    ],
    [
      'a wire end that is not a terminal reference',
      (root: Record<string, unknown>) => {
        const wires = root['wires'] as Record<string, unknown>[];
        wires[0] = { ...wires[0], from: 'Q1:2' };
      },
    ],
    [
      'a timer function the timer does not have',
      (root: Record<string, unknown>) => {
        const devices = root['devices'] as Record<string, unknown>[];
        devices[0] = { ...devices[0], settings: { mode: 'flash' } };
      },
    ],
    [
      'settings that are not a number of seconds',
      (root: Record<string, unknown>) => {
        const devices = root['devices'] as Record<string, unknown>[];
        devices[0] = { ...devices[0], settings: { delayS: 'tres' } };
      },
    ],
    [
      'a jumper without both ends',
      (root: Record<string, unknown>) => (root['jumpers'] = [{ id: 'j1', from: 'd2' }]),
    ],
    [
      'two devices with the same id',
      (root: Record<string, unknown>) => {
        const devices = root['devices'] as Record<string, unknown>[];
        devices[1] = { ...devices[1], id: 'd1' };
      },
    ],
  ])('refuses %s', (_name, change) => {
    expect(parseAssembly(withRoot(change))).toEqual({ ok: false, error: 'invalid-shape' });
  });

  it.each([
    [
      'a wire to a device that is not there',
      (root: Record<string, unknown>) => {
        const wires = root['wires'] as Record<string, unknown>[];
        wires[0] = { ...wires[0], to: { device: 'd42', terminal: '1' } };
      },
    ],
    [
      'a wire to a terminal the device does not have',
      (root: Record<string, unknown>) => {
        const wires = root['wires'] as Record<string, unknown>[];
        wires[0] = { ...wires[0], to: { device: 'd2', terminal: 'A1' } };
      },
    ],
    [
      'a jumper to a device that is not there',
      (root: Record<string, unknown>) => (root['jumpers'] = [{ id: 'j1', from: 'd2', to: 'd42' }]),
    ],
  ])('refuses %s', (_name, change) => {
    expect(parseAssembly(withRoot(change))).toEqual({ ok: false, error: 'dangling-reference' });
  });

  it('round-trips any assembly built with valid operations, on any fitted plate', () => {
    const typeArb = fc.constantFrom(...PARTS_BIN);
    const placeArb = fc.record({
      type: typeArb,
      rail: fc.integer({ min: 0, max: 1 }),
      x: fc.integer({ min: 0, max: 760 }),
      y: fc.integer({ min: 0, max: 600 }),
    });
    const wireArb = fc.record({
      a: fc.nat(),
      b: fc.nat(),
      ta: fc.nat(),
      tb: fc.nat(),
      color: fc.constantFrom(...WIRE_COLORS),
    });
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.array(placeArb, { maxLength: 12 }),
        fc.array(wireArb, { maxLength: 12 }),
        (secondRail, places, wires) => {
          const added = secondRail ? addRail(EMPTY_ASSEMBLY) : null;
          const plate: Assembly = added?.ok === true ? added.value.assembly : EMPTY_ASSEMBLY;
          const assembly = wires.reduce(
            (current, wire) => tryWire(current, wire),
            places.reduce((current, place) => tryPlace(current, place), plate),
          );
          expect(parseAssembly(serializeAssembly(assembly))).toEqual({ ok: true, value: assembly });
        },
      ),
    );
  });
});

function tryPlace(
  assembly: Assembly,
  place: { type: (typeof PARTS_BIN)[number]; rail: number; x: number; y: number },
): Assembly {
  const at: Mount =
    deviceDef(place.type).mounting.kind === 'rail'
      ? { kind: 'rail', rail: place.rail, x: place.x }
      : { kind: 'plate', x: place.x, y: place.y };
  const result = addDevice(assembly, { type: place.type, at });
  return result.ok ? result.value.assembly : assembly;
}

function tryWire(
  assembly: Assembly,
  wire: { a: number; b: number; ta: number; tb: number; color: (typeof WIRE_COLORS)[number] },
): Assembly {
  const from = assembly.devices[wire.a % Math.max(1, assembly.devices.length)];
  const to = assembly.devices[wire.b % Math.max(1, assembly.devices.length)];
  if (from === undefined || to === undefined) {
    return assembly;
  }
  const fromTerminals = deviceDef(from.type).terminals;
  const toTerminals = deviceDef(to.type).terminals;
  const ta = fromTerminals[wire.ta % fromTerminals.length]?.id ?? '';
  const tb = toTerminals[wire.tb % toTerminals.length]?.id ?? '';
  const result = addWire(
    assembly,
    { device: from.id, terminal: ta },
    { device: to.id, terminal: tb },
    wire.color,
  );
  return result.ok ? result.value.assembly : assembly;
}
