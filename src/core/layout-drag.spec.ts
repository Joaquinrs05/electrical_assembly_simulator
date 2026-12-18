import { describe, expect, it } from 'vitest';
import { EMPTY_ASSEMBLY, withFeed } from './assembly';
import { CLASS_PANEL, panelOf } from './geometry';
import { addRail } from './layout';
import { dragLayout } from './layout-drag';
import type { Assembly, Result } from './types';

const NEW_PANEL = withFeed(EMPTY_ASSEMBLY);

function unwrap<T>(result: Result<T, string>): T {
  if (!result.ok) {
    throw new Error(`Expected success, got ${result.error}`);
  }
  return result.value;
}

/** The new panel with a second, empty rail. */
function withRail(): Assembly {
  return unwrap(addRail(NEW_PANEL)).assembly;
}

describe('dragging the plate, its rails and its ducts', () => {
  it('moves a rail by what it was dragged, in steps of 5 mm', () => {
    const assembly = withRail();
    const rail = panelOf(assembly).rails[1];
    const moved = unwrap(
      dragLayout(assembly, { kind: 'rail', index: 1, part: 'body' }, { x: 12, y: 23 }),
    );
    expect(panelOf(moved).rails[1]).toEqual({
      x: (rail?.x ?? 0) + 10,
      y: (rail?.y ?? 0) + 25,
      length: rail?.length,
    });
  });

  it('stretches a rail from its start or its end', () => {
    const assembly = withRail();
    const rail = panelOf(assembly).rails[1];
    if (rail === undefined) {
      throw new Error('no rail');
    }
    const fromStart = unwrap(
      dragLayout(assembly, { kind: 'rail', index: 1, part: 'start' }, { x: 100, y: 40 }),
    );
    expect(panelOf(fromStart).rails[1]).toEqual({
      ...rail,
      x: rail.x + 100,
      length: rail.length - 100,
    });
    const fromEnd = unwrap(
      dragLayout(assembly, { kind: 'rail', index: 1, part: 'end' }, { x: -200, y: 0 }),
    );
    expect(panelOf(fromEnd).rails[1]).toEqual({ ...rail, length: rail.length - 200 });
    expect(dragLayout(assembly, { kind: 'rail', index: 4, part: 'end' }, { x: 0, y: 0 })).toEqual({
      ok: false,
      error: 'unknown-rail',
    });
  });

  it('moves a duct and stretches it from either end', () => {
    const duct = CLASS_PANEL.ducts[1];
    if (duct === undefined) {
      throw new Error('no duct');
    }
    const moved = unwrap(
      dragLayout(NEW_PANEL, { kind: 'duct', index: 1, part: 'body' }, { x: 0, y: 31 }),
    );
    expect(panelOf(moved).ducts[1]).toEqual({ ...duct, y: duct.y + 30 });
    const fromStart = unwrap(
      dragLayout(NEW_PANEL, { kind: 'duct', index: 1, part: 'start' }, { x: 50, y: 0 }),
    );
    expect(panelOf(fromStart).ducts[1]).toEqual({
      ...duct,
      x: duct.x + 50,
      width: duct.width - 50,
    });
    const fromEnd = unwrap(
      dragLayout(NEW_PANEL, { kind: 'duct', index: 1, part: 'end' }, { x: -60, y: 0 }),
    );
    expect(panelOf(fromEnd).ducts[1]).toEqual({ ...duct, width: duct.width - 60 });
    expect(dragLayout(NEW_PANEL, { kind: 'duct', index: 9, part: 'body' }, { x: 0, y: 0 })).toEqual(
      {
        ok: false,
        error: 'unknown-duct',
      },
    );
  });

  it('resizes the plate from its corner, in steps of 10 mm', () => {
    const grown = unwrap(dragLayout(NEW_PANEL, { kind: 'plate' }, { x: 104, y: 57 }));
    expect([panelOf(grown).width, panelOf(grown).height]).toEqual([900, 660]);
  });
});
