import type { BlockKind, ProgramError } from '../../../core';

/** The blocks as the palette lists them, in groups, with LOGO!Soft's Spanish names. */
export const PALETTE: readonly { readonly group: string; readonly kinds: readonly BlockKind[] }[] =
  [
    { group: 'Entradas y salidas', kinds: ['input', 'output', 'flag', 'hi', 'lo'] },
    { group: 'Funciones generales', kinds: ['and', 'or', 'nand', 'nor', 'xor', 'not'] },
    {
      group: 'Funciones especiales',
      kinds: ['on-delay', 'off-delay', 'on-off-delay', 'wiping', 'latch', 'pulse-relay', 'counter'],
    },
  ];

export const BLOCK_NAME: Readonly<Record<BlockKind, string>> = {
  input: 'Entrada (I)',
  output: 'Salida (Q)',
  flag: 'Marca (M)',
  hi: 'Estado 1 (hi)',
  lo: 'Estado 0 (lo)',
  and: 'AND',
  or: 'OR',
  nand: 'NAND',
  nor: 'NOR',
  xor: 'XOR',
  not: 'NOT',
  'on-delay': 'Retardo a la conexión',
  'off-delay': 'Retardo a la desconexión',
  'on-off-delay': 'Retardo a la conexión/desconexión',
  wiping: 'Relé de barrido (salida de impulsos)',
  latch: 'Relé autoenclavador (RS)',
  'pulse-relay': 'Telerruptor',
  counter: 'Contador adelante/atrás',
};

/** What is written inside each block, as LOGO!Soft draws it. */
export const BLOCK_SYMBOL: Readonly<Record<BlockKind, string>> = {
  input: 'I',
  output: 'Q',
  flag: 'M',
  hi: 'hi',
  lo: 'lo',
  and: '&',
  or: '≥1',
  nand: '&',
  nor: '≥1',
  xor: '=1',
  not: '1',
  'on-delay': 'T ⇥',
  'off-delay': '⇤ T',
  'on-off-delay': '⇥ T ⇤',
  wiping: '⊓ T',
  latch: 'RS',
  'pulse-relay': 'Tele',
  counter: '+/−',
};

/** Blocks drawn with the small circle that negates their output. */
export const NEGATED: readonly BlockKind[] = ['nand', 'nor', 'not'];

export const PARAM_LABEL: Readonly<Record<string, string>> = {
  number: 'Número',
  delayS: 'Tiempo T (s)',
  onS: 'Retardo a la conexión TH (s)',
  offS: 'Retardo a la desconexión TL (s)',
  on: 'Umbral de conexión (On)',
  off: 'Umbral de desconexión (Off)',
  start: 'Valor inicial',
};

export const PROGRAM_ERROR_TEXT: Readonly<Record<ProgramError, string>> = {
  'unknown-block': 'Ese bloque ya no está en el programa.',
  'unknown-pin': 'Esa entrada no existe en el bloque.',
  'same-block': 'Un bloque no se puede unir consigo mismo.',
  'unknown-param': 'Ese bloque no tiene ese parámetro.',
  'out-of-range': 'Ese valor está fuera de rango.',
  'number-taken': 'Ese número ya lo usa otro bloque del mismo tipo.',
};

/** A parameter's value as written under a block: «3 s», «On 20 / Off 20». */
export function paramsText(kind: BlockKind, params: Readonly<Record<string, number>>): string {
  const seconds = (value: number | undefined) => `${String(value ?? 0).replace('.', ',')} s`;
  switch (kind) {
    case 'on-delay':
    case 'off-delay':
    case 'wiping':
      return seconds(params['delayS']);
    case 'on-off-delay':
      return `${seconds(params['onS'])} / ${seconds(params['offS'])}`;
    case 'counter':
      return `On ${String(params['on'] ?? 0)} / Off ${String(params['off'] ?? 0)}`;
    default:
      return '';
  }
}
