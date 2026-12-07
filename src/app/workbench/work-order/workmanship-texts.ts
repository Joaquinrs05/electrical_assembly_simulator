import type { TerminalRef, WorkmanshipIssue } from '../../../core';

/** What the workmanship texts need to name things on the panel. */
export interface WorkmanshipContext {
  readonly labelOf: (id: string) => string;
  readonly describe: (ref: TerminalRef) => string;
  /** A wire written as its two ends, such as «K1:24 a H1:X1». */
  readonly describeWire: (id: string) => string;
}

/** What the user reads for something untidy, as the class review sheet would say it. */
export function workmanshipText(issue: WorkmanshipIssue, context: WorkmanshipContext): string {
  const wire = (id: string): string => `El cable de ${context.describeWire(id)}`;
  switch (issue.kind) {
    case 'crowded-terminal':
      return `${context.describe(issue.terminal)} tiene ${String(issue.wires)} cables: como mucho dos por borne; reparte con una borna.`;
    case 'outside-duct':
      return `${wire(issue.wire)} no va por la canaleta.`;
    case 'earth-colour':
      return `${wire(issue.wire)} es de tierra y tiene que ser verde-amarillo.`;
    case 'green-yellow-not-earth':
      return `${wire(issue.wire)} es verde-amarillo y no es de tierra: ese color es solo para PE.`;
    case 'blue-not-neutral':
      return `${wire(issue.wire)} es azul claro y no es el neutro: el azul claro es solo para N.`;
    case 'field-wiring':
      return `${wire(issue.wire)} lleva ${context.labelOf(issue.device)} directo a otra pieza: la botonera y los sensores se conectan a través de bornas.`;
    case 'no-earth':
      return `${context.labelOf(issue.device)} no tiene la tierra (PE) conectada.`;
  }
}
