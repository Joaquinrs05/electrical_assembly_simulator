import type { TimerMode } from '../electrical';
import { normalName } from '../labels';
import type { SchematicSymbol } from './schematic';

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
  | 'sensor-3w';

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

/** Which pins make each pole: the breaker's file order is 1 3 2 4, the main contacts' 1 3 5 2 4 6. */
const POLES: Readonly<Record<'breaker' | 'power-contacts', readonly (readonly number[])[]>> = {
  breaker: [
    [0, 2],
    [1, 3],
  ],
  'power-contacts': [
    [0, 3],
    [1, 4],
    [2, 5],
  ],
};

/** The parts a symbol stands for: one, or one per pole for breakers and main contacts. */
export function partsOf(placed: SchematicSymbol, symbol: number): Part[] {
  const { kind } = placed.def;
  const unnamed = kind === 'line' || kind === 'neutral';
  const base = {
    name: unnamed ? '' : normalName(placed.label) || `#${String(symbol)}`,
    contact: placed.def.contact ?? null,
    timer: placed.def.timer ?? null,
    symbol,
    delayS: kind === 'coil' && placed.def.timer !== undefined ? delayOf(placed.settings) : null,
  };
  const pick = (indexes: readonly number[]) => ({
    pins: indexes.map((index) => placed.pins[index]?.name ?? ''),
    nets: indexes.map((index) => placed.pins[index]?.net ?? -1),
  });
  if (kind === 'breaker') {
    return POLES.breaker.map((indexes) => ({ ...base, kind: 'breaker-pole', ...pick(indexes) }));
  }
  if (kind === 'power-contacts') {
    return POLES['power-contacts'].map((indexes) => ({
      ...base,
      kind: 'main-pole',
      contact: 'no',
      ...pick(indexes),
    }));
  }
  return [{ ...base, kind, ...pick(placed.pins.map((_, index) => index)) }];
}

/**
 * The delay of a timer coil, written after its pins (`0`, `3` for 3 s). The class files always
 * write 0 first, so the seconds are the last number.
 */
function delayOf(settings: readonly string[]): number | null {
  const seconds = Number(settings.at(-1));
  return settings.length > 0 && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}
