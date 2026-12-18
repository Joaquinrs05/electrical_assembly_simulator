import {
  deviceDef,
  type BehaviourFailure,
  type CadError,
  type Circuit,
  type CircuitDevice,
  type CircuitDeviceKind,
  type CircuitElement,
  type DeviceType,
  type Issue,
  type TerminalRef,
  type TestStep,
  type TimerMode,
  type Verdict,
} from '../../../core';
import { workmanshipText, type WorkmanshipContext } from './workmanship-texts';

/** What the user reads for each verdict. */
export const VERDICT_TEXT: Readonly<Record<Verdict, string>> = {
  correct: 'Bien: está cableado como el esquema, funciona y está ordenado.',
  untidy: 'Funciona y está como el esquema, pero falla el orden y la presentación.',
  'works-not-as-drawn': 'Funciona, pero no está cableado como el esquema.',
  'does-not-work': 'No funciona como el esquema.',
  incomplete: 'Falta material: hasta que esté todo no se puede probar.',
};

/** Why a .cad could not be opened. */
export function cadErrorText(error: CadError): string {
  switch (error.kind) {
    case 'not-cade-simu':
      return 'Ese archivo no es un esquema de CADe_SIMU (.cad).';
    case 'malformed':
      return 'El .cad está dañado o incompleto.';
    case 'empty':
      return 'El .cad no tiene ningún símbolo.';
    case 'unknown-symbol':
      return `El esquema usa un símbolo que el simulador todavía no conoce (código ${String(error.code)}${error.label === '' ? '' : `, ${error.label}`}).`;
  }
}

const KIND_NAME: Readonly<Record<CircuitDeviceKind, string>> = {
  mains: 'la red',
  'power-supply': 'fuente de alimentación',
  breaker: 'magnetotérmico',
  button: 'pulsador',
  relay: 'relé',
  contactor: 'contactor',
  'timer-on': 'temporizador a la conexión',
  'timer-off': 'temporizador a la desconexión',
  lamp: 'piloto',
  'sensor-2w': 'detector de 2 hilos',
  'sensor-3w': 'detector de 3 hilos',
  logo: 'LOGO',
};

/** The kind of a schematic device, in Spanish. */
export function kindName(kind: CircuitDeviceKind): string {
  return KIND_NAME[kind];
}

/** The class devices that can play a schematic device, in Spanish. */
export function typeNames(types: readonly DeviceType[]): string {
  return listed(
    types.map((type) => deviceDef(type).name),
    'o',
  );
}

/** A schematic device as the user knows it: its label, or what it is if it has none. */
export function deviceName(device: CircuitDevice | undefined): string {
  if (device === undefined) {
    return '?';
  }
  if (device.label !== '') {
    return device.label;
  }
  return device.kind === 'mains' ? 'la red' : `el ${KIND_NAME[device.kind]} de la alimentación`;
}

/** What the checker needs to name things on the panel. */
export interface IssueContext extends WorkmanshipContext {
  readonly circuit: Circuit;
}

/** Issues that point something out without making the circuit wrong: workmanship and leftovers. */
export function isWarning(issue: Issue): boolean {
  return (
    issue.kind === 'extra-device' || issue.kind === 'extra-wire' || issue.kind === 'workmanship'
  );
}

type MaterialIssue = Extract<
  Issue,
  {
    kind:
      | 'missing-device'
      | 'wrong-type'
      | 'unavailable'
      | 'no-slot'
      | 'wrong-delay'
      | 'wrong-mode'
      | 'extra-device';
  }
>;

const MATERIAL: readonly Issue['kind'][] = [
  'missing-device',
  'wrong-type',
  'unavailable',
  'no-slot',
  'wrong-delay',
  'wrong-mode',
  'extra-device',
];

function isMaterial(issue: Issue): issue is MaterialIssue {
  return MATERIAL.includes(issue.kind);
}

/** What the user reads for an issue found by the checker. */
export function issueText(issue: Issue, context: IssueContext): string {
  return isMaterial(issue) ? materialText(issue, context) : wiringText(issue, context);
}

function materialText(issue: MaterialIssue, { circuit, labelOf }: IssueContext): string {
  const device = (index: number) => circuit.devices[index];
  switch (issue.kind) {
    case 'missing-device':
      return missingText(device(issue.device));
    case 'wrong-type':
      return `${labelOf(issue.panel)} no puede hacer de ${deviceName(device(issue.device))}: el esquema pide ${typeNames(device(issue.device)?.types ?? [])}.`;
    case 'unavailable':
      return `${deviceName(device(issue.device))} no se puede montar con las piezas de clase.`;
    case 'no-slot':
      return noSlotText(circuit, issue.element, labelOf(issue.panel));
    case 'wrong-delay':
      return `${labelOf(issue.panel)} está a ${seconds(issue.actualS)} y el esquema pide ${seconds(issue.expectedS)}.`;
    case 'wrong-mode':
      return `${labelOf(issue.panel)} está puesto ${MODE_TEXT[issue.actual]} y el esquema lo pide ${MODE_TEXT[issue.expected]}: gira su selector de función.`;
    case 'extra-device':
      return `${labelOf(issue.panel)} no sale en el esquema.`;
  }
}

function wiringText(issue: Exclude<Issue, MaterialIssue>, context: IssueContext): string {
  const { circuit, describe } = context;
  const firsts = (groups: readonly (readonly TerminalRef[])[]) =>
    groups.map((group) => describeFirst(group, describe));
  switch (issue.kind) {
    case 'missing-join': {
      const ends = firsts(issue.groups);
      return `Falta unir ${listed(ends, ends.length === 2 ? 'con' : 'y')}.`;
    }
    case 'wrong-join':
      return `${listed(firsts(issue.groups), 'y')} están unidos, y en el esquema van separados.`;
    case 'extra-wire':
      return `${describe(issue.terminal)} tiene un cable, y el esquema no usa ese borne.`;
    case 'behaviour':
      return behaviourText(issue.failure, circuit);
    case 'workmanship':
      return workmanshipText(issue.issue, context);
  }
}

function missingText(device: CircuitDevice | undefined): string {
  if (device === undefined || device.name === '') {
    return `Falta ${deviceName(device)}: pon uno, y si hay varios deja solo uno.`;
  }
  return `Falta ${device.label} (${KIND_NAME[device.kind]}): pon ${typeNames(device.types)} y ponle la etiqueta ${device.name}.`;
}

function noSlotText(circuit: Circuit, index: number, panel: string): string {
  const element = circuit.elements[index];
  const owner = circuit.devices[element?.device ?? -1];
  const timerHint =
    element?.kind === 'timed-contact'
      ? ' El temporizador de clase solo tiene un conmutado (15-16-18), y este esquema pide contactos temporizados que no pueden salir del mismo común.'
      : '';
  return `${panel} no tiene sitio libre para ${partName(element)} de ${deviceName(owner)}.${timerHint}`;
}

/** How each kind of part is called, from its pins and its contact (NA or NC). */
const PART_NAME: Readonly<
  Partial<Record<CircuitElement['kind'], (pins: string, type: string, first: string) => string>>
> = {
  contact: (pins, type) => `el contacto ${type} ${pins}`,
  'timed-contact': (pins, type) => `el contacto temporizado ${type} ${pins}`,
  'main-pole': (pins) => `el contacto principal ${pins}`,
  'breaker-pole': (pins) => `el polo ${pins}`,
  coil: () => 'la bobina',
  lamp: () => 'la lámpara',
  'logo-cpu': () => 'la alimentación y las entradas',
  'logo-output': (_, __, first) => `la salida ${first.split('.')[0] ?? ''}`,
};

/** A part of a schematic device, in Spanish. */
export function partName(element: CircuitElement | undefined): string {
  if (element === undefined) {
    return 'una parte';
  }
  const pins = element.pins.join('-');
  const type = element.contact === 'nc' ? 'NC' : 'NA';
  const name = PART_NAME[element.kind];
  return name === undefined ? `el contacto ${pins}` : name(pins, type, element.pins[0] ?? '');
}

const MODE_TEXT: Readonly<Record<TimerMode, string>> = {
  'on-delay': 'a la conexión',
  'off-delay': 'a la desconexión',
};

const SHOWN_STEPS = 4;

function behaviourText(failure: BehaviourFailure, circuit: Circuit): string {
  const steps = failure.steps.map((step) => stepText(step, circuit));
  const shown = steps.slice(-SHOWN_STEPS);
  const lead = steps.length > SHOWN_STEPS ? '…, ' : '';
  const after = failure.afterS > 0 ? ` (a los ${seconds(failure.afterS)})` : '';
  const when =
    steps.length === 0
      ? 'Nada más subir el magnetotérmico'
      : `Tras ${lead}${shown.join(', ')}${after}`;
  const what = [
    ...failure.differences.map((difference) => {
      const element = circuit.elements[difference.element];
      const name = deviceName(circuit.devices[element?.device ?? -1]);
      const [want, got] = [difference.expected, difference.actual].map((on) =>
        element?.kind === 'lamp' ? (on ? 'encendido' : 'apagado') : on ? 'activado' : 'en reposo',
      );
      return `${name} debería estar ${want ?? ''} y está ${got ?? ''}`;
    }),
    ...(failure.tripped === null
      ? []
      : [
          failure.tripped.actual
            ? 'en tu montaje salta la protección'
            : 'debería saltar la protección y no salta',
        ]),
  ];
  return `${when}: ${listed(what, 'y')}.`;
}

function stepText(step: TestStep, circuit: Circuit): string {
  if (step.kind === 'wait') {
    return `esperar ${seconds(step.seconds)}`;
  }
  const element = circuit.elements[step.element];
  const name = deviceName(circuit.devices[element?.device ?? -1]);
  const sensor = element?.kind === 'sensor-2w' || element?.kind === 'sensor-3w';
  if (sensor) {
    return `accionar ${name}`;
  }
  return `${step.kind === 'press' ? 'pulsar' : 'soltar'} ${name}`;
}

function describeFirst(
  group: readonly TerminalRef[],
  describe: (ref: TerminalRef) => string,
): string {
  const [first] = group;
  return first === undefined ? '?' : describe(first);
}

/** Seconds written the Spanish way: 2,5 s. */
export function seconds(value: number): string {
  return `${String(Math.round(value * 100) / 100).replace('.', ',')} s`;
}

/** A list in Spanish: «a», «a y b», «a, b y c». */
function listed(items: readonly string[], last: string): string {
  if (items.length <= 1) {
    return items[0] ?? '';
  }
  return `${items.slice(0, -1).join(', ')} ${last} ${items.at(-1) ?? ''}`;
}
