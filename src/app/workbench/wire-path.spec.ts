import { MAX_SLACK, MIN_SLACK, wirePath } from './wire-path';

describe('wirePath', () => {
  it('leaves each terminal the way it faces', () => {
    const path = wirePath(
      { point: { x: 10, y: 20 }, side: 'bottom' },
      { point: { x: 30, y: 20 }, side: 'top' },
    );
    const down = (20 + MIN_SLACK).toFixed(1);
    const up = (20 - MIN_SLACK).toFixed(1);
    expect(path).toBe(`M 10.0 20.0 C 10.0 ${down} 30.0 ${up} 30.0 20.0`);
  });

  it('gives far-apart terminals more slack, up to a limit', () => {
    const path = wirePath(
      { point: { x: 0, y: 0 }, side: 'right' },
      { point: { x: 1000, y: 0 }, side: 'left' },
    );
    expect(path).toBe(
      `M 0.0 0.0 C ${MAX_SLACK.toFixed(1)} 0.0 ${(1000 - MAX_SLACK).toFixed(1)} 0.0 1000.0 0.0`,
    );
  });
});
