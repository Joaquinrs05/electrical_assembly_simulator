import type { TimerMode } from '../electrical';

/** What a CADe_SIMU symbol is, as far as the simulator cares. */
export type SymbolKind =
  | 'line'
  | 'neutral'
  | 'mains'
  | 'power-supply'
  | 'breaker'
  | 'power-contacts'
  | 'contact'
  | 'timed-contact'
  | 'button'
  | 'coil'
  | 'lamp'
  | 'sensor-2w'
  | 'sensor-3w';

/** A symbol of the CADe_SIMU library: what it is and where its pins are drawn. */
export interface SymbolDef {
  readonly kind: SymbolKind;
  /** Each pin's offset from the symbol's origin, in the order the file names the pins. */
  readonly pins: readonly (readonly [number, number])[];
  /** Pin names, for symbols whose file does not name them (L and N). */
  readonly names?: readonly string[];
  readonly contact?: 'no' | 'nc';
  readonly timer?: TimerMode;
}

/** Two pins, one above the other, 12 units apart: contacts, buttons, coils and lamps. */
const TWO_PINS = [
  [0, 0],
  [0, 12],
] as const;

function twoPins(kind: SymbolKind, extra: Partial<SymbolDef> = {}): SymbolDef {
  return { kind, pins: TWO_PINS, ...extra };
}

/**
 * The symbols the class schematics use, by code. Every one is drawn upright; the pin offsets were
 * measured on the class files, where every wire ends on them.
 */
export const SYMBOLS: ReadonlyMap<number, SymbolDef> = new Map<number, SymbolDef>([
  [3000, { kind: 'line', pins: [[0, 0]], names: ['L'] }],
  [3001, { kind: 'neutral', pins: [[0, 0]], names: ['N'] }],
  // The single-phase supply in one symbol: L at its origin and N just above.
  [
    3003,
    {
      kind: 'mains',
      pins: [
        [0, 0],
        [0, -6],
      ],
      names: ['L', 'N'],
    },
  ],
  [
    3014,
    {
      kind: 'power-supply',
      pins: [
        [0, 0],
        [6, 0],
        [0, 18],
        [6, 18],
      ],
    },
  ],
  [
    6008,
    {
      kind: 'breaker',
      pins: [
        [0, 0],
        [6, 0],
        [0, 21],
        [6, 21],
      ],
    },
  ],
  [
    2001,
    {
      kind: 'power-contacts',
      pins: [
        [0, 0],
        [6, 0],
        [12, 0],
        [0, 12],
        [6, 12],
        [12, 12],
      ],
    },
  ],
  [7000, twoPins('contact', { contact: 'no' })],
  [7001, twoPins('contact', { contact: 'nc' })],
  [7004, twoPins('timed-contact', { contact: 'no', timer: 'on-delay' })],
  [7005, twoPins('timed-contact', { contact: 'nc', timer: 'on-delay' })],
  [7008, twoPins('timed-contact', { contact: 'no', timer: 'off-delay' })],
  [7009, twoPins('timed-contact', { contact: 'nc', timer: 'off-delay' })],
  [8000, twoPins('button', { contact: 'no' })],
  [8001, twoPins('button', { contact: 'nc' })],
  [8004, twoPins('button', { contact: 'no' })],
  [8005, twoPins('button', { contact: 'nc' })],
  [9000, twoPins('coil')],
  [9004, twoPins('coil', { timer: 'on-delay' })],
  [9005, twoPins('coil', { timer: 'off-delay' })],
  [9008, twoPins('lamp')],
  [7506, twoPins('sensor-2w')],
  [
    7501,
    {
      kind: 'sensor-3w',
      pins: [
        [0, 0],
        [0, 12],
        [9, 6],
      ],
    },
  ],
  [
    7507,
    {
      kind: 'sensor-3w',
      pins: [
        [0, 0],
        [0, 12],
        [9, 6],
      ],
    },
  ],
]);

/** Wires: on the + or L line, on the − or N line, and two kinds of plain wire. */
export const WIRE_CODES: readonly number[] = [4000, 4009, 4018, 4019];

/** A junction point, which joins the wires through it. */
export const JUNCTION_CODE = 4001;

/** Records that are only drawing, such as the title block. */
export const DRAWING_CODES: readonly number[] = [20000];
