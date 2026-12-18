import { describe, expect, it } from 'vitest';
import { CATALOG, PARTS_BIN, deviceDef } from './index';
import { DEFAULT_DEVICE_STATE } from '../electrical';
import { DIN_MODULE } from '../geometry';
import type { DeviceType } from '../types';

const ALL_TYPES = Object.keys(CATALOG) as DeviceType[];

describe('catalog', () => {
  it('registers every device under its own type', () => {
    for (const type of ALL_TYPES) {
      expect(deviceDef(type).type).toBe(type);
    }
  });

  it('offers every device in the parts bin exactly once, except the fixed ones', () => {
    const movable = ALL_TYPES.filter((type) => deviceDef(type).fixed !== true);
    expect([...PARTS_BIN].sort()).toEqual(movable.sort());
    expect(deviceDef('mains-feed').fixed).toBe(true);
  });

  it.each(ALL_TYPES)('%s only links, loads and feeds its own terminals', (type) => {
    const def = deviceDef(type);
    const own = new Set(def.terminals.map((terminal) => terminal.id));
    const everyState = [
      DEFAULT_DEVICE_STATE,
      {
        ...DEFAULT_DEVICE_STATE,
        actuated: (def.actuators ?? []).map((actuator) => actuator.id),
        energized: (def.loads ?? []).map((load) => load.id),
        sinceS: 0,
      },
    ];
    const linked = [
      ...everyState.flatMap((state) => def.links?.(state, {}) ?? []),
      ...(def.bridges ?? []),
    ].flat();
    const loaded = (def.loads ?? []).flatMap((load) => [load.a, load.b]);
    const source = def.source;
    const fed = source === undefined ? [] : source.outputs.map((output) => output.terminal);
    const inputs = source?.kind === 'converter' ? source.inputs : [];
    for (const terminal of [...linked, ...loaded, ...fed, ...inputs]) {
      expect(own).toContain(terminal);
    }
  });

  it.each(ALL_TYPES)('%s has unique actuators, and a breaker lever among them', (type) => {
    const def = deviceDef(type);
    const ids = (def.actuators ?? []).map((actuator) => actuator.id);
    expect(new Set(ids).size).toBe(ids.length);
    if (def.breaker !== undefined) {
      expect(ids).toContain(def.breaker.lever);
    }
  });

  it.each(ALL_TYPES)('%s has unique terminal ids inside its body', (type) => {
    const def = deviceDef(type);
    const ids = def.terminals.map((terminal) => terminal.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const terminal of def.terminals) {
      expect(terminal.x).toBeGreaterThan(0);
      expect(terminal.x).toBeLessThan(def.width);
      expect(terminal.y).toBeGreaterThan(0);
      expect(terminal.y).toBeLessThan(def.height);
    }
  });

  it.each(ALL_TYPES)('%s says where its numbering comes from', (type) => {
    expect(deviceDef(type).numbering.source.length).toBeGreaterThan(10);
  });

  it.each(ALL_TYPES)('%s clips onto the rail within its own height', (type) => {
    const { mounting, height } = deviceDef(type);
    if (mounting.kind === 'rail') {
      expect(mounting.railOffset).toBeGreaterThan(0);
      expect(mounting.railOffset).toBeLessThan(height);
    }
  });

  it('gives modular devices whole DIN modules', () => {
    expect(deviceDef('mcb-2p').width).toBe(2 * DIN_MODULE);
    expect(deviceDef('np9-green').width).toBe(DIN_MODULE);
    expect(deviceDef('nd9-24v').width).toBe(DIN_MODULE);
  });

  it('numbers the push buttons like their contacts: NO 13-14, NC 11-12, light X1-X2', () => {
    const ids = (type: DeviceType) => deviceDef(type).terminals.map((terminal) => terminal.id);
    expect(ids('np9-green')).toEqual(expect.arrayContaining(['13', '14', 'X1', 'X2']));
    expect(ids('np9-red')).toEqual(expect.arrayContaining(['11', '12', 'X1', 'X2']));
  });

  it('mounts the station, the mains feed, the sensors and the limit switch on the plate, the rest on a rail', () => {
    const onPlate = ['push-button-station', 'mains-feed', 'sensor-2w', 'sensor-3w', 'limit-switch'];
    for (const type of ALL_TYPES) {
      const expected = onPlate.includes(type) ? 'plate' : 'rail';
      expect(deviceDef(type).mounting.kind).toBe(expected);
    }
  });

  it('names the wires of the three-wire sensor by colour: BN +, BU −, BK output', () => {
    const def = deviceDef('sensor-3w');
    expect(def.terminals.map((terminal) => terminal.id)).toEqual(['BN', 'BU', 'BK']);
    expect(def.loads).toEqual([{ id: 'BN-BU', kind: 'electronics', a: 'BN', b: 'BU', ratedV: 24 }]);
  });

  it('joins for good the clamps of a terminal block and the twin outputs of the power supply', () => {
    for (const type of ['terminal-block', 'terminal-block-pe'] as const) {
      expect(deviceDef(type).bridges).toEqual([
        ['1', '2'],
        ['1', '3'],
        ['2', '4'],
      ]);
    }
    expect(deviceDef('psu-24v').bridges).toEqual([
      ['+V1', '+V2'],
      ['-V1', '-V2'],
    ]);
    expect(deviceDef('relay-3co').bridges).toBeUndefined();
  });

  it('has the class timer: A1 S A2 above, one changeover 15-16-18 below, checked on a photo', () => {
    const def = deviceDef('timer');
    const row = (side: string) =>
      def.terminals.filter((terminal) => terminal.side === side).map((terminal) => terminal.id);
    expect([row('top'), row('bottom')]).toEqual([
      ['A1', 'S', 'A2'],
      ['15', '16', '18'],
    ]);
    expect(def.numbering.verified).toBe(true);
    expect(def.timer).toEqual({
      supply: 'A1-A2',
      trigger: 'S-A2',
      defaultMode: 'on-delay',
      defaultDelayS: 3,
    });
  });

  it.each(['nd9-24v', 'nd9-230v'] as const)(
    '%s lights its upper lamp between the top terminals and its lower lamp between the bottom ones',
    (type) => {
      const def = deviceDef(type);
      const row = (side: string) =>
        def.terminals.filter((terminal) => terminal.side === side).map((terminal) => terminal.id);
      expect([row('top'), row('bottom')]).toEqual([
        ['X1', 'X2'],
        ['X3', 'X4'],
      ]);
      expect(def.loads?.map((load) => [load.a, load.b])).toEqual([
        ['X1', 'X2'],
        ['X3', 'X4'],
      ]);
    },
  );

  it('has the single amber pilot of the class, a 230 V JD9 with one terminal above and one below', () => {
    const def = deviceDef('jd9-230v');
    expect(def.terminals.map((terminal) => [terminal.id, terminal.side])).toEqual([
      ['X1', 'top'],
      ['X2', 'bottom'],
    ]);
    expect(def.loads).toEqual([{ id: 'X1-X2', kind: 'lamp', a: 'X1', b: 'X2', ratedV: 230 }]);
    expect(PARTS_BIN).toContain('jd9-230v');
  });

  it.each(['terminal-block', 'terminal-block-pe'] as const)(
    '%s has four clamps, two at each end one behind the other, keeping 1 above and 2 below',
    (type) => {
      const def = deviceDef(type);
      const at = (side: string) =>
        def.terminals.filter((terminal) => terminal.side === side).map((terminal) => terminal.id);
      expect([at('top'), at('bottom')]).toEqual([
        ['1', '3'],
        ['4', '2'],
      ]);
      expect(new Set(def.terminals.map((terminal) => terminal.x)).size).toBe(1);
    },
  );
});
