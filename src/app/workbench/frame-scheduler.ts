import { InjectionToken } from '@angular/core';

/** A frame longer than this (a hidden tab, a pause) counts as this long, so timers do not jump. */
export const MAX_FRAME_S = 0.25;
/** The longest step of simulated time: a LOGO pulse shorter than this would be missed. */
export const MAX_STEP_S = 0.05;

/** Calls back once per screen frame with a timestamp in milliseconds, like `requestAnimationFrame`. */
export interface FrameScheduler {
  request(callback: (timeMs: number) => void): number;
  cancel(handle: number): void;
}

/** The browser's animation frames, or `null` where there are none (as in tests). */
export const FRAME_SCHEDULER = new InjectionToken<FrameScheduler | null>('FRAME_SCHEDULER', {
  providedIn: 'root',
  factory: () =>
    typeof requestAnimationFrame === 'function'
      ? {
          request: (callback) => requestAnimationFrame(callback),
          cancel: (handle) => {
            cancelAnimationFrame(handle);
          },
        }
      : null,
});
