import { buildCircuit, readSchematic, type Circuit, type Issue } from '../../../core';
import { START_STOP, TIMER_TWO_SUPPLIES } from '../../../core/cade-simu/test-cad';
import { cadErrorText, issueText, isWarning, seconds } from './issue-texts';

function circuitOf(text: string): Circuit {
  const schematic = readSchematic(text);
  if (!schematic.ok) {
    throw new Error('Expected a schematic');
  }
  return buildCircuit(schematic.value);
}

const circuit = circuitOf(START_STOP);
const index = (name: string) => circuit.devices.findIndex((device) => device.name === name);
const element = (name: string, kind: string) =>
  circuit.elements.findIndex(
    (candidate) => candidate.kind === kind && circuit.devices[candidate.device]?.name === name,
  );
const context = {
  circuit,
  labelOf: (id: string) => id,
  describe: (ref: { device: string; terminal: string }) => `${ref.device}:${ref.terminal}`,
  describeWire: (id: string) => (id === 'w3' ? 'K1:24 a H1:X1' : id),
};

describe('issue texts', () => {
  it('names a missing device and how to label it', () => {
    expect(issueText({ kind: 'missing-device', device: index('K1') }, context)).toBe(
      'Falta -K1 (relé): pon Relé 2 conmutados con zócalo o Relé 3 conmutados con zócalo y ponle la etiqueta K1.',
    );
    const breaker = circuit.devices.findIndex((device) => device.kind === 'breaker');
    expect(issueText({ kind: 'missing-device', device: breaker }, context)).toBe(
      'Falta el magnetotérmico de la alimentación: pon uno, y si hay varios deja solo uno.',
    );
  });

  it('says which terminals to join and which to separate', () => {
    const k24 = { device: 'K1', terminal: '24' };
    const x1 = { device: 'H1', terminal: 'X1' };
    expect(issueText({ kind: 'missing-join', net: 0, groups: [[k24], [x1]] }, context)).toBe(
      'Falta unir K1:24 con H1:X1.',
    );
    expect(issueText({ kind: 'wrong-join', nets: [0, 1], groups: [[k24], [x1]] }, context)).toBe(
      'K1:24 y H1:X1 están unidos, y en el esquema van separados.',
    );
  });

  it('tells the steps after which the panel behaves otherwise', () => {
    const button = element('M', 'button');
    const coil = element('K1', 'coil');
    const issue: Issue = {
      kind: 'behaviour',
      failure: {
        steps: [
          { kind: 'press', element: button, device: 'M', actuator: 'button' },
          { kind: 'release', element: button, device: 'M', actuator: 'button' },
          { kind: 'wait', seconds: 3.5 },
        ],
        afterS: 0.25,
        differences: [{ element: coil, expected: true, actual: false }],
        tripped: null,
      },
    };
    expect(issueText(issue, context)).toBe(
      'Tras pulsar -M, soltar -M, esperar 3,5 s (a los 0,25 s): -K1 debería estar activado y está en reposo.',
    );
  });

  it('points out the timer that is set to another delay, and the parts with no room', () => {
    expect(
      issueText(
        { kind: 'wrong-delay', device: index('K1'), panel: 'KT1', expectedS: 5, actualS: 3 },
        context,
      ),
    ).toBe('KT1 está a 3 s y el esquema pide 5 s.');
    expect(
      issueText(
        {
          kind: 'wrong-mode',
          device: index('K1'),
          panel: 'KT1',
          expected: 'off-delay',
          actual: 'on-delay',
        },
        context,
      ),
    ).toBe(
      'KT1 está puesto a la conexión y el esquema lo pide a la desconexión: gira su selector de función.',
    );
    expect(
      issueText({ kind: 'no-slot', element: element('K1', 'contact'), panel: 'K1' }, context),
    ).toBe('K1 no tiene sitio libre para el contacto NA 13-14 de -K1.');
  });

  it('explains that the class timer has one changeover', () => {
    const timers = circuitOf(TIMER_TWO_SUPPLIES);
    const contact = timers.elements.findIndex((candidate) => candidate.kind === 'timed-contact');
    expect(
      issueText(
        { kind: 'no-slot', element: contact, panel: 'T1' },
        { ...context, circuit: timers },
      ),
    ).toBe(
      'T1 no tiene sitio libre para el contacto temporizado NA 67-68 de -T1. El temporizador de clase solo tiene un conmutado (15-16-18), y este esquema pide contactos temporizados que no pueden salir del mismo común.',
    );
  });

  it('marks stray wires and devices as warnings only', () => {
    expect(isWarning({ kind: 'extra-device', panel: 'H9' })).toBe(true);
    expect(isWarning({ kind: 'extra-wire', terminal: { device: 'K1', terminal: '32' } })).toBe(
      true,
    );
    expect(isWarning({ kind: 'missing-device', device: 0 })).toBe(false);
  });

  it('explains why a .cad cannot be opened', () => {
    expect(cadErrorText({ kind: 'unknown-symbol', code: 1000, label: '-M' })).toBe(
      'El esquema usa un símbolo que el simulador todavía no conoce (código 1000, -M).',
    );
    expect(cadErrorText({ kind: 'unknown-symbol', code: 1, label: '' })).toBe(
      'El esquema usa un símbolo que el simulador todavía no conoce (código 1).',
    );
    expect(seconds(0.1 + 0.2)).toBe('0,3 s');
  });

  it('says what is untidy, as the review sheet would', () => {
    const untidy = (issue: Issue) => issueText(issue, context);
    expect(untidy({ kind: 'workmanship', issue: { kind: 'outside-duct', wire: 'w3' } })).toBe(
      'El cable de K1:24 a H1:X1 no va por la canaleta.',
    );
    expect(
      untidy({
        kind: 'workmanship',
        issue: { kind: 'crowded-terminal', terminal: { device: 'V1', terminal: '+V1' }, wires: 3 },
      }),
    ).toBe('V1:+V1 tiene 3 cables: como mucho dos por borne; reparte con una borna.');
    expect(untidy({ kind: 'workmanship', issue: { kind: 'no-earth', device: 'V1' } })).toBe(
      'V1 no tiene la tierra (PE) conectada.',
    );
    for (const kind of ['earth-colour', 'green-yellow-not-earth', 'blue-not-neutral'] as const) {
      expect(untidy({ kind: 'workmanship', issue: { kind, wire: 'w3' } })).toContain(
        'El cable de K1:24 a H1:X1',
      );
    }
    expect(
      untidy({ kind: 'workmanship', issue: { kind: 'field-wiring', wire: 'w3', device: 'S2' } }),
    ).toContain('a través de bornas');
    expect(isWarning({ kind: 'workmanship', issue: { kind: 'no-earth', device: 'V1' } })).toBe(
      true,
    );
  });
});
