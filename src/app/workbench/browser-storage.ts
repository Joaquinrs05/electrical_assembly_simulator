import { Injectable, InjectionToken, inject, signal } from '@angular/core';

/** Where the work is kept between visits: `localStorage` in the browser, a fake in tests. */
export type AssemblyStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** What a browser that blocks its storage is given: it reads nothing, and says so when written. */
const BLOCKED: AssemblyStorage = {
  getItem: () => null,
  setItem: () => {
    throw new Error('This browser does not let the page save.');
  },
};

/** With cookies blocked, just naming `localStorage` throws. */
function openStorage(): AssemblyStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return BLOCKED;
  }
}

export const ASSEMBLY_STORAGE = new InjectionToken<AssemblyStorage | null>('ASSEMBLY_STORAGE', {
  providedIn: 'root',
  factory: openStorage,
});

/**
 * Reads and writes what is kept in this browser. Saving can fail (storage blocked or full); then
 * the page goes on working, and `failed` tells the user to export the work.
 */
@Injectable({ providedIn: 'root' })
export class BrowserStorage {
  private readonly storage = inject(ASSEMBLY_STORAGE);
  private readonly lastFailed = signal(false);

  /** Whether the last thing written could not be saved. */
  readonly failed = this.lastFailed.asReadonly();

  read(key: string): string | null {
    return this.storage?.getItem(key) ?? null;
  }

  write(key: string, text: string): void {
    try {
      this.storage?.setItem(key, text);
      this.lastFailed.set(false);
    } catch {
      this.lastFailed.set(true);
    }
  }
}
