import { describe, expect, it } from 'vitest';
import { buildCircuit, type Circuit, type CircuitDevice } from './circuit';
import { readSchematic } from './schematic';
import {
  CONTACTOR,
  START_STOP,
  TIMED_SENSOR,
  TIMER_COMMONS,
  TIMER_TWO_SUPPLIES,
  cad,
  timerPair,
  path,
  symbol,
} from './test-cad';

function circuitOf(text: string): Circuit {
  const schematic = readSchematic(text);
  if (!schematic.ok) {
    throw new Error(`Expected a schematic, got ${JSON.stringify(schematic.error)}`);
  }
  return buildCircuit(schematic.value);
}

function named(circuit: Circuit, name: string): CircuitDevice {
  const found = circuit.devices.find((candidate) => candidate.name === name);
  if (found === undefined) {
    throw new Error(`No device ${name}`);
  }
  return found;
}

/** The terminals of one net, written 'device:pin' (or 'kind:pin' for unnamed devices), sorted. */
function terminalsOf(circuit: Circuit, net: number): string[] {
  return circuit.elements
    .flatMap((element) => {
      const owner = circuit.devices[element.device];
      const who = owner === undefined || owner.name === '' ? (owner?.kind ?? '?') : owner.name;
      return element.nets.flatMap((at, index) =>
        at === net ? [`${who}:${element.pins[index] ?? '?'}`] : [],
      );
    })
    .sort();
}

/** The nets of a device's element, as their terminals. Unnamed devices go by their kind. */
function netsAround(circuit: Circuit, device: string, pins: readonly string[]): string[][] {
  const owner = circuit.devices.findIndex(
    (candidate) =>
      candidate.name === device || (candidate.name === '' && candidate.kind === device),
  );
  const element = circuit.elements.find(
    (candidate) => candidate.device === owner && candidate.pins.join() === pins.join(),
  );
  return (element?.nets ?? []).map((net) => terminalsOf(circuit, net));
}

describe('buildCircuit: devices', () => {
  it('groups the symbols by label into the devices of the schematic', () => {
    const circuit = circuitOf(START_STOP);
    expect(circuit.devices.map((device) => [device.name, device.kind, device.added])).toEqual([
      ['', 'mains', false],
      ['V', 'power-supply', false],
      ['P', 'button', false],
      ['M', 'button', false],
      ['K1', 'relay', false],
      ['H1', 'lamp', false],
      ['', 'breaker', true],
    ]);
    const relay = named(circuit, 'K1');
    expect(relay.label).toBe('-K1');
    const parts = relay.elements.map((index) => circuit.elements[index]);
    expect(parts.map((element) => [element?.kind, element?.contact])).toEqual([
      ['coil', null],
      ['contact', 'no'],
      ['contact', 'no'],
    ]);
  });

  it('says which class devices can play each part', () => {
    const circuit = circuitOf(START_STOP);
    expect(named(circuit, 'P').types).toEqual(['np9-red', 'push-button-station']);
    expect(named(circuit, 'M').types).toEqual(['np9-green', 'push-button-station']);
    expect(named(circuit, 'K1').types).toEqual(['relay-2co', 'relay-3co']);
    expect(named(circuit, 'V').types).toEqual(['psu-24v']);
  });

  it('asks for a 230 V pilot where the lamp hangs from L and N, and a 24 V one on the supply', () => {
    expect(named(circuitOf(START_STOP), 'H1').types).toEqual(['nd9-230v', 'jd9-230v']);
    expect(named(circuitOf(TIMED_SENSOR), 'H1').types).toEqual(['nd9-24v', 'np9-green', 'np9-red']);
  });

  it('reads the timer relay with its mode and its delay, and the three-wire sensor', () => {
    const circuit = circuitOf(TIMED_SENSOR);
    const timer = named(circuit, 'KT1');
    expect([timer.kind, timer.types, timer.delayS]).toEqual(['timer-off', ['timer'], 5]);
    const contact = circuit.elements[timer.elements[1] ?? -1];
    expect([contact?.kind, contact?.contact, contact?.timer]).toEqual([
      'timed-contact',
      'nc',
      'off-delay',
    ]);
    expect(named(circuit, 'B1').types).toEqual(['sensor-3w']);
  });

  it('makes a contactor of a coil with main contacts, fed at 230 V', () => {
    const contactor = named(circuitOf(CONTACTOR), 'KM1');
    expect([contactor.kind, contactor.types]).toEqual(['contactor', ['contactor']]);
  });
});

describe('buildCircuit: nets', () => {
  it('gives the A1 of an off-delay timer on the mains the L after the breaker', () => {
    const circuit = circuitOf(
      cad(
        symbol(3000, '-X', [], [10, 10]),
        symbol(3001, '-X', [], [10, 20]),
        symbol(8000, '-M', ['13', '14'], [30, 40]),
        symbol(9005, '-KT1', ['A1', 'A2', '0', '2'], [30, 60]),
        ...path([10, 10], [30, 10], [30, 40]),
        ...path([10, 20], [50, 20]),
        ...path([30, 52], [30, 60]),
        ...path([30, 72], [30, 80], [50, 80], [50, 20]),
      ),
    );
    const coil = circuit.elements.find((element) => element.kind === 'coil');
    expect((coil?.nets ?? []).map((net) => terminalsOf(circuit, net))).toEqual([
      ['KT1:S', 'M:14'],
      ['KT1:A2', 'breaker:4'],
      ['KT1:A1', 'M:13', 'breaker:2'],
    ]);
  });

  it('leaves an on-delay timer coil on A1 and A2, as drawn', () => {
    const circuit = circuitOf(cad(symbol(9004, '-KT1', ['A1', 'A2', '0', '3'], [10, 10])));
    expect(circuit.elements.find((element) => element.kind === 'coil')?.pins).toEqual(['A1', 'A2']);
  });

  it('takes the signal of an off-delay timer to S, and gives A1 the + of its supply for good', () => {
    const circuit = circuitOf(TIMED_SENSOR);
    const coil = circuit.elements.find((element) => element.kind === 'coil');
    expect(coil?.pins).toEqual(['S', 'A2', 'A1']);
    expect((coil?.nets ?? []).map((net) => terminalsOf(circuit, net))).toEqual([
      ['B1:S', 'KT1:S'],
      ['B1:-', 'H1:X2', 'KT1:A2', 'V:4'],
      ['B1:+', 'KT1:55', 'KT1:A1', 'V:3'],
    ]);
  });

  it('takes both timed contacts of a timer from one common, the one further from the supply', () => {
    const circuit = circuitOf(TIMER_COMMONS);
    expect(netsAround(circuit, 'KT1', ['67', '68'])).toEqual([
      ['K1:14', 'KT1:55', 'KT1:67'],
      ['H2:X1', 'KT1:68'],
    ]);
    expect(netsAround(circuit, 'KT1', ['55', '56'])).toEqual([
      ['K1:14', 'KT1:55', 'KT1:67'],
      ['H1:X1', 'KT1:56'],
    ]);
    expect(netsAround(circuit, 'K1', ['13', '14'])[0]).toEqual(['K1:13', 'M:13', 'V:3']);
    expect(named(circuit, 'KT1').sharedCommon).toBe(true);
    expect(named(circuit, 'K1').sharedCommon).toBe(false);
  });

  it('leaves alone timed contacts that already share their common', () => {
    expect(named(circuitOf(TIMED_SENSOR), 'KT1').sharedCommon).toBe(false);
    const circuit = circuitOf(timerPair('plus'));
    expect(named(circuit, 'KT1').sharedCommon).toBe(false);
    expect(netsAround(circuit, 'KT1', ['55', '56'])[0]).toEqual([
      'KT1:55',
      'KT1:67',
      'M:13',
      'V:3',
    ]);
  });

  it('leaves apart timed contacts whose commons are not on one branch', () => {
    const circuit = circuitOf(timerPair('line'));
    expect(named(circuit, 'KT1').sharedCommon).toBe(false);
    expect(netsAround(circuit, 'KT1', ['67', '68'])[0]).toEqual(['KT1:67', 'M:13', 'V:3']);
  });

  it('leaves apart timed contacts on different supplies, which one changeover cannot join', () => {
    const circuit = circuitOf(TIMER_TWO_SUPPLIES);
    const commons = circuit.elements
      .filter((element) => element.kind === 'timed-contact')
      .map((element) => element.nets);
    expect(commons).toHaveLength(2);
    const [first = [], second = []] = commons;
    expect(first.some((net) => second.includes(net))).toBe(false);
    expect(named(circuit, 'T1').sharedCommon).toBe(false);
  });

  it('feeds the power supply through a breaker when the schematic draws none', () => {
    const circuit = circuitOf(START_STOP);
    expect(netsAround(circuit, 'breaker', ['1', '2'])).toEqual([
      ['breaker:1', 'mains:L'],
      ['K1:13', 'V:1', 'breaker:2'],
    ]);
    expect(netsAround(circuit, 'breaker', ['3', '4'])).toEqual([
      ['breaker:3', 'mains:N'],
      ['H1:X2', 'V:2', 'breaker:4'],
    ]);
  });

  it('keeps one breaker drawn twice, pairing its poles by the phase that reaches them', () => {
    const circuit = circuitOf(CONTACTOR);
    const breakers = circuit.devices.filter((device) => device.kind === 'breaker');
    expect(breakers.map((device) => [device.name, device.elements.length, device.added])).toEqual([
      ['Q', 2, false],
    ]);
    expect(netsAround(circuit, 'Q', ['3', '4'])).toEqual([
      ['Q:3', 'mains:L'],
      ['KM1:1', 'PARO:11', 'Q:4'],
    ]);
    expect(netsAround(circuit, 'Q', ['1', '2'])).toEqual([
      ['Q:1', 'mains:N'],
      ['H1:X2', 'KM1:A2', 'Q:2'],
    ]);
    const mains = circuit.devices.find((device) => device.kind === 'mains');
    expect(mains?.elements.map((index) => circuit.elements[index]?.kind)).toEqual([
      'line',
      'neutral',
    ]);
  });

  it('maps every net of the drawing to its net in the circuit, so wires can be marked', () => {
    const schematic = readSchematic(START_STOP);
    if (!schematic.ok) {
      throw new Error('Expected a schematic');
    }
    const circuit = buildCircuit(schematic.value);
    const lamp = schematic.value.symbols.find((placed) => placed.label === '-H1');
    const drawn = lamp?.pins[0]?.net ?? -1;
    expect(terminalsOf(circuit, circuit.drawnNets[drawn] ?? -1)).toEqual(['H1:X1', 'K1:14']);
  });

  it('pairs the poles of a breaker drawn upside down the second time', () => {
    const circuit = circuitOf(
      cad(
        symbol(3000, '-X', [], [10, 10]),
        symbol(3001, '-X', [], [10, 20]),
        symbol(6008, '-Q', ['1', '3', '2', '4'], [20, 30]),
        symbol(9008, '-H1', ['X1', 'X2'], [20, 60]),
        ...path([10, 10], [20, 10], [20, 30]),
        ...path([10, 20], [26, 20], [26, 30]),
        ...path([20, 51], [20, 60]),
        ...path([20, 72], [20, 80], [26, 80], [26, 51]),
        symbol(3000, '-X', [], [50, 90]),
        symbol(3001, '-X', [], [50, 100]),
        symbol(6008, '-Q', ['1', '3', '2', '4'], [60, 40]),
        symbol(9008, '-H2', ['X1', 'X2'], [60, 20]),
        ...path([50, 90], [60, 90], [60, 61]),
        ...path([50, 100], [66, 100], [66, 61]),
        ...path([60, 32], [60, 40]),
        ...path([60, 20], [60, 12], [72, 12], [72, 36], [66, 36], [66, 40]),
      ),
    );
    expect(netsAround(circuit, 'Q', ['1', '2'])).toEqual([
      ['Q:1', 'mains:L'],
      ['H1:X1', 'H2:X2', 'Q:2'],
    ]);
    expect(netsAround(circuit, 'Q', ['3', '4'])).toEqual([
      ['Q:3', 'mains:N'],
      ['H1:X2', 'H2:X1', 'Q:4'],
    ]);
  });
});

describe('buildCircuit: odd drawings', () => {
  it('keeps an unlabelled symbol as a device of its own', () => {
    const circuit = circuitOf(
      cad(symbol(9008, '', ['X1', 'X2'], [10, 10]), symbol(9008, '', ['X1', 'X2'], [30, 10])),
    );
    expect(circuit.devices.map((device) => [device.name, device.label])).toEqual([
      ['#0', ''],
      ['#1', ''],
    ]);
  });

  it('leaves the delay unknown when a timer coil has no seconds written', () => {
    const circuit = circuitOf(cad(symbol(9004, '-KT1', ['A1', 'A2'], [10, 10])));
    expect(named(circuit, 'KT1').delayS).toBeNull();
  });

  it('reads the two-wire sensor', () => {
    const circuit = circuitOf(cad(symbol(7506, '-B', ['1', '2'], [10, 10])));
    expect([named(circuit, 'B').kind, named(circuit, 'B').types]).toEqual([
      'sensor-2w',
      ['sensor-2w'],
    ]);
  });

  it('finds no class device for parts that cannot be one device', () => {
    const circuit = circuitOf(
      cad(
        symbol(9008, '-X1', ['X1', 'X2'], [10, 10]),
        symbol(6008, '-X1', ['1', '3', '2', '4'], [30, 10]),
      ),
    );
    expect(named(circuit, 'X1').types).toEqual([]);
  });

  it('takes L and N from the single-phase supply symbol, and feeds the rest through a breaker', () => {
    const circuit = circuitOf(
      cad(
        symbol(3003, '-X', [], [10, 20]),
        symbol(9008, '-H1', ['X1', 'X2'], [40, 30]),
        ...path([10, 20], [40, 20], [40, 30]),
        ...path([10, 14], [50, 14], [50, 42], [40, 42]),
      ),
    );
    const mains = circuit.devices.find((device) => device.kind === 'mains');
    expect(mains?.elements.map((index) => circuit.elements[index]?.kind)).toEqual([
      'line',
      'neutral',
    ]);
    expect(netsAround(circuit, 'breaker', ['1', '2'])).toEqual([
      ['breaker:1', 'mains:L'],
      ['H1:X1', 'breaker:2'],
    ]);
    expect(named(circuit, 'H1').types).toEqual(['nd9-230v', 'jd9-230v']);
  });
});
