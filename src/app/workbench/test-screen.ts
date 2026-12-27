/**
 * For specs of pointer gestures: jsdom has no layout, so this gives every SVG a screen matrix
 * where a pixel on screen is a millimetre on the drawing. Call what it returns to take it away.
 */
export function fakeScreen(): () => void {
  const identity = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  Object.defineProperty(SVGElement.prototype, 'getScreenCTM', {
    configurable: true,
    value: () => ({ ...identity, inverse: () => identity }),
  });
  return () => {
    Reflect.deleteProperty(SVGElement.prototype, 'getScreenCTM');
  };
}

/** Sends a mouse pointer event to a target. */
export function pointer(target: EventTarget, type: string, x: number, y: number): void {
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType: 'mouse',
      clientX: x,
      clientY: y,
    }),
  );
}
