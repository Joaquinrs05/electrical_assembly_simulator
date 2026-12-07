import { describe, expect, it } from 'vitest';
import { MAINS_FEED_DEVICE } from './assembly';
import { setRoute } from './routing';
import { device } from './test-circuits';
import type { Assembly, Wire, WireColor } from './types';
import { reviewWorkmanship } from './workmanship';

/** Wires named w1, w2… between terminals written as text, each with its colour. */
function wired(...pairs: readonly (readonly [string, string, WireColor])[]): Wire[] {
  return pairs.map(([from, to, color], index) => {
    const [a = '', ta = ''] = from.split(':');
    const [b = '', tb = ''] = to.split(':');
    return {
      id: `w${String(index + 1)}`,
      from: { device: a, terminal: ta },
      to: { device: b, terminal: tb },
      color,
    };
  });
}

const at = (x: number) => ({ kind: 'rail', rail: 0, x }) as const;

/** The mains, Q1 and V1 with the supply wired tidily: brown L, blue N and its earth. */
const TIDY_SUPPLY: Assembly = {
  devices: [
    MAINS_FEED_DEVICE,
    { ...device('Q1', 'mcb-2p'), mount: at(20) },
    { ...device('V1', 'psu-24v'), mount: at(70) },
    { ...device('X1', 'terminal-block'), mount: at(200) },
    { ...device('S1', 'np9-green'), mount: at(220) },
  ],
  wires: wired(
    ['feed:L', 'Q1:1', 'brown'],
    ['feed:N', 'Q1:3', 'blue'],
    ['Q1:2', 'V1:L', 'brown'],
    ['Q1:4', 'V1:N', 'blue'],
    ['feed:PE', 'V1:PE', 'green-yellow'],
    ['V1:+V1', 'S1:13', 'red'],
  ),
  jumpers: [],
};

function withWires(...pairs: readonly (readonly [string, string, WireColor])[]): Assembly {
  const extra = wired(...pairs).map((wire, index) => ({ ...wire, id: `x${String(index + 1)}` }));
  return { ...TIDY_SUPPLY, wires: [...TIDY_SUPPLY.wires, ...extra] };
}

describe('reviewWorkmanship', () => {
  it('finds nothing to say about a tidy panel', () => {
    expect(reviewWorkmanship(TIDY_SUPPLY)).toEqual([]);
  });

  it('points out a terminal with more than two wires', () => {
    const crowded = withWires(['V1:+V1', 'X1:1', 'red'], ['V1:+V1', 'X1:2', 'red']);
    expect(reviewWorkmanship(crowded)).toContainEqual({
      kind: 'crowded-terminal',
      terminal: { device: 'V1', terminal: '+V1' },
      wires: 3,
    });
  });

  it('wants earth in green-yellow, and green-yellow only for earth', () => {
    const black = {
      ...TIDY_SUPPLY,
      wires: TIDY_SUPPLY.wires.map((wire) =>
        wire.id === 'w5' ? { ...wire, color: 'black' as const } : wire,
      ),
    };
    expect(reviewWorkmanship(black)).toEqual([{ kind: 'earth-colour', wire: 'w5' }]);
    expect(reviewWorkmanship(withWires(['V1:-V1', 'X1:1', 'green-yellow']))).toEqual([
      { kind: 'green-yellow-not-earth', wire: 'x1' },
    ]);
  });

  it('keeps light blue for the neutral', () => {
    expect(reviewWorkmanship(withWires(['V1:+V2', 'X1:1', 'blue']))).toEqual([
      { kind: 'blue-not-neutral', wire: 'x1' },
    ]);
  });

  it('wants the power supply earthed', () => {
    const unearthed = {
      ...TIDY_SUPPLY,
      wires: TIDY_SUPPLY.wires.filter((wire) => wire.id !== 'w5'),
    };
    expect(reviewWorkmanship(unearthed)).toEqual([{ kind: 'no-earth', device: 'V1' }]);
  });

  it('wants the push-button station and the sensors wired through terminal blocks', () => {
    const station = {
      ...TIDY_SUPPLY,
      devices: [
        ...TIDY_SUPPLY.devices,
        {
          ...device('S2', 'push-button-station'),
          mount: { kind: 'plate', x: 600, y: 380 },
        } as const,
      ],
    };
    const direct = {
      ...station,
      wires: [...station.wires, ...wired(['S2:11', 'S1:14', 'red'])].map((wire, index) => ({
        ...wire,
        id: `w${String(index + 1)}`,
      })),
    };
    expect(reviewWorkmanship(direct)).toEqual([{ kind: 'field-wiring', wire: 'w7', device: 'S2' }]);
    const throughBlock = {
      ...station,
      wires: [...station.wires, ...wired(['S2:11', 'X1:2', 'red'])].map((wire, index) => ({
        ...wire,
        id: `w${String(index + 1)}`,
      })),
    };
    expect(reviewWorkmanship(throughBlock)).toEqual([]);
  });

  it('points out a wire placed outside the ducts', () => {
    const placed = setRoute(TIDY_SUPPLY, 'w6', [
      { x: 150, y: 230 },
      { x: 225, y: 230 },
    ]);
    expect(placed.ok && reviewWorkmanship(placed.value)).toEqual([
      { kind: 'outside-duct', wire: 'w6' },
    ]);
  });
});
