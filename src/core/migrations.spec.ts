import { describe, expect, it } from 'vitest';
import { EMPTY_ASSEMBLY, addDevice, addWire, withFeed } from './assembly';
import { CLASS_PANEL } from './geometry';
import { addDuct, addRail, resizePlate } from './layout';
import { setRoute } from './routing';
import { ASSEMBLY_FORMAT_VERSION, parseAssembly, serializeAssembly } from './serialization';

describe('saved assemblies across versions', () => {
  it('reads the on-delay and off-delay timers of version 3 as the one timer set to each function', () => {
    const text = JSON.stringify({
      version: 3,
      devices: [
        { id: 'd1', type: 'timer-on', label: 'KT1', mount: { kind: 'rail', rail: 0, x: 0 } },
        {
          id: 'd2',
          type: 'timer-off',
          label: 'KT2',
          mount: { kind: 'rail', rail: 0, x: 20 },
          settings: { delayS: 5 },
        },
      ],
      wires: [],
      jumpers: [],
    });
    const parsed = parseAssembly(text);
    expect(
      parsed.ok && parsed.value.devices.map((placed) => [placed.type, placed.settings]),
    ).toEqual([
      ['timer', { mode: 'on-delay' }],
      ['timer', { delayS: 5, mode: 'off-delay' }],
    ]);
  });

  it('round-trips a plate laid out by the user', () => {
    const rail = addRail(withFeed(EMPTY_ASSEMBLY));
    const duct = rail.ok ? addDuct(rail.value.assembly, 25) : rail;
    const grown = duct.ok ? resizePlate(duct.value.assembly, { width: 1000, height: 700 }) : duct;
    if (!grown.ok) {
      throw new Error(grown.error);
    }
    expect(JSON.parse(serializeAssembly(grown.value))).toMatchObject({
      version: ASSEMBLY_FORMAT_VERSION,
      layout: { width: 1000, height: 700 },
    });
    expect(parseAssembly(serializeAssembly(grown.value))).toEqual({ ok: true, value: grown.value });
    const plain = withFeed(EMPTY_ASSEMBLY);
    expect(JSON.parse(serializeAssembly(plain))).not.toHaveProperty('layout');
  });

  it('turns the lower rail and the second duct of versions 5 to 7 into the plate they made', () => {
    for (const version of [5, 6, 7]) {
      const text = (extras: unknown) =>
        JSON.stringify({
          version,
          devices: [
            { id: 'd1', type: 'mcb-2p', label: 'Q1', mount: { kind: 'rail', rail: 1, x: 0 } },
          ],
          wires: [],
          jumpers: [],
          extras,
        });
      const read = parseAssembly(text(['lower-rail', 'second-duct']));
      expect(read.ok && read.value.layout).toEqual({
        width: 800,
        height: 600,
        rails: [...CLASS_PANEL.rails, { x: 40, y: 400, length: 520 }],
        ducts: [...CLASS_PANEL.ducts, { x: 20, y: 335, width: 760, height: 40 }],
      });
      expect(read.ok && read.value.devices[0]?.settings).toBeUndefined();
      expect(parseAssembly(text([]))).toEqual({ ok: false, error: 'invalid-shape' });
      expect(parseAssembly(text(['third-rail']))).toEqual({ ok: false, error: 'invalid-shape' });
    }
    const bare = parseAssembly(
      JSON.stringify({ version: 7, devices: [], wires: [], jumpers: [], extras: [] }),
    );
    expect(bare.ok && bare.value.layout).toBeUndefined();
  });

  it('keeps the lower rail of a version 4 panel only if devices are on it', () => {
    const onLower = (rail: number) =>
      JSON.stringify({
        version: 4,
        devices: [{ id: 'd1', type: 'mcb-2p', label: 'Q1', mount: { kind: 'rail', rail, x: 0 } }],
        wires: [],
        jumpers: [],
      });
    const used = parseAssembly(onLower(1));
    expect(used.ok && used.value.layout?.rails).toHaveLength(2);
    const unused = parseAssembly(onLower(0));
    expect(unused.ok && unused.value.layout).toBeUndefined();
  });

  it('refuses a plate that is not one, and devices on a rail it does not have', () => {
    const text = (layout: unknown, rail = 0) =>
      JSON.stringify({
        version: ASSEMBLY_FORMAT_VERSION,
        devices: [{ id: 'd1', type: 'mcb-2p', label: 'Q1', mount: { kind: 'rail', rail, x: 0 } }],
        wires: [],
        jumpers: [],
        layout,
      });
    const good = { width: 900, height: 600, rails: [{ x: 10, y: 100, length: 500 }], ducts: [] };
    expect(parseAssembly(text(good)).ok).toBe(true);
    expect(parseAssembly(text(good, 1))).toEqual({ ok: false, error: 'invalid-shape' });
    for (const bad of [
      'big',
      { ...good, width: -1 },
      { ...good, height: Number.NaN },
      { ...good, rails: 'one' },
      { ...good, rails: [{ x: 10, y: 100 }] },
      { ...good, ducts: [{ x: 0, y: 0, width: 100, height: 'tall' }] },
      { ...good, ducts: [null] },
    ]) {
      expect(parseAssembly(text(bad))).toEqual({ ok: false, error: 'invalid-shape' });
    }
  });

  it('round-trips the bends of a wire placed by hand', () => {
    const placed = addDevice(withFeed(EMPTY_ASSEMBLY), {
      type: 'mcb-2p',
      at: { kind: 'rail', rail: 0, x: 0 },
    });
    if (!placed.ok) {
      throw new Error(placed.error);
    }
    const wired = addWire(
      placed.value.assembly,
      { device: 'feed', terminal: 'L' },
      { device: 'd1', terminal: '1' },
      'brown',
    );
    const routed = wired.ok ? setRoute(wired.value.assembly, 'w1', [{ x: 40, y: 45 }]) : wired;
    if (!routed.ok) {
      throw new Error(routed.error);
    }
    expect(parseAssembly(serializeAssembly(routed.value))).toEqual({
      ok: true,
      value: routed.value,
    });
  });

  it('reads version 5, whose wires had no bends, and refuses bends that are not points', () => {
    const text = (version: number, route: unknown) =>
      JSON.stringify({
        version,
        devices: [
          { id: 'd1', type: 'mcb-2p', label: 'Q1', mount: { kind: 'rail', rail: 0, x: 0 } },
        ],
        wires: [
          {
            id: 'w1',
            from: { device: 'd1', terminal: '1' },
            to: { device: 'd1', terminal: '3' },
            color: 'black',
            route,
          },
        ],
        jumpers: [],
      });
    expect(parseAssembly(text(5, undefined)).ok).toBe(true);
    expect(parseAssembly(text(ASSEMBLY_FORMAT_VERSION, [{ x: 1, y: 2 }])).ok).toBe(true);
    expect(parseAssembly(text(ASSEMBLY_FORMAT_VERSION, [{ x: 'a', y: 2 }]))).toEqual({
      ok: false,
      error: 'invalid-shape',
    });
    expect(parseAssembly(text(ASSEMBLY_FORMAT_VERSION, 'up'))).toEqual({
      ok: false,
      error: 'invalid-shape',
    });
  });

  it('reads the LOGO of a version 8 panel, whose wiping relay had an R', () => {
    const at = { x: 0, y: 0 };
    const program = {
      blocks: [
        { id: 'B001', kind: 'input', inputs: [], params: { number: 1 }, at },
        { id: 'B002', kind: 'wiping', inputs: ['B001', null], params: { delayS: 3 }, at },
      ],
    };
    const read = parseAssembly(
      JSON.stringify({
        version: 8,
        devices: [
          {
            id: 'd1',
            type: 'logo-230rce',
            label: 'U1',
            mount: { kind: 'rail', rail: 0, x: 0 },
            settings: { program },
          },
        ],
        wires: [],
        jumpers: [],
      }),
    );
    expect(ASSEMBLY_FORMAT_VERSION).toBe(10);
    expect(read.ok && read.value.devices[0]?.settings?.program?.blocks[1]?.inputs).toEqual([
      'B001',
    ]);
  });
});
