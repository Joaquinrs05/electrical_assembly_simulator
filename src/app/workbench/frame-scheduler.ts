import { InjectionToken } from '@angular/core';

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
