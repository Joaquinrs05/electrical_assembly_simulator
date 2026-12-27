import { CLASS_PANEL } from '../../../core';
import { fullView, resized, startView, wheelSteps } from './view';

const PHONE = { width: 390, height: 560 };
const PHONE_ON_ITS_SIDE = { width: 700, height: 220 };

describe('startView', () => {
  it('shows the whole plate where it is large enough to work on', () => {
    expect(startView(CLASS_PANEL, { width: 1150, height: 700 })).toEqual(fullView(CLASS_PANEL));
  });

  it('starts close to the first rail on a phone, from the left, where the supply comes in', () => {
    const view = startView(CLASS_PANEL, PHONE);
    expect(PHONE.width / view.width).toBeGreaterThanOrEqual(1.4);
    expect(view.width / view.height).toBeCloseTo(PHONE.width / PHONE.height);
    expect([view.x, view.y]).toEqual([-20, -20]);
  });

  it('keeps the first rail in the middle when the screen is too low for its two ducts', () => {
    const view = startView(CLASS_PANEL, PHONE_ON_ITS_SIDE);
    expect(PHONE_ON_ITS_SIDE.height / view.height).toBeCloseTo(1.4);
    expect(view.y + view.height / 2).toBeCloseTo(CLASS_PANEL.rails[0]?.y ?? Number.NaN);
  });

  it('starts at the top of a plate with no rails', () => {
    expect(startView({ ...CLASS_PANEL, rails: [] }, PHONE).y).toBe(-20);
  });
});

describe('wheelSteps', () => {
  const steps = (deltaY: number, rest: { deltaMode?: number; ctrlKey?: boolean } = {}) =>
    wheelSteps({ deltaY, deltaMode: 0, ctrlKey: false, ...rest });

  it('is one step for a notch of a mouse wheel, out or in', () => {
    expect(steps(100)).toBe(1);
    expect(steps(-100)).toBe(-1);
    expect(steps(3, { deltaMode: 1 })).toBeCloseTo(0.99);
  });

  it('is a fraction of a step for the small moves of a touchpad', () => {
    expect(steps(-4)).toBeCloseTo(-0.04);
    expect(steps(-4, { ctrlKey: true })).toBeCloseTo(-0.16);
  });

  it('is never more than one step', () => {
    expect(steps(500)).toBe(1);
    expect(steps(-500)).toBe(-1);
  });
});

describe('resized', () => {
  const upright = { width: 390, height: 580 };
  const turned = { width: 844, height: 260 };
  const box = { x: 100, y: 50, width: 390, height: 580 };

  it('keeps the scale and the centre when the phone is turned', () => {
    expect(resized(box, upright, turned)).toEqual({ x: -127, y: 210, width: 844, height: 260 });
  });

  it('gives the first box again on turning back', () => {
    expect(resized(resized(box, upright, turned), turned, upright)).toEqual(box);
  });
});
