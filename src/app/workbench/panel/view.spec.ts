import { CLASS_PANEL } from '../../../core';
import { fullView, startView } from './view';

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
