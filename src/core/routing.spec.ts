import { describe, expect, it } from 'vitest';
import { EMPTY_ASSEMBLY, MAINS_FEED_DEVICE, addDevice, addWire, withFeed } from './assembly';
import { CLASS_PANEL, fittedPanel, terminalPoint, type Duct } from './geometry';
import {
  addBend,
  clearRoutes,
  dragBend,
  dragSegment,
  keepOnPlate,
  orthogonal,
  removeBend,
  setRoute,
  wireRoutes,
} from './routing';
import type { Assembly, Point, Result } from './types';

function unwrap<T>(result: Result<T, string>): T {
  if (!result.ok) {
    throw new Error(`Expected success, got ${result.error}`);
  }
  return result.value;
}

/** A breaker Q1 and two push buttons on the upper rail, with the mains feed. */
function panel(): Assembly {
  let assembly = withFeed(EMPTY_ASSEMBLY);
  for (const [type, x] of [
    ['mcb-2p', 20],
    ['np9-green', 300],
    ['np9-red', 500],
  ] as const) {
    assembly = unwrap(addDevice(assembly, { type, at: { kind: 'rail', rail: 0, x } })).assembly;
  }
  return assembly;
}

function wired(...pairs: readonly (readonly [string, string])[]): Assembly {
  return pairs.reduce((assembly, [from, to]) => {
    const [a = '', ta = ''] = from.split(':');
    const [b = '', tb = ''] = to.split(':');
    const added = addWire(
      assembly,
      { device: a, terminal: ta },
      { device: b, terminal: tb },
      'black',
    );
    return unwrap(added).assembly;
  }, panel());
}

const DUCTS = fittedPanel([]).ducts;
const [TOP_DUCT, MIDDLE_DUCT] = DUCTS as [Duct, Duct];

function inside(duct: Duct, y: number): boolean {
  return y > duct.y && y < duct.y + duct.height;
}

function isOrthogonal(points: readonly Point[]): boolean {
  return points.slice(1).every((to, index) => {
    const from = points[index] ?? to;
    return from.x === to.x || from.y === to.y;
  });
}

/** The horizontal runs of a path, as their heights. */
function runs(points: readonly Point[]): number[] {
  return points.slice(1).flatMap((to, index) => {
    const from = points[index] ?? to;
    return from.y === to.y && from.x !== to.x ? [to.y] : [];
  });
}

function routeOf(assembly: Assembly, id = 'w1'): readonly Point[] {
  return wireRoutes(assembly, fittedPanel(assembly.extras)).get(id) ?? [];
}

describe('wireRoutes: through the ducts', () => {
  it('runs a wire between two bottom terminals along the duct under the rail', () => {
    const route = routeOf(wired(['d2:14', 'd3:12']));
    expect(isOrthogonal(route)).toBe(true);
    expect(runs(route).every((y) => inside(MIDDLE_DUCT, y))).toBe(true);
    expect(runs(route)).toHaveLength(1);
  });

  it('runs a wire between two top terminals along the duct over the rail', () => {
    const route = routeOf(wired(['d2:13', 'd3:11']));
    expect(runs(route).every((y) => inside(TOP_DUCT, y))).toBe(true);
  });

  it('goes down the side of the plate between a top and a bottom terminal', () => {
    const route = routeOf(wired(['d2:13', 'd3:12']));
    expect(isOrthogonal(route)).toBe(true);
    const heights = runs(route);
    expect(heights.some((y) => inside(TOP_DUCT, y))).toBe(true);
    expect(heights.some((y) => inside(MIDDLE_DUCT, y))).toBe(true);
    const rail = CLASS_PANEL.rails[0] ?? { x: 0, length: 0 };
    const outside = (x: number) => x < rail.x || x > rail.x + rail.length;
    expect(route.some((point) => outside(point.x))).toBe(true);
  });

  it('starts and ends on the terminals', () => {
    const assembly = wired(['d2:14', 'd3:12']);
    const [, start, end] = ['', '14', '12'].map((terminal, index) => {
      const device = assembly.devices.find((placed) => placed.id === (index === 1 ? 'd2' : 'd3'));
      return device === undefined ? undefined : terminalPoint(device, terminal);
    });
    const route = routeOf(assembly);
    expect([route[0], route.at(-1)]).toEqual([start, end]);
  });

  it('gives each wire in a duct its own lane', () => {
    const assembly = wired(['d2:14', 'd3:12'], ['d1:2', 'd3:X2']);
    const first = runs(routeOf(assembly, 'w1'));
    const second = runs(routeOf(assembly, 'w2'));
    expect(first[0]).not.toBe(second[0]);
  });

  it('takes a wire from a side terminal out sideways before turning to the duct', () => {
    const route = routeOf(wired([`${MAINS_FEED_DEVICE.id}:L`, 'd1:1']));
    const [start, next] = route;
    expect(next?.y).toBe(start?.y);
    expect((next?.x ?? 0) > (start?.x ?? 0)).toBe(true);
  });
});

describe('routes set by hand', () => {
  it('keeps the bends the user placed, squared off to the terminals, until cleared', () => {
    const assembly = wired(['d2:14', 'd3:12']);
    const bends = [
      { x: 320, y: 250 },
      { x: 510, y: 250 },
    ];
    const set = unwrap(setRoute(assembly, 'w1', bends));
    const route = routeOf(set);
    expect(isOrthogonal(route)).toBe(true);
    expect(runs(route)).toContain(250);
    expect(routeOf(clearRoutes(set))).toEqual(routeOf(assembly));
    expect(setRoute(assembly, 'w9', bends)).toEqual({ ok: false, error: 'unknown-wire' });
  });
});

describe('editing a route', () => {
  const full: Point[] = [
    { x: 0, y: 0 },
    { x: 0, y: 50 },
    { x: 100, y: 50 },
    { x: 100, y: 0 },
  ];

  it('squares off any two points that are not in line', () => {
    expect(
      orthogonal([
        { x: 0, y: 0 },
        { x: 10, y: 20 },
        { x: 10, y: 20 },
        { x: 30, y: 20 },
      ]),
    ).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 20 },
      { x: 10, y: 20 },
      { x: 30, y: 20 },
    ]);
  });

  it('moves a run between two bends across itself, keeping it square', () => {
    expect(dragSegment(full, 1, { x: 40, y: 70 })).toEqual([
      { x: 0, y: 70 },
      { x: 100, y: 70 },
    ]);
  });

  it('moves a run that ends on a terminal with a short jog out of the terminal', () => {
    expect(dragSegment(full, 0, { x: 20, y: 30 })).toEqual([
      { x: 0, y: 6 },
      { x: 20, y: 6 },
      { x: 20, y: 50 },
      { x: 100, y: 50 },
    ]);
    expect(dragSegment(full, 2, { x: 80, y: 30 })).toEqual([
      { x: 0, y: 50 },
      { x: 80, y: 50 },
      { x: 80, y: 6 },
      { x: 100, y: 6 },
    ]);
  });

  it('moves a bend, adds one on a run and takes one away, to the millimetre', () => {
    expect(dragBend(full, 1, { x: 10.4, y: 60.6 })).toEqual([
      { x: 10, y: 61 },
      { x: 100, y: 50 },
    ]);
    expect(addBend(full, 1, { x: 50.2, y: 50 })).toEqual([
      { x: 0, y: 50 },
      { x: 50, y: 50 },
      { x: 100, y: 50 },
    ]);
    expect(removeBend(full, 2)).toEqual([{ x: 0, y: 50 }]);
  });

  it('keeps the bends on the plate', () => {
    expect(
      keepOnPlate(
        [
          { x: -5, y: 20 },
          { x: 900, y: -17 },
        ],
        CLASS_PANEL,
      ),
    ).toEqual([
      { x: 2, y: 20 },
      { x: CLASS_PANEL.width - 2, y: 2 },
    ]);
  });
});
