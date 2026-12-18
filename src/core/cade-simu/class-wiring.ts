import type { Part } from './parts';

/** The nets of the drawing as the reader joins them. */
export interface Nets {
  find(net: number): number;
  same(a: number, b: number): boolean;
}

/*
 * Where the class devices are wired otherwise than CADe_SIMU draws them, the reader turns the
 * schematic into what the class panel needs.
 */

/**
 * The class timer starts its off-delay on S and has to be powered for good on A1-A2, so the
 * signal the schematic draws on an off-delay coil's A1 goes to S, and A1 takes the + of the supply
 * its A2 is on (or L, at 230 V).
 */
export function withTimerSupply(parts: readonly Part[], nets: Nets): Part[] {
  return parts.map((part) => {
    if (part.kind !== 'coil' || part.timer !== 'off-delay') {
      return part;
    }
    const [signal = -1, a2 = -1] = part.nets;
    const supply = supplyFor(parts, nets, a2);
    return supply === null
      ? { ...part, pins: ['S', 'A2'] }
      : { ...part, pins: ['S', 'A2', 'A1'], nets: [signal, a2, supply] };
  });
}

/** The other pole of the supply a net is on: + for 0 V, L after the breaker otherwise. */
function supplyFor(parts: readonly Part[], nets: Nets, net: number): number | null {
  const psu = parts.find((part) => part.kind === 'power-supply');
  if (psu !== undefined && nets.same(psu.nets[3] ?? -1, net)) {
    return psu.nets[2] ?? null;
  }
  const line = parts.find((part) => part.kind === 'line')?.nets[0];
  if (line === undefined) {
    return null;
  }
  const pole = parts.find(
    (part) => part.kind === 'breaker-pole' && part.nets.some((end) => nets.same(end, line)),
  );
  return pole?.nets.find((end) => !nets.same(end, line)) ?? line;
}

/**
 * CADe_SIMU runs a LOGO whose P1 is left free, but on the panel a LOGO without supply does
 * nothing. When the schematic draws P2 on a supply and nothing on P1, P1 takes the other pole of
 * that supply: L after the breaker for N, + for 0 V.
 */
export function withLogoSupply(parts: readonly Part[], nets: Nets): Part[] {
  return parts.map((part) => {
    if (part.kind !== 'logo-cpu') {
      return part;
    }
    const [p1 = -1, p2 = -1, ...inputs] = part.nets;
    const free = !parts.some(
      (other) => other !== part && other.nets.some((net) => nets.same(net, p1)),
    );
    const supply = free ? supplyFor(parts, nets, p2) : null;
    return supply === null ? part : { ...part, nets: [supply, p2, ...inputs] };
  });
}
