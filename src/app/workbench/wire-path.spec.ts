import { CORNER_RADIUS, routePath } from './wire-path';

describe('routePath', () => {
  it('draws a straight wire as one line', () => {
    expect(
      routePath([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ]),
    ).toBe('M 0.0 0.0 L 10.0 0.0');
  });

  it('rounds each corner of a wire', () => {
    const r = CORNER_RADIUS.toFixed(1);
    expect(
      routePath([
        { x: 0, y: 0 },
        { x: 0, y: 20 },
        { x: 30, y: 20 },
      ]),
    ).toBe(`M 0.0 0.0 L 0.0 ${(20 - CORNER_RADIUS).toFixed(1)} Q 0.0 20.0 ${r} 20.0 L 30.0 20.0`);
  });

  it('keeps the curve of a corner within short stretches', () => {
    const path = routePath([
      { x: 0, y: 0 },
      { x: 0, y: 2 },
      { x: 2, y: 2 },
    ]);
    expect(path).toBe('M 0.0 0.0 L 0.0 1.0 Q 0.0 2.0 1.0 2.0 L 2.0 2.0');
  });

  it('draws nothing for a wire without points', () => {
    expect(routePath([])).toBe('');
  });
});
