import { describe, expect, it } from 'vitest';
import { MAINS_FEED_DEVICE } from '../assembly';
import { LOGO_LAMP } from '../cade-simu/test-cad';
import { addBlock, connect } from '../logo/edit';
import { EMPTY_PROGRAM, type LogoProgram } from '../logo/program';
import { device, wires } from '../test-circuits';
import type { Assembly, DeviceType } from '../types';
import { check } from './test-check';

/** I1 → on-delay of 2 s → Q1. */
function program(): LogoProgram {
  let logo = addBlock(EMPTY_PROGRAM, 'input', { x: 0, y: 0 }).program;
  logo = addBlock(logo, 'on-delay', { x: 4, y: 0 }).program;
  logo = addBlock(logo, 'output', { x: 8, y: 0 }).program;
  for (const link of [
    { from: 'B001', to: 'B002', pin: 0 },
    { from: 'B002', to: 'B003', pin: 0 },
  ]) {
    const joined = connect(logo, link);
    if (!joined.ok) {
      throw new Error(joined.error);
    }
    logo = joined.value;
  }
  return logo;
}

/** The schematic's LOGO on the panel, with its supply terminals named as the model names them. */
function panel(
  type: DeviceType,
  supply: readonly [string, string],
  extra: readonly (readonly [string, string])[] = [],
): Assembly {
  const [plus, minus] = supply;
  return {
    devices: [
      MAINS_FEED_DEVICE,
      device('Q1', 'mcb-2p'),
      device('LOGO', type, { program: program() }),
      device('S1', 'np9-green'),
      device('H1', 'nd9-230v'),
    ],
    wires: wires(
      ['feed:L', 'Q1:1'],
      ['feed:N', 'Q1:3'],
      ['Q1:2', `LOGO:${plus}`],
      ['Q1:2', 'S1:13'],
      ['Q1:2', 'LOGO:Q1.1'],
      ['Q1:4', `LOGO:${minus}`],
      ['S1:14', 'LOGO:I1'],
      ['LOGO:Q1.2', 'H1:X1'],
      ['H1:X2', 'Q1:4'],
      ...extra,
    ),
    jumpers: [],
  };
}

describe('checkAssembly: a LOGO', () => {
  it('passes a LOGO 230RCE wired as the schematic, its program run on both sides', () => {
    const result = check(LOGO_LAMP, panel('logo-230rce', ['L1', 'N']));
    expect(result.issues).toEqual([]);
    expect(result.verdict).toBe('correct');
  });

  it('finds an output wired to the wrong Q', () => {
    const result = check(LOGO_LAMP, {
      ...panel('logo-230rce', ['L1', 'N']),
      wires: panel('logo-230rce', ['L1', 'N']).wires.map((wire) =>
        wire.from.terminal === 'Q1.2'
          ? { ...wire, from: { ...wire.from, terminal: 'Q2.2' } }
          : wire,
      ),
    });
    expect(result.verdict).not.toBe('correct');
  });

  it('asks for the 230RCE when the schematic feeds the LOGO from the mains', () => {
    const result = check(LOGO_LAMP, panel('logo-12-24rce', ['L+', 'M']));
    expect(result.issues.map((issue) => issue.kind)).toContain('wrong-type');
    expect(result.verdict).toBe('incomplete');
  });
});
