import { describe, expect, it } from 'vitest';
import { MAINS_FEED_DEVICE } from './assembly';
import {
  INITIAL_SIM,
  actuate,
  deviceState,
  plugIn,
  resetSimulation,
  simulate,
  unplug,
  type SimState,
  type Simulation,
} from './simulator';
import type { Assembly, Device, DeviceType, TerminalRef, Wire } from './types';

function device(id: string, type: DeviceType): Device {
  return { id, type, label: id, mount: { kind: 'rail', rail: 0, x: 0 } };
}

function ref(text: string): TerminalRef {
  const [deviceId = '', terminal = ''] = text.split(':');
  return { device: deviceId, terminal };
}

function wires(...pairs: (readonly [string, string])[]): Wire[] {
  return pairs.map(([from, to], index) => ({
    id: `w${String(index + 1)}`,
    from: ref(from),
    to: ref(to),
    color: 'black',
  }));
}

const FEED = MAINS_FEED_DEVICE.id;

/** Mains → Q1 → power supply V1, as at the start of every relay exercise. */
const SUPPLY_WIRING: (readonly [string, string])[] = [
  [`${FEED}:L`, 'Q1:1'],
  [`${FEED}:N`, 'Q1:3'],
  ['Q1:2', 'V1:L'],
  ['Q1:4', 'V1:N'],
];

/** Test 1 of the design: an NO push button S1 lights a 24 V pilot light H1. */
const PILOT_CIRCUIT: Assembly = {
  devices: [
    MAINS_FEED_DEVICE,
    device('Q1', 'mcb-2p'),
    device('V1', 'psu-24v'),
    device('S1', 'np9-green'),
    device('H1', 'nd9-24v'),
  ],
  wires: wires(...SUPPLY_WIRING, ['V1:+V1', 'S1:13'], ['S1:14', 'H1:X1'], ['H1:X2', 'V1:-V1']),
  jumpers: [],
};

function withWires(assembly: Assembly, ...pairs: (readonly [string, string])[]): Assembly {
  const extra = wires(...pairs).map((wire, index) => ({
    ...wire,
    id: `x${String(index + 1)}`,
  }));
  return { ...assembly, wires: [...assembly.wires, ...extra] };
}

function press(assembly: Assembly, state: SimState, device: string, actuator: string): SimState {
  return actuate(assembly, state, { device, actuator, action: 'press' });
}

function release(assembly: Assembly, state: SimState, device: string, actuator: string): SimState {
  return actuate(assembly, state, { device, actuator, action: 'release' });
}

/** Plugged in, with the breaker switched on. */
function powered(assembly: Assembly): SimState {
  return press(assembly, plugIn(INITIAL_SIM), 'Q1', 'lever');
}

function isLit(simulation: Simulation, device: string, load: string): boolean {
  return simulation.lit.some((entry) => entry.device === device && entry.load === load);
}

describe('simulate: test 1, push button and 24 V pilot light', () => {
  it('lights the pilot while the button is held, and not before or after', () => {
    const on = powered(PILOT_CIRCUIT);
    expect(isLit(simulate(PILOT_CIRCUIT, on), 'H1', 'X1-X2')).toBe(false);
    const held = press(PILOT_CIRCUIT, on, 'S1', 'button');
    expect(isLit(simulate(PILOT_CIRCUIT, held), 'H1', 'X1-X2')).toBe(true);
    const letGo = release(PILOT_CIRCUIT, held, 'S1', 'button');
    expect(isLit(simulate(PILOT_CIRCUIT, letGo), 'H1', 'X1-X2')).toBe(false);
  });

  it('does nothing while the panel is unplugged or the breaker is off', () => {
    const held = press(PILOT_CIRCUIT, powered(PILOT_CIRCUIT), 'S1', 'button');
    expect(simulate(PILOT_CIRCUIT, unplug(held)).lit).toEqual([]);
    const breakerOff = press(PILOT_CIRCUIT, held, 'Q1', 'lever');
    expect(simulate(PILOT_CIRCUIT, breakerOff).lit).toEqual([]);
  });

  it('marks the potential of every live net', () => {
    const simulation = simulate(PILOT_CIRCUIT, powered(PILOT_CIRCUIT));
    const potentialOf = (text: string): readonly string[] => {
      const net = simulation.netOf.get(text);
      return net === undefined ? [] : (simulation.potentials[net] ?? []);
    };
    expect(potentialOf('Q1:2')).toEqual(['L']);
    expect(potentialOf('V1:N')).toEqual(['N']);
    expect(potentialOf('S1:13')).toEqual(['+24']);
    expect(potentialOf('H1:X2')).toEqual(['0V']);
    expect(potentialOf('H1:X1')).toEqual([]);
    expect(simulation.active).toEqual(['V1']);
  });

  it('needs both L and N at the power supply', () => {
    const noNeutral: Assembly = {
      ...PILOT_CIRCUIT,
      wires: PILOT_CIRCUIT.wires.filter(
        (wire) => wire.to.terminal !== 'N' || wire.to.device !== 'V1',
      ),
    };
    const held = press(noNeutral, powered(noNeutral), 'S1', 'button');
    expect(simulate(noNeutral, held).active).toEqual([]);
  });
});

describe('simulate: test 2, short circuits', () => {
  it('trips the breaker when L and N are joined after it', () => {
    const shorted = withWires(PILOT_CIRCUIT, ['Q1:2', 'Q1:4']);
    const simulation = simulate(shorted, powered(shorted));
    expect(simulation.events).toContainEqual(
      expect.objectContaining({ kind: 'tripped', device: 'Q1', between: ['L', 'N'] }),
    );
    expect(deviceState(simulation.state, 'Q1')).toEqual({ actuated: [], tripped: true, burnt: [] });
    expect(simulation.active).toEqual([]);
  });

  it('trips again when the breaker is switched back on with the short still there', () => {
    const shorted = withWires(PILOT_CIRCUIT, ['Q1:2', 'Q1:4']);
    const tripped = simulate(shorted, powered(shorted)).state;
    const rearmed = press(shorted, tripped, 'Q1', 'lever');
    expect(deviceState(rearmed, 'Q1').tripped).toBe(false);
    expect(deviceState(simulate(shorted, rearmed).state, 'Q1').tripped).toBe(true);
  });

  it('points at the terminals beyond the breaker, where the short is', () => {
    const shorted = withWires(PILOT_CIRCUIT, ['Q1:2', 'Q1:4']);
    const [event] = simulate(shorted, powered(shorted)).events;
    const keys =
      event?.kind === 'tripped' ? event.terminals.map((t) => `${t.device}:${t.terminal}`) : [];
    expect(keys).toEqual(expect.arrayContaining(['Q1:2', 'Q1:4', 'V1:L', 'V1:N']));
    expect(keys).not.toContain(`${FEED}:L`);
    expect(keys).not.toContain('Q1:1');
  });

  it('cuts the supply, without latching, when the short is before every breaker', () => {
    const shorted = withWires(PILOT_CIRCUIT, [`${FEED}:L`, `${FEED}:N`]);
    const simulation = simulate(shorted, powered(shorted));
    expect(simulation.supplyCut).toBe(true);
    expect(simulation.events).toContainEqual(
      expect.objectContaining({ kind: 'supply-cut', between: ['L', 'N'] }),
    );
    expect(deviceState(simulation.state, 'Q1').tripped).toBe(false);
    expect(simulation.potentials.every((potentials) => potentials.length === 0)).toBe(true);
  });

  it('makes the power supply protect itself when +V and −V are joined, and recover after', () => {
    const shorted = withWires(PILOT_CIRCUIT, ['V1:+V2', 'V1:-V2']);
    const held = press(shorted, powered(shorted), 'S1', 'button');
    const simulation = simulate(shorted, held);
    expect(simulation.protecting).toEqual(['V1']);
    expect(simulation.active).toEqual([]);
    expect(deviceState(simulation.state, 'Q1').tripped).toBe(false);
    expect(isLit(simulate(PILOT_CIRCUIT, simulation.state), 'H1', 'X1-X2')).toBe(true);
  });

  it('trips the breaker when 230 V reaches the 24 V circuit', () => {
    const mixed = withWires(PILOT_CIRCUIT, ['Q1:2', 'S1:13']);
    const simulation = simulate(mixed, powered(mixed));
    expect(simulation.events).toContainEqual(
      expect.objectContaining({ kind: 'tripped', device: 'Q1' }),
    );
  });
});

describe('simulate: test 3, pilot lights and their voltage', () => {
  /** H1 is a 24 V pilot light wired straight to 230 V after the breaker. */
  const wrongVoltage = withWires(PILOT_CIRCUIT, ['Q1:2', 'H1:X3'], ['Q1:4', 'H1:X4']);

  it('burns out a 24 V pilot light connected to 230 V', () => {
    const simulation = simulate(wrongVoltage, powered(wrongVoltage));
    expect(simulation.events).toContainEqual({
      kind: 'burnt',
      device: 'H1',
      load: 'X3-X4',
      volts: 230,
      ratedV: 24,
    });
    expect(deviceState(simulation.state, 'H1').burnt).toEqual(['X3-X4']);
  });

  it('keeps it burnt after the mistake is fixed, until the simulation is reset', () => {
    const burnt = simulate(wrongVoltage, powered(wrongVoltage)).state;
    const fixed = withWires(PILOT_CIRCUIT, ['V1:+V2', 'H1:X3'], ['H1:X4', 'V1:-V2']);
    expect(isLit(simulate(fixed, burnt), 'H1', 'X3-X4')).toBe(false);
    const fresh = powered(fixed);
    expect(isLit(simulate(fixed, fresh), 'H1', 'X3-X4')).toBe(true);
    expect(resetSimulation()).toEqual(INITIAL_SIM);
  });

  it('lights a 230 V pilot light at 230 V but not at 24 V', () => {
    const mains: Assembly = {
      devices: [
        MAINS_FEED_DEVICE,
        device('Q1', 'mcb-2p'),
        device('V1', 'psu-24v'),
        device('H2', 'nd9-230v'),
      ],
      wires: wires(
        ...SUPPLY_WIRING,
        ['Q1:2', 'H2:X1'],
        ['Q1:4', 'H2:X2'],
        ['V1:+V1', 'H2:X3'],
        ['V1:-V1', 'H2:X4'],
      ),
      jumpers: [],
    };
    const simulation = simulate(mains, powered(mains));
    expect(isLit(simulation, 'H2', 'X1-X2')).toBe(true);
    expect(isLit(simulation, 'H2', 'X3-X4')).toBe(false);
    expect(simulation.events).toEqual([]);
  });
});

describe('simulate: contacts, terminal blocks and jumpers', () => {
  /** The pilot is fed through X1 and X2 (joined by a jumper) and the NC red button S2. */
  const throughBlocks: Assembly = {
    devices: [
      ...PILOT_CIRCUIT.devices.filter((d) => d.id !== 'S1'),
      device('X1', 'terminal-block'),
      device('X2', 'terminal-block'),
      device('S2', 'np9-red'),
    ],
    wires: wires(
      ...SUPPLY_WIRING,
      ['V1:+V1', 'X1:1'],
      ['X2:2', 'S2:11'],
      ['S2:12', 'H1:X1'],
      ['H1:X2', 'V1:-V1'],
    ),
    jumpers: [{ id: 'j1', from: 'X1', to: 'X2' }],
  };

  it('passes current through an NC button until it is pressed', () => {
    const on = powered(throughBlocks);
    expect(isLit(simulate(throughBlocks, on), 'H1', 'X1-X2')).toBe(true);
    const pressed = press(throughBlocks, on, 'S2', 'button');
    expect(isLit(simulate(throughBlocks, pressed), 'H1', 'X1-X2')).toBe(false);
  });

  it('needs the jumper to cross from one terminal block to the next', () => {
    const noJumper = { ...throughBlocks, jumpers: [] };
    expect(isLit(simulate(noJumper, powered(noJumper)), 'H1', 'X1-X2')).toBe(false);
  });

  it('keeps the emergency stop open from one press to the next', () => {
    const station: Assembly = {
      devices: [
        ...PILOT_CIRCUIT.devices.filter((d) => d.id !== 'S1'),
        device('S3', 'push-button-station'),
      ],
      wires: wires(...SUPPLY_WIRING, ['V1:+V1', 'S3:31'], ['S3:32', 'H1:X1'], ['H1:X2', 'V1:-V1']),
      jumpers: [],
    };
    const on = powered(station);
    expect(isLit(simulate(station, on), 'H1', 'X1-X2')).toBe(true);
    const latched = release(station, press(station, on, 'S3', 'emergency'), 'S3', 'emergency');
    expect(isLit(simulate(station, latched), 'H1', 'X1-X2')).toBe(false);
    const turned = press(station, latched, 'S3', 'emergency');
    expect(isLit(simulate(station, turned), 'H1', 'X1-X2')).toBe(true);
  });
});

describe('actuate', () => {
  it('ignores devices and actuators that do not exist', () => {
    const on = powered(PILOT_CIRCUIT);
    expect(press(PILOT_CIRCUIT, on, 'Z9', 'button')).toBe(on);
    expect(press(PILOT_CIRCUIT, on, 'S1', 'lever')).toBe(on);
  });

  it('switches the breaker lever down and up', () => {
    const on = powered(PILOT_CIRCUIT);
    expect(deviceState(on, 'Q1').actuated).toEqual(['lever']);
    expect(deviceState(press(PILOT_CIRCUIT, on, 'Q1', 'lever'), 'Q1').actuated).toEqual([]);
    expect(release(PILOT_CIRCUIT, on, 'Q1', 'lever')).toBe(on);
  });
});
