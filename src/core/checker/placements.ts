import type { CircuitElement, ElementKind } from '../cade-simu/circuit';
import type { Device } from '../types';
import { slotsOf, type Slot } from './slots';

/** Which side of a slot a part takes: a changeover's NO or NC side, or the whole slot. */
export type Side = 'no' | 'nc' | 'all';

/** Where a part of the schematic goes on the panel: a slot of a device, and the terminal for each of its pins. */
export interface Placement {
  readonly device: string;
  readonly slot: number;
  readonly side: Side;
  readonly terminals: readonly string[];
}

interface Fit {
  readonly side: Side;
  readonly terminals: readonly string[];
}

/** Both ways round, for parts whose two ends can be swapped. */
function eitherWay(a: string, b: string, side: Side = 'all'): Fit[] {
  return [
    { side, terminals: [a, b] },
    { side, terminals: [b, a] },
  ];
}

function ends(slot: Slot): readonly [string, string] {
  const [a = '', b = ''] = slot.terminals;
  return [a, b];
}

/** A contact on a changeover (common and NO or NC side) or on a plain contact of its kind. */
function contactFits(element: CircuitElement, slot: Slot): Fit[] {
  const wantsTimed = element.kind === 'timed-contact';
  const side = element.contact === 'nc' ? 'nc' : 'no';
  if (slot.kind === 'changeover' && (slot.timed === true) === wantsTimed) {
    const [common = '', nc = '', no = ''] = slot.terminals;
    return eitherWay(common, side === 'nc' ? nc : no, side);
  }
  return !wantsTimed && slot.kind === side ? eitherWay(...ends(slot)) : [];
}

function exactly(slot: Slot): Fit[] {
  return [{ side: 'all', terminals: slot.terminals }];
}

type Fitter = (element: CircuitElement, slot: Slot) => Fit[];

/** How each kind of part fits a slot. */
const FITS: Readonly<Record<ElementKind, Fitter>> = {
  line: (_, slot) => (slot.kind === 'line' ? exactly(slot) : []),
  neutral: (_, slot) => (slot.kind === 'neutral' ? exactly(slot) : []),
  'power-supply': (_, slot) => (slot.kind === 'power-supply' ? exactly(slot) : []),
  'breaker-pole': (_, slot) => (slot.kind === 'pole' ? eitherWay(...ends(slot)) : []),
  'main-pole': (_, slot) => (slot.kind === 'no' ? eitherWay(...ends(slot)) : []),
  contact: contactFits,
  'timed-contact': contactFits,
  button: (element, slot) =>
    slot.kind === (element.contact === 'nc' ? 'button-nc' : 'button-no')
      ? eitherWay(...ends(slot))
      : [],
  coil: (element, slot) =>
    slot.kind === (element.timer === 'off-delay' ? 'trigger' : 'coil') ? exactly(slot) : [],
  lamp: (element, slot) =>
    slot.kind === 'lamp' && slot.ratedV === element.ratedV ? eitherWay(...ends(slot)) : [],
  'sensor-2w': (_, slot) => (slot.kind === 'sensor-2w' ? eitherWay(...ends(slot)) : []),
  'sensor-3w': (_, slot) => (slot.kind === 'sensor-3w' ? exactly(slot) : []),
  'logo-cpu': (_, slot) => (slot.kind === 'logo-cpu' ? exactly(slot) : []),
  'logo-output': (element, slot) =>
    slot.kind === 'logo-output' && element.pins[0]?.startsWith(`${slot.output ?? ''}.`) === true
      ? eitherWay(...ends(slot))
      : [],
};

/** Every place on a panel device where a part of the schematic could go. */
export function placementsFor(element: CircuitElement, device: Device): Placement[] {
  return slotsOf(device.type).flatMap((slot, index) =>
    FITS[element.kind](element, slot).map((fit) => ({ device: device.id, slot: index, ...fit })),
  );
}

/** Whether a slot side is still free, given the sides already taken. */
export function sideFree(taken: ReadonlySet<string>, placement: Placement): boolean {
  const slot = `${placement.device}#${String(placement.slot)}`;
  if (placement.side === 'all') {
    return !['all', 'no', 'nc'].some((side) => taken.has(`${slot}#${side}`));
  }
  return !taken.has(`${slot}#all`) && !taken.has(`${slot}#${placement.side}`);
}

/** The key of a slot side, as kept in the set of taken sides. */
export function sideKey(placement: Placement): string {
  return `${placement.device}#${String(placement.slot)}#${placement.side}`;
}
