import type { TimerMode } from '../electrical';
import { normalName } from '../labels';
import type { SchematicSymbol } from './schematic';
import type { SymbolKind } from './symbols';

/** What one part of a schematic device is: a contact, a coil, a lamp, a pole… */
export type ElementKind =
  | 'line'
  | 'neutral'
  | 'power-supply'
  | 'breaker-pole'
  | 'main-pole'
  | 'contact'
  | 'timed-contact'
  | 'button'
  | 'coil'
  | 'lamp'
  | 'sensor-2w'
  | 'sensor-3w'
  | 'logo-cpu'
  | 'logo-output';

/** Kinds of parts whose two ends join when they are closed; a three-wire sensor joins + and S. */
export const CONDUCTING: readonly ElementKind[] = [
  'breaker-pole',
  'main-pole',
  'contact',
  'timed-contact',
  'button',
  'sensor-2w',
  'sensor-3w',
  'logo-output',
];

/**
 * One part of a schematic device, before the parts are grouped into devices: it carries the
 * device's name. Its nets follow the order of its pins.
 */
export interface Part {
  /** The device's name as compared with the panel's labels (K1 for −K1); empty for the mains. */
  readonly name: string;
  readonly kind: ElementKind;
  readonly contact: 'no' | 'nc' | null;
  readonly timer: TimerMode | null;
  readonly pins: readonly string[];
  readonly nets: readonly number[];
  /** The symbol it is drawn as, or `null` for the power section the schematic leaves out. */
  readonly symbol: number | null;
  /** The delay written on a timer coil, in seconds. */
  readonly delayS: number | null;
}

/** A part a symbol splits into: what it is, which of the symbol's pins it has, and its contact. */
interface Split {
  readonly kind: ElementKind;
  readonly pins: readonly number[];
  readonly contact?: 'no';
}

/**
 * Symbols that stand for several parts: the single-phase supply gives its line and its neutral;
 * the LOGO its CPU (supply and inputs) and its four relay outputs;
 * the breaker (pins in file order 1 3 2 4) and the main contacts (1 3 5 2 4 6) one part per pole.
 */
const SPLITS: Partial<Readonly<Record<SymbolKind, readonly Split[]>>> = {
  mains: [
    { kind: 'line', pins: [0] },
    { kind: 'neutral', pins: [1] },
  ],
  breaker: [
    { kind: 'breaker-pole', pins: [0, 2] },
    { kind: 'breaker-pole', pins: [1, 3] },
  ],
  logo: [
    { kind: 'logo-cpu', pins: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
    { kind: 'logo-output', pins: [10, 11] },
    { kind: 'logo-output', pins: [12, 13] },
    { kind: 'logo-output', pins: [14, 15] },
    { kind: 'logo-output', pins: [16, 17] },
  ],
  'power-contacts': [
    { kind: 'main-pole', pins: [0, 3], contact: 'no' },
    { kind: 'main-pole', pins: [1, 4], contact: 'no' },
    { kind: 'main-pole', pins: [2, 5], contact: 'no' },
  ],
};

const UNNAMED: readonly SymbolKind[] = ['line', 'neutral', 'mains'];

/** The parts a symbol stands for: one, or several for the symbols in `SPLITS`. */
export function partsOf(placed: SchematicSymbol, symbol: number): Part[] {
  const { kind } = placed.def;
  const base = {
    name: UNNAMED.includes(kind) ? '' : normalName(placed.label) || `#${String(symbol)}`,
    contact: placed.def.contact ?? null,
    timer: placed.def.timer ?? null,
    symbol,
    delayS: kind === 'coil' && placed.def.timer !== undefined ? delayOf(placed.settings) : null,
  };
  const pick = (indexes: readonly number[]) => ({
    pins: indexes.map((index) => placed.pins[index]?.name ?? ''),
    nets: indexes.map((index) => placed.pins[index]?.net ?? -1),
  });
  const split = SPLITS[kind];
  if (split !== undefined) {
    return split.map((part) => ({
      ...base,
      kind: part.kind,
      contact: part.contact ?? base.contact,
      ...pick(part.pins),
    }));
  }
  return [{ ...base, kind: kind as ElementKind, ...pick(placed.pins.map((_, index) => index)) }];
}

/**
 * The delay of a timer coil, written after its pins (`0`, `3` for 3 s). The class files always
 * write 0 first, so the seconds are the last number.
 */
function delayOf(settings: readonly string[]): number | null {
  const seconds = Number(settings.at(-1));
  return settings.length > 0 && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

/** The two nets a conducting part joins when it is closed; a three-wire sensor joins + and S. */
export function conductingEnds(part: Part): readonly [number, number] {
  const out = part.kind === 'sensor-3w' ? part.nets[2] : part.nets[1];
  return [part.nets[0] ?? -1, out ?? -1];
}
