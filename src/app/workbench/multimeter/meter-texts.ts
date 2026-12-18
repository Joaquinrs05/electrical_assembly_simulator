import type { Breakdown, LoadKind, MeterReading, TerminalRef } from '../../../core';

/** What the meter's display shows before both probes touch a terminal. */
export const NO_READING = '— — —';

/** The meter's display, in Spanish: «230 V~», «−24 V⎓», «0 Ω · pita», «OL»… */
export function meterText(reading: MeterReading | null): string {
  if (reading === null) {
    return NO_READING;
  }
  switch (reading.kind) {
    case 'volts':
      return `${reading.volts < 0 ? '−' : ''}${String(Math.abs(reading.volts))} V${reading.ac ? '~' : '⎓'}`;
    case 'live':
      return 'Hay tensión';
    case 'continuity':
      return CONTINUITY_TEXT[reading.result];
  }
}

/** A line under the display that says what the reading means. */
export function meterHint(reading: MeterReading | null): string {
  if (reading === null) {
    return 'Pincha un borne con la punta roja y otro con la negra.';
  }
  switch (reading.kind) {
    case 'volts':
      return reading.volts === 0
        ? 'No hay tensión entre las puntas.'
        : 'Hay tensión entre las puntas.';
    case 'live':
      return 'Quita la tensión del panel para medir continuidad.';
    case 'continuity':
      return CONTINUITY_HINT[reading.result];
  }
}

const CONTINUITY_TEXT = {
  closed: '0 Ω · pita',
  load: 'Ω de carga',
  open: 'OL',
} as const;

const CONTINUITY_HINT = {
  closed: 'Hay paso: un cable o un contacto cerrado une las puntas.',
  load: 'Solo hay paso a través de una lámpara o una bobina.',
  open: 'No hay paso entre las puntas: circuito abierto.',
} as const;

/** How to name things in the panel. */
export interface BreakdownNames {
  readonly labelOf: (device: string) => string;
  readonly describe: (ref: TerminalRef) => string;
  /** The two ends of a wire, if it is still on the panel. */
  readonly wireEnds: (wire: string) => readonly [TerminalRef, TerminalRef] | null;
  /** What kind of load a load of a device is. */
  readonly loadKind: (device: string, load: string) => LoadKind | null;
}

const OPEN_LOAD: Readonly<Record<LoadKind, string>> = {
  lamp: 'la lámpara',
  coil: 'la bobina',
  electronics: 'la electrónica',
};

/** A hidden fault, said the way a teacher would: «el cable de K1:14 a H1:X1, cortado por dentro». */
export function breakdownText(breakdown: Breakdown, names: BreakdownNames): string {
  switch (breakdown.kind) {
    case 'open-wire': {
      const ends = names.wireEnds(breakdown.wire);
      return ends === null
        ? 'un cable cortado por dentro'
        : `el cable de ${names.describe(ends[0])} a ${names.describe(ends[1])}, cortado por dentro`;
    }
    case 'open-load': {
      const kind = names.loadKind(breakdown.device, breakdown.load) ?? 'lamp';
      const state = kind === 'lamp' ? 'fundida' : 'cortada';
      return `${OPEN_LOAD[kind]} ${breakdown.load} de ${names.labelOf(breakdown.device)}, ${state}`;
    }
    case 'contact-open':
      return `el contacto ${breakdown.link.join('-')} de ${names.labelOf(breakdown.device)}, que no cierra`;
    case 'contact-welded':
      return `el contacto ${breakdown.link.join('-')} de ${names.labelOf(breakdown.device)}, pegado`;
  }
}

/** A count with its noun: «1 medida», «3 intentos». */
export function counted(value: number, noun: string): string {
  return `${String(value)} ${noun}${value === 1 ? '' : 's'}`;
}
