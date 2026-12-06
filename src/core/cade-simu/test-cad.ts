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
export const START_STOP = cad(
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
);
