/**
 * The LOGO's calendar. Its clock is a number of seconds since 2000-01-01 00:00, and it moves with
 * the simulated time: the core never reads the computer's clock.
 */

export const DAY_S = 86_400;
const MINUTES = 60;

/** The Monday a program's clock starts at unless the user sets another time: 2026-01-05, 08:00. */
export const DEFAULT_CLOCK_S = clockAt(20_260_105, 8 * MINUTES);

/** A moment as the clock blocks see it. */
export interface Moment {
  /** The date as the number yyyymmdd. */
  readonly date: number;
  /** Minutes after midnight. */
  readonly minute: number;
  /** 0 is Monday. */
  readonly weekday: number;
}

function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysIn(year: number, month: number): number {
  if (month === 2) {
    return isLeap(year) ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** The days from 2000-01-01 to a date yyyymmdd; a day past the end of its month runs on. */
export function dayNumber(date: number): number {
  const [year, month] = [Math.floor(date / 10_000), Math.floor(date / 100) % 100];
  let days = (date % 100) - 1;
  for (let y = 2000; y < year; y++) {
    days += isLeap(y) ? 366 : 365;
  }
  for (let m = 1; m < month; m++) {
    days += daysIn(year, m);
  }
  return days;
}

/** The clock at a date yyyymmdd, some minutes after midnight. */
export function clockAt(date: number, minute: number): number {
  return dayNumber(date) * DAY_S + minute * MINUTES;
}

/** The last moment the clock can be set to: the end of 2099, as far as its dates go. */
export const LAST_CLOCK_S = clockAt(20_991_231, 24 * MINUTES - 1);

/** The date, time and day of the week the clock shows. */
export function dateOf(clockS: number): Moment {
  const days = Math.floor(clockS / DAY_S);
  let [year, month, left] = [2000, 1, days];
  while (left >= (isLeap(year) ? 366 : 365)) {
    left -= isLeap(year) ? 366 : 365;
    year++;
  }
  while (left >= daysIn(year, month)) {
    left -= daysIn(year, month);
    month++;
  }
  return {
    date: year * 10_000 + month * 100 + left + 1,
    minute: Math.floor((clockS - days * DAY_S) / MINUTES),
    // 2000-01-01 was a Saturday.
    weekday: (days + 5) % 7,
  };
}
