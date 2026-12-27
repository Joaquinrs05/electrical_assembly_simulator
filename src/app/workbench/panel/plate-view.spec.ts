import { describe, expect, it } from 'vitest';
import { CLASS_PANEL } from '../../../core';
import { PlateView } from './plate-view';

/** A view over an area whose size on screen the test sets. */
function viewOn(area: { width: number; height: number }) {
  const svg = { getBoundingClientRect: () => area } as unknown as SVGSVGElement;
  return new PlateView(() => svg, CLASS_PANEL);
}

describe('PlateView.resize', () => {
  it('ignores an area with no size, and keeps the one it had', () => {
    const area = { width: 390, height: 580 };
    const view = viewOn(area);
    view.start(CLASS_PANEL);
    const before = view.current();

    view.resize({ width: 0, height: 0 }, CLASS_PANEL);
    expect(view.current()).toBe(before);

    view.resize(area, CLASS_PANEL);
    expect(view.current()).toEqual(before);
  });

  it('looks at the plate as on start when the area had no size until now', () => {
    const area = { width: 0, height: 0 };
    const view = viewOn(area);
    view.start(CLASS_PANEL);

    Object.assign(area, { width: 390, height: 580 });
    view.resize(area, CLASS_PANEL);

    const started = viewOn(area);
    started.start(CLASS_PANEL);
    expect(view.current()).toEqual(started.current());
  });
});
