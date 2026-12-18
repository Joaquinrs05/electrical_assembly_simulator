import { MAINS_V } from '../potentials';
import type { DeviceType } from '../types';
import type { ElementKind, Part } from './parts';

/** What a device of the schematic is. */
export type CircuitDeviceKind =
  | 'mains'
  | 'power-supply'
  | 'breaker'
  | 'button'
  | 'relay'
  | 'contactor'
  | 'timer-on'
  | 'timer-off'
  | 'lamp'
  | 'sensor-2w'
  | 'sensor-3w'
  | 'logo';

/** A part of a device once its voltage is known. */
export type RatedPart = Part & { readonly ratedV: number | null };

const RELAYS: readonly DeviceType[] = ['relay-2co', 'relay-3co'];
const LOGOS: readonly DeviceType[] = ['logo-230rce', 'logo-12-24rce'];

/** The class devices that can play each kind of part. */
const PART_TYPES: Readonly<Record<ElementKind, (part: RatedPart) => readonly DeviceType[]>> = {
  line: () => ['mains-feed'],
  neutral: () => ['mains-feed'],
  'power-supply': () => ['psu-24v'],
  'breaker-pole': () => ['mcb-2p'],
  'main-pole': () => ['contactor'],
  coil: (part) => {
    if (part.timer !== null) {
      return ['timer'];
    }
    return part.ratedV === MAINS_V ? ['contactor'] : RELAYS;
  },
  contact: () => [...RELAYS, 'contactor'],
  'timed-contact': () => ['timer'],
  button: (part) =>
    part.contact === 'nc'
      ? ['np9-red', 'push-button-station']
      : ['np9-green', 'push-button-station'],
  lamp: (part) =>
    part.ratedV === MAINS_V ? ['nd9-230v', 'jd9-230v'] : ['nd9-24v', 'np9-green', 'np9-red'],
  'sensor-2w': () => ['sensor-2w'],
  'sensor-3w': () => ['sensor-3w'],
  'logo-cpu': (part) => (part.ratedV === MAINS_V ? ['logo-230rce'] : ['logo-12-24rce']),
  'logo-output': () => LOGOS,
};

/** The class devices that can play every part of a device: none if its parts do not fit one device. */
export function typesOf(parts: readonly RatedPart[]): DeviceType[] {
  const [first, ...rest] = parts.map((part) => PART_TYPES[part.kind](part));
  return (first ?? []).filter((type) => rest.every((types) => types.includes(type)));
}

/** Kinds that name a device by themselves, in the order they are looked for. */
const PLAIN_KINDS: readonly (readonly [ElementKind, CircuitDeviceKind])[] = [
  ['button', 'button'],
  ['lamp', 'lamp'],
  ['breaker-pole', 'breaker'],
  ['power-supply', 'power-supply'],
  ['sensor-2w', 'sensor-2w'],
  ['sensor-3w', 'sensor-3w'],
  ['logo-cpu', 'logo'],
];

/** What a device is, from its parts: a coil with main contacts or fed at 230 V is a contactor, and so on. */
export function kindOf(parts: readonly RatedPart[]): CircuitDeviceKind {
  const kinds = new Set(parts.map((part) => part.kind));
  if (kinds.has('line') || kinds.has('neutral')) {
    return 'mains';
  }
  return (
    switchingKind(parts, kinds) ?? PLAIN_KINDS.find(([kind]) => kinds.has(kind))?.[1] ?? 'relay'
  );
}

/** A contactor, a timer relay or a relay, if the device has a coil or contacts. */
function switchingKind(
  parts: readonly RatedPart[],
  kinds: ReadonlySet<ElementKind>,
): CircuitDeviceKind | null {
  const mainsCoil = parts.some(
    (part) => part.kind === 'coil' && part.timer === null && part.ratedV === MAINS_V,
  );
  if (kinds.has('main-pole') || mainsCoil) {
    return 'contactor';
  }
  const timed = parts.find((part) => part.timer !== null);
  if (timed !== undefined) {
    return timed.timer === 'off-delay' ? 'timer-off' : 'timer-on';
  }
  return kinds.has('coil') || kinds.has('contact') ? 'relay' : null;
}
