import { DAY_S, dateOf, dayNumber } from './calendar';
import { next, param, type Rule, type Step } from './rule';

const DAY_MIN = 24 * 60;

/** A pulse of one cycle when the clock passes `atS`; it stays while the cycle is repeated. */
function passed(step: Step, atS: number): boolean {
  const { before, now } = step.clock;
  return (atS > before && atS <= now) || (step.dtS === 0 && step.own.out);
}

interface CamEvent {
  readonly atS: number;
  readonly on: boolean;
}

/** When the three cams switched on and off over the last week, up to now. */
function camEvents(step: Step): CamEvent[] {
  const today = Math.floor(step.clock.now / DAY_S);
  const weekday = dateOf(step.clock.now).weekday;
  const events: CamEvent[] = [];
  for (let back = 0; back <= 8; back++) {
    const bit = 1 << ((weekday + 14 - back) % 7);
    for (const cam of ['1', '2', '3']) {
      const [on, off] = [param(step, `on${cam}`), param(step, `off${cam}`)];
      if ((param(step, `days${cam}`) & bit) === 0) {
        continue;
      }
      const midnight = (today - back) * DAY_S;
      // An off time before the on time is of the next day.
      const late = on >= 0 && off <= on ? DAY_MIN : 0;
      events.push(...(on >= 0 ? [{ atS: midnight + on * 60, on: true }] : []));
      events.push(...(off >= 0 ? [{ atS: midnight + (off + late) * 60, on: false }] : []));
    }
  }
  return events.filter((event) => event.atS <= step.clock.now);
}

/** The last switching before now decides, so of overlapping cams the earliest off time wins. */
const weekly: Rule = (step) => {
  const events = camEvents(step);
  if (param(step, 'pulse') === 1) {
    return next(step, { out: events.some((event) => event.on && passed(step, event.atS)) });
  }
  const last = events.reduce<CamEvent | null>(
    (latest, event) => (latest === null || event.atS > latest.atS ? event : latest),
    null,
  );
  return next(step, { out: last?.on ?? false });
};

/** A date yyyymmdd moved to another month, counting months from year 0. */
function inMonth(months: number, day: number): number {
  return Math.floor(months / 12) * 10_000 + ((months % 12) + 1) * 100 + day;
}

const monthsOf = (date: number): number =>
  Math.floor(date / 10_000) * 12 + (Math.floor(date / 100) % 100) - 1;

/**
 * The last time a yearly timer switched on by today, and when it switches off after that: every
 * `every` months, or only once.
 */
function lastPeriod(
  today: number,
  dates: { readonly on: number; readonly off: number; readonly every: number },
): { readonly on: number; readonly off: number } {
  const { on, off, every } = dates;
  if (every === 0) {
    return { on, off };
  }
  const onDay = on % 100;
  const steps = Math.floor((monthsOf(today) - monthsOf(on)) / every);
  const same = inMonth(monthsOf(on) + steps * every, onDay);
  const starts = monthsOf(same > today ? inMonth(monthsOf(same) - every, onDay) : same);
  const length = (((monthsOf(off) - monthsOf(on)) % every) + every) % every;
  const ends = inMonth(starts + length, off % 100);
  const begins = inMonth(starts, onDay);
  return { on: begins, off: ends > begins ? ends : inMonth(starts + length + every, off % 100) };
}

const yearly: Rule = (step) => {
  const [on, off] = [param(step, 'onDate'), param(step, 'offDate')];
  const every = param(step, 'monthly') === 1 ? 1 : param(step, 'yearly') === 1 ? 12 : 0;
  const { date } = dateOf(step.clock.now);
  const period = lastPeriod(date, { on, off, every });
  const started = period.on >= on && date >= period.on;
  if (param(step, 'pulse') === 1) {
    const atS = dayNumber(period.on) * DAY_S;
    const lastYear = Math.floor(period.on / 10_000) <= Math.floor(off / 10_000);
    return next(step, { out: started && lastYear && passed(step, atS) });
  }
  // A monthly timer runs to the end of its last year; a yearly one, to its last off date.
  const last = every === 1 ? Math.floor(off / 10_000) * 10_000 + 1231 : off;
  return next(step, { out: started && date < period.off && period.off <= last });
};

const RAD = Math.PI / 180;
/** How far under the horizon the sun's centre is when its edge shows, with the air's refraction. */
const HORIZON = -0.833;

/** The minutes after midnight, UTC, of sunrise and sunset, or whether the sun stays up or down. */
function sunTimes(
  day: number,
  place: { readonly longitude: number; readonly latitude: number },
): { readonly rise: number; readonly set: number } | 'up' | 'down' {
  const noon = day - place.longitude / 360;
  const anomaly = (357.5291 + 0.985_600_28 * noon) * RAD;
  const centre =
    1.9148 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly) + 0.0003 * Math.sin(3 * anomaly);
  const longitude = anomaly + (centre + 180 + 102.9372) * RAD;
  const transit = noon - day + 0.0053 * Math.sin(anomaly) - 0.0069 * Math.sin(2 * longitude) + 0.5;
  const tilt = Math.asin(Math.sin(longitude) * Math.sin(23.4397 * RAD));
  const latitude = place.latitude * RAD;
  const cosine =
    (Math.sin(HORIZON * RAD) - Math.sin(latitude) * Math.sin(tilt)) /
    (Math.cos(latitude) * Math.cos(tilt));
  if (Math.abs(cosine) > 1) {
    return cosine < 0 ? 'up' : 'down';
  }
  const half = Math.acos(cosine) / RAD / 360;
  return { rise: (transit - half) * DAY_MIN, set: (transit + half) * DAY_MIN };
}

const astro: Rule = (step) => {
  const { date, minute } = dateOf(step.clock.now);
  const sun = sunTimes(dayNumber(date), {
    longitude: param(step, 'longitude'),
    latitude: param(step, 'latitude'),
  });
  if (typeof sun === 'string') {
    return next(step, { out: sun === 'up' });
  }
  const zone = param(step, 'zone') * 60;
  const rise = sun.rise + zone + param(step, 'sunriseMin');
  const set = sun.set + zone + param(step, 'sunsetMin');
  return next(step, { out: minute >= rise && minute < set });
};

export const CLOCK_RULES = { weekly, yearly, astro } as const satisfies Record<string, Rule>;
