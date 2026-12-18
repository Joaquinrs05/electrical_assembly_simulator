import { describe, expect, it } from 'vitest';
import { EMPTY_ASSEMBLY, addDevice, addWire, withFeed } from './assembly';
import { fitExtra } from './extras';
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

  it('round-trips the extras fitted on the panel', () => {
    const fitted = fitExtra(withFeed(EMPTY_ASSEMBLY), 'second-duct');
    if (!fitted.ok) {
      throw new Error(fitted.error);
    }
    expect(JSON.parse(serializeAssembly(fitted.value))).toMatchObject({ extras: ['second-duct'] });
    expect(parseAssembly(serializeAssembly(fitted.value))).toEqual({
      ok: true,
      value: fitted.value,
    });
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
    expect(used.ok && used.value.extras).toEqual(['lower-rail']);
    const unused = parseAssembly(onLower(0));
    expect(unused.ok && unused.value.extras).toBeUndefined();
  });

  it('reads the extras listed by versions 5 and 6, which have no LOGO yet', () => {
    for (const version of [5, 6]) {
      const text = JSON.stringify({
        version,
        devices: [
          { id: 'd1', type: 'mcb-2p', label: 'Q1', mount: { kind: 'rail', rail: 0, x: 0 } },
        ],
        wires: [],
        jumpers: [],
        extras: ['second-duct'],
      });
      const read = parseAssembly(text);
      expect(read.ok && read.value.extras).toEqual(['second-duct']);
      expect(read.ok && read.value.devices[0]?.settings).toBeUndefined();
    }
  });

  it('refuses devices on a rail that is not fitted, and extras the panel does not have', () => {
    const text = (extras: unknown) =>
      JSON.stringify({
        version: ASSEMBLY_FORMAT_VERSION,
        devices: [
          { id: 'd1', type: 'mcb-2p', label: 'Q1', mount: { kind: 'rail', rail: 1, x: 0 } },
        ],
        wires: [],
        jumpers: [],
        extras,
      });
    expect(parseAssembly(text([]))).toEqual({ ok: false, error: 'invalid-shape' });
    expect(parseAssembly(text(['third-rail']))).toEqual({ ok: false, error: 'invalid-shape' });
    expect(parseAssembly(text(['lower-rail'])).ok).toBe(true);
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
});
