import type { Assembly } from '../../core';

/** The same panel with something changed, or another panel: a file read, or everything cleared. */
export type AssemblyChange = 'edited' | 'replaced';
export type ChangeListener = (next: Assembly, how: AssemblyChange) => void;

/** Who is told of each change to the assembly, at once and in the order they asked. */
export class ChangeListeners {
  private readonly listeners: ChangeListener[] = [];

  add(listener: ChangeListener): void {
    this.listeners.push(listener);
  }

  tell(next: Assembly, how: AssemblyChange): void {
    this.listeners.forEach((listener) => {
      listener(next, how);
    });
  }
}
