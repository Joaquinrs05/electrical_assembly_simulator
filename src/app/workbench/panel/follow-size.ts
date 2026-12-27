import type { DestroyRef } from '@angular/core';

/** Calls `changed` whenever the element changes size, until its component is destroyed. */
export function followSize(element: Element, destroyRef: DestroyRef, changed: () => void): void {
  // jsdom does not have it.
  if (typeof ResizeObserver === 'undefined') {
    return;
  }
  const observer = new ResizeObserver(changed);
  observer.observe(element);
  destroyRef.onDestroy(() => {
    observer.disconnect();
  });
}
