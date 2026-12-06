import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SNAP_DISTANCE, boxesOverlap, fitOnRail, freeSpans, type Span } from './placement';

describe('freeSpans', () => {
  it('is the whole rail when nothing is on it', () => {
    expect(freeSpans(100, [])).toEqual([{ start: 0, end: 100 }]);
  });

  it('leaves out the occupied stretches, whatever their order', () => {
    const occupied: Span[] = [
      { start: 60, end: 70 },
      { start: 10, end: 30 },
    ];
    expect(freeSpans(100, occupied)).toEqual([
      { start: 0, end: 10 },
      { start: 30, end: 60 },
      { start: 70, end: 100 },
    ]);
  });

  it('drops empty gaps between devices that touch', () => {
    const occupied: Span[] = [
      { start: 0, end: 20 },
      { start: 20, end: 40 },
    ];
    expect(freeSpans(50, occupied)).toEqual([{ start: 40, end: 50 }]);
  });
});

describe('fitOnRail', () => {
  const rail = { length: 200, width: 18 };

  it('keeps the dropped position when it is free and away from neighbours', () => {
    expect(fitOnRail({ ...rail, desiredX: 100, occupied: [] })).toBe(100);
  });

  it('clips onto a neighbour closer than the snap distance', () => {
    const occupied = [{ start: 50, end: 86 }];
    expect(fitOnRail({ ...rail, desiredX: 86 + SNAP_DISTANCE - 1, occupied })).toBe(86);
    expect(fitOnRail({ ...rail, desiredX: 50 - 18 - SNAP_DISTANCE + 1, occupied })).toBe(32);
  });

  it('moves to the nearest gap wide enough when dropped on top of another device', () => {
    const occupied = [{ start: 50, end: 120 }];
    expect(fitOnRail({ ...rail, desiredX: 60, occupied })).toBe(32);
    expect(fitOnRail({ ...rail, desiredX: 110, occupied })).toBe(120);
  });

  it('skips gaps that are too narrow', () => {
    const occupied = [
      { start: 0, end: 40 },
      { start: 50, end: 190 },
    ];
    expect(fitOnRail({ ...rail, desiredX: 41, occupied })).toBeNull();
  });

  it('keeps the device inside the rail', () => {
    expect(fitOnRail({ ...rail, desiredX: -30, occupied: [] })).toBe(0);
    expect(fitOnRail({ ...rail, desiredX: 500, occupied: [] })).toBe(182);
  });

  it('never overlaps what is already on the rail', () => {
    const spanArb = fc
      .tuple(fc.integer({ min: 0, max: 180 }), fc.integer({ min: 5, max: 40 }))
      .map(([start, width]) => ({ start, end: Math.min(200, start + width) }));
    fc.assert(
      fc.property(
        fc.array(spanArb, { maxLength: 5 }),
        fc.integer({ min: -50, max: 250 }),
        (spans, x) => {
          const x0 = fitOnRail({ ...rail, desiredX: x, occupied: spans });
          if (x0 === null) {
            return;
          }
          expect(x0).toBeGreaterThanOrEqual(0);
          expect(x0 + rail.width).toBeLessThanOrEqual(rail.length);
          for (const span of spans) {
            expect(x0 + rail.width <= span.start || x0 >= span.end).toBe(true);
          }
        },
      ),
    );
  });
});

describe('boxesOverlap', () => {
  const box = { x: 10, y: 10, width: 20, height: 20 };

  it('detects boxes that share area', () => {
    expect(boxesOverlap(box, { x: 25, y: 25, width: 10, height: 10 })).toBe(true);
  });

  it('lets boxes touch edge to edge', () => {
    expect(boxesOverlap(box, { x: 30, y: 10, width: 10, height: 10 })).toBe(false);
    expect(boxesOverlap(box, { x: 10, y: 30, width: 10, height: 10 })).toBe(false);
  });
});
