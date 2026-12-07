import { deviceDef, type TerminalSide } from './catalog';
import { fittedPanel, terminalPoint, type Duct, type PanelDef } from './geometry';
import {
  fail,
  ok,
  type Assembly,
  type Point,
  type Result,
  type TerminalRef,
  type Wire,
} from './types';

/** How far into a duct the first lane runs, and how far apart the lanes are. */
const LANE_FIRST = 6;
const LANE_GAP = 4;
/** How far a wire leaves a terminal on the side of a device before it turns. */
const STUB = 6;
/** How far in from the ends of the ducts a wire goes down from one duct to another. */
const SIDE_INSET = 8;

/** One end of a wire on the plate: where its terminal is and which way the terminal faces. */
interface End {
  readonly point: Point;
  readonly side: TerminalSide;
}

/**
 * The path of every wire on the plate, from terminal to terminal with square corners. A wire the
 * user has placed follows its own bends; the others run through the ducts: out of the terminal to
 * the nearest duct in the way it faces, along the duct in a lane of their own, and out to the
 * other terminal, going down the side of the plate when the two ends use different ducts.
 */
export function wireRoutes(
  assembly: Assembly,
  panel: PanelDef = fittedPanel(assembly.extras),
): Map<string, Point[]> {
  const used = new Map<number, number>();
  const lane = (duct: number): number => {
    const next = used.get(duct) ?? 0;
    used.set(duct, next + 1);
    return next;
  };
  const routes = new Map<string, Point[]>();
  for (const wire of assembly.wires) {
    const from = endOf(assembly, wire.from, panel);
    const to = endOf(assembly, wire.to, panel);
    if (from !== null && to !== null) {
      const bends = wire.route ?? throughDucts(from, to, panel.ducts, lane);
      routes.set(wire.id, orthogonal([from.point, ...bends, to.point]));
    }
  }
  return routes;
}

function endOf(assembly: Assembly, ref: TerminalRef, panel: PanelDef): End | null {
  const device = assembly.devices.find((candidate) => candidate.id === ref.device);
  const def = device === undefined ? undefined : deviceDef(device.type);
  const side = def?.terminals.find((terminal) => terminal.id === ref.terminal)?.side;
  const point = device === undefined ? undefined : terminalPoint(device, ref.terminal, panel);
  return point === undefined || side === undefined ? null : { point, side };
}

function throughDucts(
  from: End,
  to: End,
  ducts: readonly Duct[],
  lane: (duct: number) => number,
): Point[] {
  const [a, b] = [exitOf(from), exitOf(to)];
  const [da, db] = [ductFor(from.side, a, ducts), ductFor(to.side, b, ducts)];
  const [ductA, ductB] = [ducts[da ?? -1], ducts[db ?? -1]];
  if (da === null || db === null || ductA === undefined || ductB === undefined) {
    return [...lead(from, a), ...lead(to, b)];
  }
  const ya = laneY(ductA, lane(da));
  if (da === db) {
    return [...lead(from, a), { x: a.x, y: ya }, { x: b.x, y: ya }, ...lead(to, b)];
  }
  const yb = laneY(ductB, lane(db));
  const x = sideColumn(a.x, b.x, ducts);
  const across = [
    { x: a.x, y: ya },
    { x, y: ya },
    { x, y: yb },
    { x: b.x, y: yb },
  ];
  return [...lead(from, a), ...across, ...lead(to, b)];
}

/** Where a wire turns after leaving a terminal: right away above or below, a little out on a side. */
function exitOf(end: End): Point {
  const away = { left: -STUB, right: STUB, top: 0, bottom: 0 }[end.side];
  return { x: end.point.x + away, y: end.point.y };
}

/** The bend a wire needs to leave a terminal on a side; none above or below. */
function lead(end: End, exit: Point): Point[] {
  return end.side === 'left' || end.side === 'right' ? [exit] : [];
}

/** The duct a wire goes to: the nearest one in the way its terminal faces, or else the nearest. */
function ductFor(side: TerminalSide, exit: Point, ducts: readonly Duct[]): number | null {
  const over = ducts.flatMap((duct, index) =>
    exit.x >= duct.x && exit.x <= duct.x + duct.width ? [{ duct, index }] : [],
  );
  const above = over.filter(({ duct }) => duct.y + duct.height <= exit.y);
  const below = over.filter(({ duct }) => duct.y >= exit.y);
  const nearest = (candidates: typeof over) =>
    candidates.reduce<(typeof over)[number] | null>((best, candidate) => {
      const gap = (item: (typeof over)[number]) =>
        Math.abs(item.duct.y + item.duct.height / 2 - exit.y);
      return best === null || gap(candidate) < gap(best) ? candidate : best;
    }, null);
  const facing = side === 'top' ? above : side === 'bottom' ? below : [];
  return (nearest(facing) ?? nearest(over))?.index ?? null;
}

function laneY(duct: Duct, index: number): number {
  const lanes = Math.max(1, Math.floor((duct.height - 2 * LANE_FIRST) / LANE_GAP) + 1);
  return duct.y + LANE_FIRST + (index % lanes) * LANE_GAP;
}

/** The end of the ducts, left or right, where going from one duct to another is shortest. */
function sideColumn(ax: number, bx: number, ducts: readonly Duct[]): number {
  const left = Math.min(...ducts.map((duct) => duct.x)) + SIDE_INSET;
  const right = Math.max(...ducts.map((duct) => duct.x + duct.width)) - SIDE_INSET;
  const cost = (x: number): number => Math.abs(ax - x) + Math.abs(bx - x);
  return cost(right) < cost(left) ? right : left;
}

/**
 * The points with a square corner between any two that are not in line, and without repeats. A
 * corner after a vertical stretch goes across first, otherwise it goes up or down first.
 */
export function orthogonal(points: readonly Point[]): Point[] {
  const result: Point[] = [];
  for (const point of points) {
    const last = result.at(-1);
    if (last !== undefined && last.x !== point.x && last.y !== point.y) {
      const vertical = result.at(-2)?.x === last.x;
      result.push(vertical ? { x: point.x, y: last.y } : { x: last.x, y: point.y });
    }
    const end = result.at(-1);
    const repeated = end?.x === point.x && end.y === point.y;
    if (!repeated) {
      result.push(point);
    }
  }
  return result;
}

/** Gives a wire the bends the user placed. */
export function setRoute(
  assembly: Assembly,
  id: string,
  bends: readonly Point[],
): Result<Assembly, 'unknown-wire'> {
  if (!assembly.wires.some((wire) => wire.id === id)) {
    return fail('unknown-wire');
  }
  const wires = assembly.wires.map((wire) => (wire.id === id ? { ...wire, route: bends } : wire));
  return ok({ ...assembly, wires });
}

/** Sends wires back through the ducts: the given ones, or all of them. */
export function clearRoutes(assembly: Assembly, ids?: readonly string[]): Assembly {
  const wires = assembly.wires.map((wire): Wire =>
    ids !== undefined && !ids.includes(wire.id)
      ? wire
      : { id: wire.id, from: wire.from, to: wire.to, color: wire.color },
  );
  return { ...assembly, wires };
}

const roundPoint = (point: Point): Point => ({ x: Math.round(point.x), y: Math.round(point.y) });

/** The bends of a path: every point but the two terminals. */
const bendsOf = (full: readonly Point[]): Point[] => full.slice(1, -1);

/** The bends after moving the bend at `index` of a path, to the millimetre. */
export function dragBend(full: readonly Point[], index: number, to: Point): Point[] {
  return bendsOf(full.map((point, at) => (at === index ? roundPoint(to) : point)));
}

/** The bends after adding one on the stretch that starts at `after`. */
export function addBend(full: readonly Point[], after: number, at: Point): Point[] {
  return bendsOf([...full.slice(0, after + 1), roundPoint(at), ...full.slice(after + 1)]);
}

/** The bends after taking away the bend at `index`. */
export function removeBend(full: readonly Point[], index: number): Point[] {
  return bendsOf(full.filter((_, at) => at !== index));
}

/**
 * The bends after moving the stretch that starts at `index` across itself, to where `to` is: a
 * level stretch up or down, an upright one sideways. A terminal does not move, so a stretch that
 * ends on one gets a short jog out of the terminal first.
 */
export function dragSegment(full: readonly Point[], index: number, to: Point): Point[] {
  const [a, b] = [full[index], full[index + 1]];
  if (a === undefined || b === undefined) {
    return bendsOf(full);
  }
  const level = a.y === b.y;
  const moved = (point: Point): Point =>
    level ? { x: point.x, y: Math.round(to.y) } : { x: Math.round(to.x), y: point.y };
  const last = full.length - 1;
  const start = index === 0 ? [stubFrom(a, b), moved(stubFrom(a, b))] : [moved(a)];
  const end = index + 1 === last ? [moved(stubFrom(b, a)), stubFrom(b, a)] : [moved(b)];
  return [...full.slice(1, index), ...start, ...end, ...full.slice(index + 2, last)];
}

/** A point a short way out of a terminal, towards the next point of the path. */
function stubFrom(terminal: Point, toward: Point): Point {
  const step = (from: number, target: number): number =>
    from === target ? 0 : Math.sign(target - from) * STUB;
  return { x: terminal.x + step(terminal.x, toward.x), y: terminal.y + step(terminal.y, toward.y) };
}

/** How close to the edge of the plate a bend can go. */
const EDGE = 2;

/** The bends moved back onto the plate if they went off it. */
export function keepOnPlate(bends: readonly Point[], panel: PanelDef): Point[] {
  const clamp = (value: number, max: number): number => Math.min(Math.max(value, EDGE), max - EDGE);
  return bends.map((bend) => ({ x: clamp(bend.x, panel.width), y: clamp(bend.y, panel.height) }));
}
