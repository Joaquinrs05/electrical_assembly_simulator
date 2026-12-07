import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAINS_FEED_DEVICE } from '../assembly';
import { CONTACTOR, MIXED_COMMONS, SELECTOR, START_STOP } from '../cade-simu/test-cad';
import { circuit, device, wires } from '../test-circuits';
import type { Assembly } from '../types';
import { checkAssembly } from './checker';
import { terminalsByNet } from './connections';
import {
  START_STOP_DEVICES,
  START_STOP_WIRING,
  check,
  circuitOf,
  startStopPanel,
} from './test-check';

describe('checkAssembly: a panel wired as drawn', () => {
  it('passes the start-stop wired as drawn', () => {
    const result = check(START_STOP, startStopPanel());
    expect(result.issues).toEqual([]);
    expect([result.verdict, result.tested]).toEqual(['correct', true]);
  });

  it('accepts any changeover, either light of the double pilot and a star instead of a chain', () => {
    const panel = circuit(
      [
        device('P', 'np9-red'),
        device('M', 'np9-green'),
        device('K1', 'relay-3co'),
        device('H1', 'nd9-230v'),
      ],
      ['V1:+V2', 'P:11'],
      ['P:12', 'M:13'],
      ['M:14', 'K1:A1'],
      ['K1:A2', 'V1:-V2'],
      ['M:13', 'K1:31'],
      ['K1:34', 'M:14'],
      ['V1:L', 'K1:11'],
      ['K1:14', 'H1:X3'],
      ['H1:X4', 'V1:N'],
    );
    const result = check(START_STOP, panel);
    expect(result.issues).toEqual([]);
    expect(result.verdict).toBe('correct');
  });

  it('takes the single amber pilot as the lamp as well', () => {
    const devices = START_STOP_DEVICES.map((placed) =>
      placed.id === 'H1' ? device('H1', 'jd9-230v') : placed,
    );
    expect(check(START_STOP, startStopPanel({ devices })).verdict).toBe('correct');
  });

  it('accepts terminal blocks and jumpers in the way', () => {
    const panel = startStopPanel({
      devices: [...START_STOP_DEVICES, device('X1', 'terminal-block')],
      without: [['K1:24', 'H1:X1']],
      extra: [
        ['K1:24', 'X1:1'],
        ['X1:2', 'H1:X1'],
      ],
    });
    expect(check(START_STOP, panel).verdict).toBe('correct');
  });

  it('does not care in which order the wires were run', () => {
    fc.assert(
      fc.property(fc.shuffledSubarray([...START_STOP_WIRING], { minLength: 9 }), (wiring) => {
        const panel = startStopPanel({ without: START_STOP_WIRING, extra: wiring });
        return check(START_STOP, panel).verdict === 'correct';
      }),
      { numRuns: 25 },
    );
  });

  it('lets one changeover take an NO and an NC contact that share their common', () => {
    const panel = circuit(
      [device('M', 'np9-green'), device('K1', 'relay-2co'), device('H1/H2', 'nd9-230v')],
      ['V1:+V1', 'M:13'],
      ['M:14', 'K1:13'],
      ['K1:14', 'V1:-V1'],
      ['Q1:2', 'K1:9'],
      ['K1:5', 'H1/H2:X1'],
      ['K1:1', 'H1/H2:X3'],
      ['H1/H2:X2', 'Q1:4'],
      ['H1/H2:X4', 'Q1:4'],
    );
    const result = check(SELECTOR, panel);
    expect(result.issues).toEqual([]);
    expect(result.verdict).toBe('correct');
  });
});

describe('checkAssembly: wiring mistakes', () => {
  it('finds a missing wire, and that the lamp then never lights', () => {
    const result = check(START_STOP, startStopPanel({ without: [['K1:24', 'H1:X1']] }));
    expect(result.verdict).toBe('does-not-work');
    expect(result.issues).toContainEqual({
      kind: 'missing-join',
      net: expect.any(Number) as number,
      groups: [[{ device: 'K1', terminal: '24' }], [{ device: 'H1', terminal: 'X1' }]],
    });
    expect(result.issues.map((issue) => issue.kind)).toContain('behaviour');
  });

  it('finds two nets joined by a wire that bridges the start button', () => {
    const result = check(START_STOP, startStopPanel({ extra: [['M:13', 'M:14']] }));
    expect(result.verdict).toBe('does-not-work');
    const joined = result.issues.find((issue) => issue.kind === 'wrong-join');
    expect(joined?.kind === 'wrong-join' ? joined.groups.flat() : []).toEqual(
      expect.arrayContaining([
        { device: 'M', terminal: '13' },
        { device: 'M', terminal: '14' },
      ]),
    );
  });

  it('groups the joined terminals by the net each one belongs to', () => {
    const result = check(START_STOP, startStopPanel({ extra: [['M:13', 'M:14']] }));
    const joined = result.issues.find((issue) => issue.kind === 'wrong-join');
    expect(joined?.kind === 'wrong-join' ? joined.groups.length : 0).toBe(
      joined?.kind === 'wrong-join' ? joined.nets.length : -1,
    );
  });

  it('says a panel works but is not as drawn when the lamp comes before the contact', () => {
    const result = check(
      START_STOP,
      startStopPanel({
        without: [
          ['Q1:2', 'K1:21'],
          ['K1:24', 'H1:X1'],
          ['H1:X2', 'Q1:4'],
        ],
        extra: [
          ['Q1:2', 'H1:X1'],
          ['H1:X2', 'K1:21'],
          ['K1:24', 'Q1:4'],
        ],
      }),
    );
    expect(result.verdict).toBe('works-not-as-drawn');
    expect(result.issues.map((issue) => issue.kind)).not.toContain('behaviour');
  });

  it('warns about a wire on a terminal the schematic does not use', () => {
    const result = check(START_STOP, startStopPanel({ extra: [['V1:+V2', 'K1:32']] }));
    expect(result.issues).toEqual([
      { kind: 'extra-wire', terminal: { device: 'K1', terminal: '32' } },
    ]);
    expect(result.verdict).toBe('correct');
  });

  it('never puts two nets on one terminal, even on a panel with nothing wired', () => {
    const panel = circuit([
      device('K1', 'relay-3co'),
      device('H1', 'nd9-24v'),
      device('H2', 'nd9-230v'),
    ]);
    const schematic = circuitOf(MIXED_COMMONS);
    const result = checkAssembly(schematic, panel);
    const nets = new Map<string, number>();
    for (const [net, refs] of terminalsByNet(schematic, result.placements)) {
      for (const ref of refs) {
        const key = `${ref.device}:${ref.terminal}`;
        expect(nets.get(key) ?? net).toBe(net);
        nets.set(key, net);
      }
    }
  });
});

describe('checkAssembly: a contactor', () => {
  it('passes the contactor wired as drawn, whichever breaker pole takes L', () => {
    const panel: Assembly = {
      devices: [
        MAINS_FEED_DEVICE,
        device('Q1', 'mcb-2p'),
        device('Paro', 'np9-red'),
        device('Marc', 'np9-green'),
        device('KM1', 'contactor'),
        device('H1', 'nd9-230v'),
      ],
      wires: wires(
        ['feed:L', 'Q1:1'],
        ['feed:N', 'Q1:3'],
        ['Q1:2', 'Paro:11'],
        ['Q1:2', 'KM1:1'],
        ['Q1:4', 'KM1:A2'],
        ['Q1:4', 'H1:X2'],
        ['Paro:12', 'Marc:13'],
        ['Marc:13', 'KM1:13'],
        ['Marc:14', 'KM1:A1'],
        ['KM1:14', 'KM1:A1'],
        ['KM1:2', 'H1:X1'],
      ),
      jumpers: [],
    };
    const result = check(CONTACTOR, panel);
    expect(result.issues).toEqual([]);
    expect(result.verdict).toBe('correct');
  });
});
