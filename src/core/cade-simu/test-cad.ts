/**
 * Builders for CADe_SIMU files in the specs. The class files are not in the repo, so the specs
 * write their own small schematics in the same format. Only the specs use this module.
 */

type At = readonly [number, number];

/** A CADe_SIMU file with the given records, ending like the files CADe_SIMU V4.2 saves. */
export function cad(...records: readonly string[]): string {
  return `CADe_SIMU*${records.join('*')}$$$*1*1*1*2*4*0*1*0*0*279*210&&&*`;
}

/** A symbol: its code, its label, the names after the label (pins, then settings) and its origin. */
export function symbol(code: number, label: string, names: readonly string[], at: At): string {
  const tail = ['0', '0', '-15', '-3', '9', '15', '0', '0', '0', '1', '0', '0', '0#'];
  return [
    '0',
    `${String(code)}#${label}##${names.join('#')}#`,
    ...['1', '1', '0', '0', '0', '0', '0', '0'],
    String(at[0]),
    String(at[1]),
    ...tail,
  ].join('*');
}

function segment(code: number, from: At, to: At): string {
  return [
    '0',
    `${String(code)}##########`,
    ...Array<string>(8).fill('0'),
    ...[from[0], from[1], to[0], to[1]].map(String),
    ...Array<string>(10).fill('0'),
    '0#',
  ].join('*');
}

/** One wire of a given kind: 4000 on +/L, 4009 on −/N, 4018 and 4019 plain. */
export function wire(code: number, from: At, to: At): string {
  return segment(code, from, to);
}

/** Wires along a path of points, one wire per stretch. */
export function path(first: At, ...rest: readonly At[]): string[] {
  let from = first;
  return rest.map((to) => {
    const wire = segment(4018, from, to);
    from = to;
    return wire;
  });
}

/** A junction point, which joins the wires that pass through it. */
export function junction(at: At): string {
  return segment(4001, at, at);
}

/**
 * Start-stop of relay K1 with self-holding: P (NC) stops, M (NO) starts, one K1 contact holds it
 * in and another lights H1 between L and N. No breaker is drawn, like in the class exercises.
 */
export const START_STOP_RECORDS: readonly string[] = [
  symbol(20000, 'XXX', [], [42, 486]),
  symbol(3000, '-X', [], [10, 10]),
  symbol(3001, '-X', [], [10, 20]),
  symbol(3014, '-V', ['1', '2', '3', '4', 'PE'], [30, 30]),
  symbol(8001, '-P', ['11', '12'], [30, 60]),
  symbol(8000, '-M', ['13', '14'], [30, 80]),
  symbol(9000, '-K1', ['A1', 'A2'], [30, 100]),
  symbol(7000, '-K1', ['13', '14'], [50, 80]),
  symbol(7000, '-K1', ['13', '14'], [80, 40]),
  symbol(9008, '-H1', ['X1', 'X2', '0'], [80, 60]),
  ...path([10, 10], [80, 10]),
  ...path([10, 20], [90, 20]),
  junction([30, 10]),
  ...path([30, 10], [30, 30]),
  junction([36, 20]),
  ...path([36, 20], [36, 30]),
  ...path([30, 48], [30, 60]),
  ...path([30, 72], [30, 80]),
  ...path([30, 92], [30, 100]),
  ...path([30, 112], [30, 120], [36, 120], [36, 48]),
  junction([30, 76]),
  ...path([30, 76], [50, 76], [50, 80]),
  junction([30, 96]),
  ...path([30, 96], [50, 96], [50, 92]),
  ...path([80, 10], [80, 40]),
  ...path([80, 52], [80, 60]),
  ...path([80, 72], [80, 80], [90, 80], [90, 20]),
];

export const START_STOP = cad(...START_STOP_RECORDS);

/** The start-stop with a third K1 contact that lights H2, so K1 needs three changeovers. */
export const THREE_CONTACTS = cad(
  ...START_STOP_RECORDS,
  symbol(7000, '-K1', ['13', '14'], [110, 40]),
  symbol(9008, '-H2', ['X1', 'X2', '0'], [110, 60]),
  ...path([80, 10], [110, 10], [110, 40]),
  ...path([110, 52], [110, 60]),
  junction([90, 50]),
  ...path([110, 72], [110, 76], [96, 76], [96, 50], [90, 50]),
);

/**
 * M starts K1 while held; K1 lights H1 through an NO contact and H2 through an NC contact, both
 * taken from L, so one changeover can do both.
 */
export const SELECTOR = cad(
  symbol(3000, '-X', [], [10, 10]),
  symbol(3001, '-X', [], [10, 20]),
  symbol(3014, '-V', ['1', '2', '3', '4', 'PE'], [30, 30]),
  symbol(8000, '-M', ['13', '14'], [30, 60]),
  symbol(9000, '-K1', ['A1', 'A2'], [30, 80]),
  symbol(7000, '-K1', ['13', '14'], [80, 30]),
  symbol(7001, '-K1', ['11', '12'], [100, 30]),
  symbol(9008, '-H1', ['X1', 'X2', '0'], [80, 50]),
  symbol(9008, '-H2', ['X1', 'X2', '0'], [100, 50]),
  ...path([10, 10], [30, 10], [30, 30]),
  ...path([10, 20], [36, 20], [36, 30]),
  ...path([30, 10], [80, 10]),
  ...path([80, 10], [100, 10]),
  ...path([36, 20], [110, 20]),
  ...path([30, 48], [30, 60]),
  ...path([30, 72], [30, 80]),
  ...path([30, 92], [30, 100], [36, 100], [36, 48]),
  ...path([80, 10], [80, 30]),
  ...path([80, 42], [80, 50]),
  ...path([100, 10], [100, 30]),
  ...path([100, 42], [100, 50]),
  junction([100, 70]),
  ...path([80, 62], [80, 70], [110, 70], [110, 20]),
  ...path([100, 62], [100, 70]),
);

/**
 * A contactor whose breaker is drawn twice, once over the control circuit and once over the power
 * circuit, with its poles crossed: N reaches pole 1 above and pole 3 below.
 */
export const CONTACTOR = cad(
  symbol(3000, '-X', [], [10, 10]),
  symbol(3001, '-X', [], [10, 20]),
  symbol(6008, '-Q', ['1', '3', '2', '4'], [20, 30]),
  symbol(8001, '-Paro', ['11', '12'], [26, 60]),
  symbol(8000, '-Marc', ['13', '14'], [26, 80]),
  symbol(9000, '-KM1', ['A1', 'A2'], [26, 100]),
  symbol(7000, '-KM1', ['13', '14'], [40, 80]),
  symbol(3000, '-X', [], [100, 10]),
  symbol(3001, '-X', [], [100, 20]),
  symbol(6008, '-Q', ['1', '3', '2', '4'], [110, 30]),
  symbol(2001, '-KM1', ['1', '3', '5', '2', '4', '6'], [110, 60]),
  symbol(9008, '-H1', ['X1', 'X2', '0'], [110, 80]),
  ...path([10, 20], [20, 20], [20, 30]),
  ...path([10, 10], [26, 10], [26, 30]),
  ...path([26, 51], [26, 60]),
  ...path([26, 72], [26, 80]),
  ...path([26, 92], [26, 100]),
  ...path([26, 112], [26, 120], [20, 120], [20, 51]),
  junction([26, 76]),
  ...path([26, 76], [40, 76], [40, 80]),
  junction([26, 96]),
  ...path([26, 96], [40, 96], [40, 92]),
  ...path([100, 10], [110, 10], [110, 30]),
  ...path([100, 20], [116, 20], [116, 30]),
  ...path([110, 51], [110, 60]),
  ...path([110, 72], [110, 80]),
  ...path([110, 92], [110, 100], [130, 100], [130, 45], [116, 45], [116, 51]),
);

/** A three-wire sensor starts an off-delay timer of 5 s, whose NC timed contact lights H1 at 24 V. */
export const TIMED_SENSOR = cad(
  symbol(3000, '-X', [], [10, 10]),
  symbol(3001, '-X', [], [10, 20]),
  symbol(3014, '-V', ['1', '2', '3', '4', 'PE'], [30, 30]),
  symbol(7507, '-B1', ['+', '-', 'S'], [30, 60]),
  symbol(9005, '-KT1', ['A1', 'A2', '0', '5'], [50, 70]),
  symbol(7009, '-KT1', ['55', '56'], [70, 40]),
  symbol(9008, '-H1', ['X1', 'X2', '0'], [70, 60]),
  ...path([10, 10], [30, 10], [30, 30]),
  ...path([10, 20], [36, 20], [36, 30]),
  ...path([30, 48], [30, 60]),
  ...path([30, 72], [30, 80], [36, 80], [36, 48]),
  ...path([39, 66], [50, 66], [50, 70]),
  ...path([50, 82], [50, 90], [36, 90], [36, 80]),
  junction([30, 54]),
  ...path([30, 54], [44, 54], [44, 36], [70, 36], [70, 40]),
  ...path([70, 52], [70, 60]),
  ...path([70, 72], [70, 95], [36, 95], [36, 90]),
);

/**
 * K1 is always on; its NO contact lights H1 from +24 V and its NC contact lights H2 from L, so the
 * two contacts need two changeovers.
 */
export const MIXED_COMMONS = cad(
  symbol(3000, '-X', [], [10, 10]),
  symbol(3001, '-X', [], [10, 20]),
  symbol(3014, '-V', ['1', '2', '3', '4', 'PE'], [30, 30]),
  symbol(9000, '-K1', ['A1', 'A2'], [30, 60]),
  symbol(7000, '-K1', ['13', '14'], [60, 40]),
  symbol(9008, '-H1', ['X1', 'X2', '0'], [60, 60]),
  symbol(7001, '-K1', ['11', '12'], [90, 30]),
  symbol(9008, '-H2', ['X1', 'X2', '0'], [90, 50]),
  ...path([10, 10], [30, 10], [30, 30]),
  ...path([10, 20], [36, 20], [36, 30]),
  ...path([30, 48], [30, 60]),
  ...path([30, 72], [30, 80], [36, 80], [36, 48]),
  junction([30, 54]),
  ...path([30, 54], [50, 54], [50, 36], [60, 36], [60, 40]),
  ...path([60, 52], [60, 60]),
  junction([36, 64]),
  ...path([60, 72], [60, 76], [44, 76], [44, 64], [36, 64]),
  ...path([30, 10], [90, 10], [90, 30]),
  ...path([90, 42], [90, 50]),
  ...path([90, 62], [90, 70], [100, 70], [100, 20], [36, 20]),
);

/** A two-wire sensor B lights H1 at 24 V while it detects. */
export const SENSOR_LAMP = cad(
  symbol(3000, '-X', [], [10, 10]),
  symbol(3001, '-X', [], [10, 20]),
  symbol(3014, '-V', ['1', '2', '3', '4', 'PE'], [30, 30]),
  symbol(7506, '-B', ['1', '2'], [30, 60]),
  symbol(9008, '-H1', ['X1', 'X2', '0'], [30, 80]),
  ...path([10, 10], [30, 10], [30, 30]),
  ...path([10, 20], [36, 20], [36, 30]),
  ...path([30, 48], [30, 60]),
  ...path([30, 72], [30, 80]),
  ...path([30, 92], [30, 100], [36, 100], [36, 48]),
);

/** The supply of the timer fixtures: mains → power supply V, + on (30, 48) and − on (36, 48). */
const TIMER_SUPPLY: readonly string[] = [
  symbol(3000, '-X', [], [10, 10]),
  symbol(3001, '-X', [], [10, 20]),
  symbol(3014, '-V', ['1', '2', '3', '4', 'PE'], [30, 30]),
  ...path([10, 10], [30, 10], [30, 30]),
  ...path([10, 20], [36, 20], [36, 30]),
];

/**
 * Like a class exam: M starts K1 and the on-delay timer KT1 (3 s). The NC contact of KT1 lights
 * H1 after a K1 contact, and its NO contact lights H2 straight from +, so the schematic draws the
 * two timed contacts with different commons.
 */
export const TIMER_COMMONS = cad(
  ...TIMER_SUPPLY,
  symbol(8000, '-M', ['13', '14'], [30, 60]),
  symbol(9000, '-K1', ['A1', 'A2'], [30, 80]),
  symbol(9004, '-KT1', ['A1', 'A2', '0', '3'], [50, 80]),
  symbol(7000, '-K1', ['13', '14'], [70, 40]),
  symbol(7005, '-KT1', ['55', '56'], [70, 60]),
  symbol(9008, '-H1', ['X1', 'X2', '0'], [70, 80]),
  symbol(7004, '-KT1', ['67', '68'], [100, 40]),
  symbol(9008, '-H2', ['X1', 'X2', '0'], [100, 60]),
  ...path([30, 48], [30, 60]),
  ...path([30, 72], [30, 80]),
  junction([30, 76]),
  ...path([30, 76], [50, 76], [50, 80]),
  ...path([30, 92], [30, 100], [36, 100], [36, 48]),
  ...path([50, 92], [50, 100], [36, 100]),
  junction([30, 54]),
  ...path([30, 54], [44, 54], [44, 36], [70, 36], [70, 40]),
  ...path([70, 36], [100, 36], [100, 40]),
  ...path([70, 52], [70, 60]),
  ...path([70, 72], [70, 80]),
  ...path([70, 92], [70, 100], [50, 100]),
  ...path([100, 52], [100, 60]),
  ...path([100, 72], [100, 100], [70, 100]),
);

/**
 * Like exercise 7: M starts the on-delay timer T1, whose two NO contacts start T2 at 24 V and
 * light L2 from the mains. One changeover cannot do both.
 */
export const TIMER_TWO_SUPPLIES = cad(
  ...TIMER_SUPPLY,
  symbol(8000, '-M', ['13', '14'], [30, 60]),
  symbol(9004, '-T1', ['A1', 'A2', '0', '3'], [30, 80]),
  symbol(7004, '-T1', ['67', '68'], [50, 70]),
  symbol(9004, '-T2', ['A1', 'A2', '0', '3'], [50, 90]),
  symbol(7004, '-T1', ['67', '68'], [80, 30]),
  symbol(9008, '-L2', ['X1', 'X2', '0'], [80, 50]),
  ...path([30, 48], [30, 60]),
  ...path([30, 72], [30, 80]),
  junction([30, 76]),
  ...path([30, 76], [44, 76], [44, 66], [50, 66], [50, 70]),
  ...path([50, 82], [50, 90]),
  ...path([30, 92], [30, 110], [36, 110], [36, 48]),
  ...path([50, 102], [50, 110], [36, 110]),
  ...path([30, 10], [80, 10], [80, 30]),
  ...path([80, 42], [80, 50]),
  ...path([80, 62], [80, 70], [90, 70], [90, 20], [36, 20]),
);

/**
 * M starts the on-delay timer KT1, whose NO contact lights H1 from + and whose NC contact lights
 * H2 from the common given: the same + (`'plus'`) or the mains (`'line'`).
 */
export function timerPair(common: 'plus' | 'line'): string {
  const ncFeed =
    common === 'plus' ? path([70, 36], [100, 36], [100, 40]) : path([30, 10], [100, 10], [100, 40]);
  return cad(
    ...TIMER_SUPPLY,
    symbol(8000, '-M', ['13', '14'], [30, 60]),
    symbol(9004, '-KT1', ['A1', 'A2', '0', '3'], [30, 80]),
    symbol(7004, '-KT1', ['67', '68'], [70, 40]),
    symbol(9008, '-H1', ['X1', 'X2', '0'], [70, 60]),
    symbol(7005, '-KT1', ['55', '56'], [100, 40]),
    symbol(9008, '-H2', ['X1', 'X2', '0'], [100, 60]),
    ...path([30, 48], [30, 60]),
    ...path([30, 72], [30, 80]),
    ...path([30, 92], [30, 100], [36, 100], [36, 48]),
    junction([30, 54]),
    ...path([30, 54], [44, 54], [44, 36], [70, 36], [70, 40]),
    ...ncFeed,
    ...path([70, 52], [70, 60]),
    ...path([70, 72], [70, 100], [36, 100]),
    ...path([100, 52], [100, 60]),
    ...path([100, 72], [100, 80], [110, 80], [110, 20], [36, 20]),
  );
}

/**
 * A LOGO drawn as CADe_SIMU draws it, with P1 left free: S1 brings L to I1, P2 is on N, and Q1
 * lights H1 from L. The LOGO symbol has no pin names; its origin is at (20, 40).
 */
export const LOGO_LAMP = cad(
  symbol(3000, '-X', [], [10, 10]),
  symbol(3001, '-X', [], [10, 20]),
  symbol(10202, 'LOGO', [], [20, 40]),
  symbol(8000, '-S1', ['13', '14'], [44, 25]),
  symbol(9008, '-H1', ['X1', 'X2', '0'], [38, 150]),
  ...path([10, 10], [110, 10]),
  ...path([10, 20], [110, 20]),
  junction([38, 20]),
  ...path([38, 20], [38, 40]),
  junction([44, 10]),
  ...path([44, 10], [44, 25]),
  ...path([44, 37], [44, 40]),
  junction([32, 10]),
  ...path([32, 10], [32, 30], [26, 30], [26, 142], [32, 142]),
  ...path([38, 142], [38, 150]),
  ...path([38, 162], [38, 170], [110, 170], [110, 20]),
);
