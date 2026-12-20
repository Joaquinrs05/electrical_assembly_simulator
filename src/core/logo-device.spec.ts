import { describe, expect, it } from 'vitest';
import { addBlock, connect, setParam } from './logo/edit';
import { EMPTY_PROGRAM, type BlockKind, type LogoProgram } from './logo/program';
import { parseProgram } from './logo/program-io';
import { isProgrammable, loadProgram, programOf } from './logo/transfer';
import { parseAssembly, serializeAssembly } from './serialization';
import { advance, simulate, type SimState } from './simulator';
import { FEED, circuit, device, isLit, powered, press, release } from './test-circuits';
import type { Assembly, Result } from './types';

function must<T, E>(result: Result<T, E>): T {
  if (!result.ok) {
    throw new Error('Expected success');
  }
  return result.value;
}

/** I1 → (a block) → Q1, or I1 → Q1 straight. */
function through(
  kind: BlockKind | null,
  params: Readonly<Record<string, number>> = {},
): LogoProgram {
  let program = addBlock(EMPTY_PROGRAM, 'input', { x: 0, y: 0 }).program;
  program = addBlock(program, 'output', { x: 8, y: 0 }).program;
  if (kind === null) {
    return must(connect(program, { from: 'B001', to: 'B002', pin: 0 }));
  }
  program = addBlock(program, kind, { x: 4, y: 0 }).program;
  for (const [key, value] of Object.entries(params)) {
    program = must(setParam(program, { id: 'B003', key, value }));
  }
  program = must(connect(program, { from: 'B001', to: 'B003', pin: 0 }));
  return must(connect(program, { from: 'B003', to: 'B002', pin: 0 }));
}

/** A LOGO 230RCE fed from Q1; S1 brings L to I1; Q1 of the LOGO lights H1 at 230 V. */
function at230(program: LogoProgram | undefined): Assembly {
  return circuit(
    [
      device('U1', 'logo-230rce', program === undefined ? undefined : { program }),
      device('S1', 'np9-green'),
      device('H1', 'nd9-230v'),
    ],
    ['Q1:2', 'U1:L1'],
    ['Q1:4', 'U1:N'],
    ['Q1:2', 'S1:13'],
    ['S1:14', 'U1:I1'],
    ['U1:L1', 'U1:Q1.1'],
    ['U1:Q1.2', 'H1:X1'],
    ['H1:X2', 'U1:N'],
  );
}

/** A LOGO 12/24RCE fed from the power supply; S1 brings +24 V to I1; Q1 lights H1 at 24 V. */
function at24(program: LogoProgram): Assembly {
  return circuit(
    [
      device('U1', 'logo-12-24rce', { program }),
      device('S1', 'np9-green'),
      device('H1', 'nd9-24v'),
    ],
    ['V1:+V1', 'U1:L+'],
    ['V1:-V1', 'U1:M'],
    ['V1:+V2', 'S1:13'],
    ['S1:14', 'U1:I1'],
    ['U1:L+', 'U1:Q1.1'],
    ['U1:Q1.2', 'H1:X1'],
    ['H1:X2', 'V1:-V2'],
  );
}

describe('the LOGO on the panel', () => {
  it('runs its program: the button on I1 lights the lamp on Q1, at 230 V', () => {
    const panel = at230(through(null));
    const on = powered(panel);
    expect(isLit(simulate(panel, on), 'H1', 'X1-X2')).toBe(false);
    const held = press(panel, on, 'S1', 'button');
    expect(isLit(simulate(panel, held), 'H1', 'X1-X2')).toBe(true);
    expect(isLit(simulate(panel, release(panel, held, 'S1', 'button')), 'H1', 'X1-X2')).toBe(false);
  });

  it('runs at 24 V too, the 12/24RCE fed from the power supply', () => {
    const panel = at24(through('not'));
    expect(isLit(simulate(panel, powered(panel)), 'H1', 'X1-X2')).toBe(true);
    expect(
      isLit(simulate(panel, press(panel, powered(panel), 'S1', 'button')), 'H1', 'X1-X2'),
    ).toBe(false);
  });

  it('does nothing without a program, or without power', () => {
    expect(
      isLit(
        simulate(
          at230(undefined),
          press(at230(undefined), powered(at230(undefined)), 'S1', 'button'),
        ),
        'H1',
        'X1-X2',
      ),
    ).toBe(false);
    const panel = at230(through('not'));
    expect(isLit(simulate(panel, powered(panel)), 'H1', 'X1-X2')).toBe(true);
    const off = press(panel, powered(panel), 'Q1', 'lever');
    expect(isLit(simulate(panel, off), 'H1', 'X1-X2')).toBe(false);
  });

  it('counts time for its timers as the simulation runs', () => {
    const panel = at230(through('on-delay', { delayS: 3 }));
    const held = simulate(panel, press(panel, powered(panel), 'S1', 'button'));
    expect(isLit(held, 'H1', 'X1-X2')).toBe(false);
    const almost = advance(panel, held.state, 2.9);
    expect(isLit(almost, 'H1', 'X1-X2')).toBe(false);
    expect(isLit(advance(panel, almost.state, 0.2), 'H1', 'X1-X2')).toBe(true);
  });

  it('burns the input of a 24 V LOGO fed with 230 V', () => {
    const panel = circuit(
      [device('U1', 'logo-12-24rce', { program: through(null) })],
      ['V1:+V1', 'U1:L+'],
      ['V1:-V1', 'U1:M'],
      ['Q1:2', 'U1:I1'],
      ['Q1:4', 'U1:M'],
    );
    const events = simulate(panel, powered(panel)).events;
    expect(events.some((event) => event.kind === 'burnt' || event.kind === 'tripped')).toBe(true);
  });
});

describe('the keys, the screen and the analog inputs of the LOGO', () => {
  const at = { x: 0, y: 0 };
  const read = (...blocks: unknown[]): LogoProgram => {
    const program = parseProgram({ blocks });
    if (program === null) {
      throw new Error('not a program');
    }
    return program;
  };

  it('reads its cursor keys while they are held', () => {
    const panel = at230(
      read(
        { id: 'B001', kind: 'cursor', inputs: [], params: { number: 1 }, at },
        { id: 'B002', kind: 'output', inputs: ['B001'], params: { number: 1 }, at },
      ),
    );
    const on = powered(panel);
    expect(isLit(simulate(panel, on), 'H1', 'X1-X2')).toBe(false);
    const held = press(panel, on, 'U1', 'C1');
    expect(isLit(simulate(panel, held), 'H1', 'X1-X2')).toBe(true);
    expect(isLit(simulate(panel, release(panel, held, 'U1', 'C1')), 'H1', 'X1-X2')).toBe(false);
  });

  it('shows its messages, and OK acknowledges them', () => {
    const panel = at230(
      read(
        { id: 'B001', kind: 'input', inputs: [], params: { number: 1 }, at },
        {
          id: 'B002',
          kind: 'message',
          inputs: ['B001'],
          params: { messagePriority: 0, acknowledge: 1 },
          text: 'Paro',
          at,
        },
      ),
    );
    const screen = (state: SimState) => simulate(panel, state).state.devices['U1']?.logo?.messages;
    const on = simulate(panel, powered(panel)).state;
    expect(screen(on)).toEqual([]);
    const held = simulate(panel, press(panel, on, 'S1', 'button')).state;
    const after = simulate(panel, release(panel, held, 'S1', 'button')).state;
    expect(screen(after)).toEqual(['Paro']);
    expect(screen(press(panel, after, 'U1', 'OK'))).toEqual([]);
  });

  it('12/24RCE: 24 V on I1 reads 1000 on AI3, as over 10 V does; the 230RCE has no analog inputs', () => {
    const program = read(
      { id: 'B001', kind: 'analog-input', inputs: [], params: { number: 3 }, at },
      {
        id: 'B002',
        kind: 'analog-threshold',
        inputs: ['B001'],
        params: { onLevel: 999, offLevel: 999 },
        at,
      },
      { id: 'B003', kind: 'output', inputs: ['B002'], params: { number: 1 }, at },
    );
    const low = at24(program);
    expect(isLit(simulate(low, powered(low)), 'H1', 'X1-X2')).toBe(false);
    expect(isLit(simulate(low, press(low, powered(low), 'S1', 'button')), 'H1', 'X1-X2')).toBe(
      true,
    );
    const high = at230(program);
    expect(isLit(simulate(high, press(high, powered(high), 'S1', 'button')), 'H1', 'X1-X2')).toBe(
      false,
    );
  });
});

describe('saving a LOGO', () => {
  it('keeps its program in the saved assembly', () => {
    const panel = at230(through('on-delay', { delayS: 4 }));
    const read = parseAssembly(serializeAssembly(panel));
    expect(read.ok && read.value.devices.find((item) => item.id === 'U1')?.settings).toEqual({
      program: through('on-delay', { delayS: 4 }),
    });
  });

  it('refuses a saved LOGO whose program is not valid', () => {
    const text = serializeAssembly(at230(through(null))).replace('"B001"', '"B009"');
    expect(parseAssembly(text).ok).toBe(false);
  });

  it('saves the program since version 7', () => {
    const saved = JSON.parse(serializeAssembly(at230(undefined))) as { version: number };
    expect(saved.version).toBeGreaterThanOrEqual(7);
    expect(FEED).toBe('feed');
  });
});

describe('loading a program into a LOGO', () => {
  it('replaces its program, and refuses devices that are not a LOGO', () => {
    const panel = at230(undefined);
    expect(isProgrammable(panel, 'U1')).toBe(true);
    expect(isProgrammable(panel, 'S1')).toBe(false);
    expect(programOf(panel, 'U1')).toEqual(EMPTY_PROGRAM);
    const loaded = loadProgram(panel, 'U1', through(null));
    expect(loaded.ok && programOf(loaded.value, 'U1')).toEqual(through(null));
    expect(loadProgram(panel, 'S1', through(null))).toEqual({ ok: false, error: 'not-a-logo' });
    expect(loadProgram(panel, 'U9', through(null))).toEqual({ ok: false, error: 'unknown-device' });
  });
});
