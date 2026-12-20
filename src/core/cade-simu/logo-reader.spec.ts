import { describe, expect, it } from 'vitest';
import { buildCircuit, type Circuit, type CircuitDevice } from './circuit';
import { readSchematic } from './schematic';
import { LOGO_LAMP } from './test-cad';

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

/** The terminals on each net of a part of a device, written 'device:pin', sorted. */
function netsAround(circuit: Circuit, device: string, pins: readonly string[]): string[][] {
  const owner = circuit.devices.findIndex(
    (candidate) =>
      candidate.name === device || (candidate.name === '' && candidate.kind === device),
  );
  const element = circuit.elements.find(
    (candidate) => candidate.device === owner && candidate.pins.join() === pins.join(),
  );
  return (element?.nets ?? []).map((net) =>
    circuit.elements
      .flatMap((other) => {
        const who = circuit.devices[other.device];
        const name = who === undefined || who.name === '' ? (who?.kind ?? '?') : who.name;
        return other.nets.flatMap((at, index) =>
          at === net ? [`${name}:${other.pins[index] ?? '?'}`] : [],
        );
      })
      .sort(),
  );
}

describe('buildCircuit: a LOGO', () => {
  const circuit = circuitOf(LOGO_LAMP);

  it('reads the LOGO as its CPU and its four relay outputs, a 230RCE on the mains', () => {
    const logo = named(circuit, 'LOGO');
    expect(logo.kind).toBe('logo');
    expect(logo.types).toEqual(['logo-230rce']);
    const parts = logo.elements.map((index) => circuit.elements[index]);
    expect(parts.map((part) => [part?.kind, part?.pins.join(' ')])).toEqual([
      ['logo-cpu', 'P1 P2 I1 I2 I3 I4 I5 I6 I7 I8'],
      ['logo-output', 'Q1.1 Q1.2'],
      ['logo-output', 'Q2.1 Q2.2'],
      ['logo-output', 'Q3.1 Q3.2'],
      ['logo-output', 'Q4.1 Q4.2'],
    ]);
  });

  it('feeds P1 from the line when the schematic leaves it free, as the LOGO needs on the panel', () => {
    const [p1, p2, i1] = netsAround(circuit, 'LOGO', [
      'P1',
      'P2',
      'I1',
      'I2',
      'I3',
      'I4',
      'I5',
      'I6',
      'I7',
      'I8',
    ]);
    expect(p1).toEqual(['LOGO:P1', 'LOGO:Q1.1', 'S1:13', 'breaker:2']);
    expect(p2).toEqual(['H1:X2', 'LOGO:P2', 'breaker:4']);
    expect(i1).toEqual(['LOGO:I1', 'S1:14']);
  });

  it('rates a lamp on a LOGO output at 230 V when the output switches the line', () => {
    expect(named(circuit, 'H1').types).toEqual(['nd9', 'jd9', 'np9-green', 'np9-red']);
  });
});
