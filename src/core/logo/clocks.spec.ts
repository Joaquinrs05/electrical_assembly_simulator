import { describe, expect, it } from 'vitest';
import { clockAt, dateOf } from './calendar';
import { blockById, type Block, type LogoProgram } from './program';
import { EMPTY_MEMORY, NO_INPUTS, scan } from './scan';
import { block, rig } from './test-logo';

const minutes = (hours: number, minute = 0): number => hours * 60 + minute;

/** Whether a block is on when the LOGO's clock shows a date (yyyymmdd) and time. */
function onAt(b: Block, date: number, minute = 0): boolean {
  const logo: LogoProgram = { ...rig(b), clockS: clockAt(date, minute) };
  return scan(logo, NO_INPUTS, EMPTY_MEMORY, 0).values.get(b.id) === true;
}

describe('the LOGO calendar', () => {
  it('knows dates, leap years and the day of the week', () => {
    expect(clockAt(20_000_101, 0)).toBe(0);
    expect(dateOf(clockAt(20_240_229, minutes(13, 5)))).toEqual({
      date: 20_240_229,
      minute: minutes(13, 5),
      weekday: 3,
    });
    expect(dateOf(clockAt(20_261_220, 0)).weekday).toBe(6);
    expect(dateOf(clockAt(20_261_231, minutes(24))).date).toBe(20_270_101);
  });
});

describe('weekly timer', () => {
  // The manual's example: three nested cams work from 1:00 to 1:40, the earliest off time.
  const nested = block('b', 'weekly', [], {
    days1: 127,
    on1: minutes(1),
    off1: minutes(2),
    days2: 127,
    on2: minutes(1, 10),
    off2: minutes(1, 50),
    days3: 127,
    on3: minutes(1, 20),
    off3: minutes(1, 40),
  });

  it('lets the earliest on and off times win', () => {
    const at = (...time: [number, number]) => onAt(nested, 20_261_221, minutes(...time));
    expect([at(0, 59), at(1, 0), at(1, 39), at(1, 40), at(1, 55)]).toEqual([
      false,
      true,
      true,
      false,
      false,
    ]);
  });

  it('follows its days, and a night cam ends the next day', () => {
    const friday = block('b', 'weekly', [], { days1: 16, on1: minutes(22), off1: minutes(6) });
    expect(onAt(friday, 20_261_218, minutes(21, 59))).toBe(false);
    expect(onAt(friday, 20_261_218, minutes(22))).toBe(true);
    expect(onAt(friday, 20_261_219, minutes(5, 59))).toBe(true);
    expect(onAt(friday, 20_261_219, minutes(6))).toBe(false);
    expect(onAt(block('b', 'weekly'), 20_261_218, minutes(12))).toBe(false);
  });

  it('gives a pulse of one cycle at the on time', () => {
    const pulse = block('b', 'weekly', [], { days1: 127, on1: minutes(8), pulse: 1 });
    const logo = { ...rig(pulse), clockS: clockAt(20_261_221, minutes(7, 59)) };
    const first = scan(logo, NO_INPUTS, EMPTY_MEMORY, 0);
    const second = scan(logo, NO_INPUTS, first.memory, 61);
    const again = scan(logo, NO_INPUTS, second.memory, 0);
    const third = scan(logo, NO_INPUTS, again.memory, 1);
    expect([first, second, again, third].map((s) => s.values.get('b'))).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });
});

describe('yearly timer: the examples of the manual', () => {
  const yearly = (params: Record<string, number>) => block('b', 'yearly', [], params);

  it('1: every year from 1 June to 31 August', () => {
    const b = yearly({ onDate: 20_000_601, offDate: 20_990_831 });
    expect([20_260_531, 20_260_601, 20_260_830, 20_260_831].map((d) => onAt(b, d))).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it('5: once, from 1 June 2008 to 31 August 2010', () => {
    const b = yearly({ onDate: 20_080_601, offDate: 20_100_831, yearly: 0 });
    expect([20_080_531, 20_081_224, 20_100_830, 20_100_831].map((d) => onAt(b, d))).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it('7: over the new year, and not again after its last year', () => {
    const b = yearly({ onDate: 20_081_215, offDate: 20_100_107 });
    expect(
      [20_080_105, 20_081_215, 20_090_106, 20_090_107, 20_091_220, 20_100_107, 20_101_220].map(
        (d) => onAt(b, d),
      ),
    ).toEqual([false, true, true, false, true, false, false]);
  });

  it('8: from the 1st to the 5th of each month until the end of 2010', () => {
    const b = yearly({ onDate: 20_080_101, offDate: 20_100_105, monthly: 1 });
    expect(
      [20_080_301, 20_080_304, 20_080_305, 20_101_204, 20_110_102].map((d) => onAt(b, d)),
    ).toEqual([true, true, false, true, false]);
  });

  it('gives a pulse of one cycle on its day', () => {
    const b = yearly({ onDate: 20_000_315, pulse: 1 });
    const logo = { ...rig(b), clockS: clockAt(20_260_314, minutes(23, 59)) };
    const first = scan(logo, NO_INPUTS, EMPTY_MEMORY, 0);
    const second = scan(logo, NO_INPUTS, first.memory, 61);
    const third = scan(logo, NO_INPUTS, second.memory, 1);
    expect([first, second, third].map((s) => s.values.get('b'))).toEqual([false, true, false]);
    expect(blockById(logo, 'b')?.kind).toBe('yearly');
  });
});

describe('astronomical clock', () => {
  // Madrid: on 21 June 2026 the sun rises about 5:45 and sets about 20:49, winter time (UTC+1).
  const madrid = block('b', 'astro', [], { longitude: -3.7, latitude: 40.42, zone: 1 });

  it('is on from sunrise to sunset, moved by its offsets', () => {
    const at = (...time: [number, number]) => onAt(madrid, 20_260_621, minutes(...time));
    expect([at(5, 35), at(5, 55), at(20, 40), at(20, 58)]).toEqual([false, true, true, false]);
    const early = { ...madrid, params: { ...madrid.params, sunriseMin: -30 } };
    expect(onAt(early, 20_260_621, minutes(5, 30))).toBe(true);
  });

  it('never rises or never sets near the pole', () => {
    const pole = { ...madrid, params: { ...madrid.params, latitude: 85 } };
    expect(onAt(pole, 20_260_621, 0)).toBe(true);
    expect(onAt(pole, 20_261_221, minutes(12))).toBe(false);
  });
});
