import { Injectable, signal } from '@angular/core';

/** A message for the status line. */
export interface Notice {
  readonly text: string;
  readonly tone: 'info' | 'error';
}

/** The last thing the workbench has to tell the user: a hint, or why something did not work. */
@Injectable({ providedIn: 'root' })
export class NoticeBoard {
  private readonly current = signal<Notice | null>(null);

  readonly notice = this.current.asReadonly();

  info(text: string): void {
    this.current.set({ text, tone: 'info' });
  }

  error(text: string): void {
    this.current.set({ text, tone: 'error' });
  }

  clear(): void {
    this.current.set(null);
  }
}
