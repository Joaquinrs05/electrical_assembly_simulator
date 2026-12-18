import { describe, expect, it } from 'vitest';
import { readSchematic, type Schematic } from './schematic';
import { START_STOP, cad, junction, path, symbol, wire } from './test-cad';

function read(text: string): Schematic {
  const result = readSchematic(text);
  if (!result.ok) {
    throw new Error(`Expected a schematic, got ${JSON.stringify(result.error)}`);
  }
  return result.value;
}

/** Each net as its pins written 'label:pin', sorted, with the nets sorted too. */
function nets(schematic: Schematic): string[][] {
  const byNet = new Map<number, string[]>();
  for (const placed of schematic.symbols) {
    for (const pin of placed.pins) {
      byNet.set(pin.net, [...(byNet.get(pin.net) ?? []), `${placed.label}:${pin.name}`]);
    }
  }
  return [...byNet.values()]
    .map((pins) => pins.sort())
    .sort((a, b) => (a.join() < b.join() ? -1 : 1));
}

describe('readSchematic: symbols', () => {
  it('reads each symbol with its label, its pins where they are drawn and its settings', () => {
    const schematic = read(START_STOP);
    const coil = schematic.symbols.find((placed) => placed.def.kind === 'coil');
    expect(coil?.label).toBe('-K1');
    expect(coil?.pins.map((pin) => [pin.name, pin.at])).toEqual([
      ['A1', { x: 30, y: 100 }],
      ['A2', { x: 30, y: 112 }],
    ]);
    const lamp = schematic.symbols.find((placed) => placed.def.kind === 'lamp');
    expect(lamp?.settings).toEqual(['0']);
  });

  it('skips the title block and keeps the wires and junction points', () => {
    const schematic = read(START_STOP);
    expect(schematic.symbols.map((placed) => placed.code)).not.toContain(20000);
    expect(schematic.symbols).toHaveLength(9);
    expect(schematic.junctions).toContainEqual({ x: 30, y: 76 });
    expect(schematic.wires.length).toBeGreaterThan(10);
  });

  it('places the pins of the power supply, the breaker and the main contacts on their grid', () => {
    const schematic = read(
      cad(
        symbol(3014, '-V', ['1', '2', '3', '4', 'PE'], [30, 30]),
        symbol(6008, '-Q', ['1', '3', '2', '4'], [60, 30]),
        symbol(2001, '-KM1', ['1', '3', '5', '2', '4', '6'], [90, 30]),
        symbol(7507, '-B1', ['+', '-', 'S'], [120, 30]),
      ),
    );
    const pins = schematic.symbols.map((placed) =>
      placed.pins.map((pin) => `${pin.name}@${String(pin.at.x)},${String(pin.at.y)}`),
    );
    expect(pins).toEqual([
      ['1@30,30', '2@36,30', '3@30,48', '4@36,48'],
      ['1@60,30', '3@66,30', '2@60,51', '4@66,51'],
      ['1@90,30', '3@96,30', '5@102,30', '2@90,42', '4@96,42', '6@102,42'],
      ['+@120,30', '-@120,42', 'S@129,36'],
    ]);
  });

  it('names the pins of the line and neutral symbols, which the file leaves unnamed', () => {
    const schematic = read(START_STOP);
    const supply = schematic.symbols.filter((placed) => placed.label === '-X');
    expect(supply.map((placed) => placed.pins.map((pin) => pin.name))).toEqual([['L'], ['N']]);
  });
});

describe('readSchematic: nets', () => {
  it('joins the pins through wires and junction points', () => {
    expect(nets(read(START_STOP))).toEqual([
      ['-H1:X1', '-K1:14'],
      ['-H1:X2', '-V:2', '-X:N'],
      ['-K1:13', '-M:13', '-P:12'],
      ['-K1:13', '-V:1', '-X:L'],
      ['-K1:14', '-K1:A1', '-M:14'],
      ['-K1:A2', '-V:4'],
      ['-P:11', '-V:3'],
    ]);
  });

  it('joins a wire that ends in the middle of another only at a junction point', () => {
    const lamps = (withJunction: readonly string[]) =>
      cad(
        symbol(9008, '-H1', ['X1', 'X2'], [10, 20]),
        symbol(9008, '-H2', ['X1', 'X2'], [30, 20]),
        ...path([10, 20], [10, 10], [50, 10]),
        ...path([30, 10], [30, 20]),
        ...withJunction,
      );
    const apart = nets(read(lamps([])));
    expect(apart).toContainEqual(['-H1:X1']);
    expect(apart).toContainEqual(['-H2:X1']);
    expect(nets(read(lamps([junction([30, 10])])))).toContainEqual(['-H1:X1', '-H2:X1']);
  });

  it('does not join wires that only cross', () => {
    const crossing = cad(
      symbol(9008, '-H1', ['X1', 'X2'], [10, 40]),
      symbol(9008, '-H2', ['X1', 'X2'], [40, 10]),
      ...path([10, 40], [10, 25], [60, 25]),
      ...path([40, 22], [40, 30]),
    );
    expect(nets(read(crossing))).toContainEqual(['-H1:X1']);
  });

  it('gives every wire the net of the pins it reaches', () => {
    const schematic = read(START_STOP);
    const lampWire = schematic.wires.find(
      (wire) => wire.from.x === 80 && wire.from.y === 52 && wire.to.y === 60,
    );
    const lamp = schematic.symbols.find((placed) => placed.label === '-H1');
    expect(lampWire?.net).toBe(lamp?.pins[0]?.net);
  });
});

describe('readSchematic: the single-phase supply and other wires', () => {
  /** One symbol that gives L and N, feeding a lamp through two kinds of wire, 4000 and 4019. */
  const SINGLE_PHASE = cad(
    symbol(3003, '-X', [], [10, 20]),
    symbol(9008, '-H1', ['X1', 'X2'], [40, 30]),
    wire(4000, [10, 20], [40, 20]),
    wire(4000, [40, 20], [40, 30]),
    wire(4009, [10, 14], [50, 14]),
    wire(4019, [50, 14], [50, 42]),
    wire(4019, [50, 42], [40, 42]),
  );

  it('reads the single-phase supply symbol, which gives L and N at once', () => {
    const schematic = read(SINGLE_PHASE);
    const supply = schematic.symbols.find((placed) => placed.code === 3003);
    expect(supply?.pins.map((pin) => [pin.name, pin.at])).toEqual([
      ['L', { x: 10, y: 20 }],
      ['N', { x: 10, y: 14 }],
    ]);
  });

  it('joins pins through every kind of wire, 4019 included', () => {
    expect(nets(read(SINGLE_PHASE))).toEqual([
      ['-H1:X1', '-X:L'],
      ['-H1:X2', '-X:N'],
    ]);
  });
});

describe('readSchematic: errors', () => {
  it('refuses a file that is not from CADe_SIMU', () => {
    expect(readSchematic('hello')).toEqual({ ok: false, error: { kind: 'not-cade-simu' } });
  });

  it('refuses a broken file', () => {
    const broken = START_STOP.slice(0, START_STOP.length / 2);
    expect(readSchematic(broken)).toEqual({ ok: false, error: { kind: 'malformed' } });
    expect(readSchematic('CADe_SIMU*')).toEqual({ ok: false, error: { kind: 'malformed' } });
    for (const record of [
      '0*abc#-K1##A1#*1#',
      '0*9000#-K1##A1#A2#*1*1#',
      '0*9000#-K1##A1#*1*x*2#',
    ]) {
      expect(readSchematic(cad(record))).toEqual({ ok: false, error: { kind: 'malformed' } });
    }
  });

  it('reads a record that keeps text after its last number, like the LOGO with its address', () => {
    const logo = symbol(10202, 'LOGO', [], [10, 10]).replace(
      /0#$/,
      '4#192.128.000.001 1 4000##########',
    );
    const read = readSchematic(cad(logo));
    expect(read.ok && read.value.symbols.map((placed) => placed.def.kind)).toEqual(['logo']);
  });

  it('names a symbol it does not know, such as the motor', () => {
    expect(readSchematic(cad(symbol(1000, '-M', ['U1', 'V1', 'W1', 'PE'], [10, 10])))).toEqual({
      ok: false,
      error: { kind: 'unknown-symbol', code: 1000, label: '-M' },
    });
  });

  it('refuses a file without symbols', () => {
    expect(readSchematic(cad(...path([0, 0], [10, 0])))).toEqual({
      ok: false,
      error: { kind: 'empty' },
    });
  });
});
