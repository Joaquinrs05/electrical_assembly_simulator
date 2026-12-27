import { Fingers, pinched } from './fingers';

function touch(pointerId: number, x: number, y: number): PointerEvent {
  return new PointerEvent('pointermove', {
    pointerId,
    pointerType: 'touch',
    clientX: x,
    clientY: y,
  });
}

describe('Fingers', () => {
  it('sees a pinch only while exactly two fingers are down', () => {
    const fingers = new Fingers();
    fingers.press(touch(1, 0, 0));
    expect(fingers.pair()).toBeNull();
    fingers.press(touch(2, 30, 40));
    expect(fingers.pair()).toEqual({ spread: 50, middle: { x: 15, y: 20 } });
    fingers.press(touch(3, 9, 9));
    expect(fingers.pair()).toBeNull();
    fingers.release(touch(3, 9, 9));
    fingers.release(touch(1, 0, 0));
    expect(fingers.pair()).toBeNull();
  });

  it('follows the fingers it saw go down, and no others', () => {
    const fingers = new Fingers();
    fingers.press(touch(1, 0, 0));
    fingers.press(touch(2, 10, 0));
    fingers.move(touch(2, 20, 0));
    fingers.move(touch(7, 500, 500));
    expect(fingers.pair()?.spread).toBe(20);
  });

  it('ignores the mouse', () => {
    const fingers = new Fingers();
    fingers.press(touch(1, 0, 0));
    fingers.press(new PointerEvent('pointerdown', { pointerId: 2, pointerType: 'mouse' }));
    expect(fingers.pair()).toBeNull();
  });
});

describe('pinched', () => {
  const start = {
    view: { x: 0, y: 0, width: 400, height: 300 },
    centre: { x: 100, y: 100 },
    mmPerPx: 1,
    pair: { spread: 50, middle: { x: 100, y: 100 } },
  };

  it('zooms in as the fingers move apart, around the point between them', () => {
    expect(pinched(start, { spread: 100, middle: { x: 100, y: 100 } })).toEqual({
      x: 50,
      y: 50,
      width: 200,
      height: 150,
    });
  });

  it('moves the plate with two fingers that keep their distance', () => {
    const view = pinched(start, { spread: 50, middle: { x: 130, y: 90 } });
    expect(view).toEqual({ x: -30, y: 10, width: 400, height: 300 });
  });
});
