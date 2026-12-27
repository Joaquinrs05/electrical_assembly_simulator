import { ErrorHandler, Injectable, inject } from '@angular/core';
import { NoticeBoard } from './workbench/notice-board';

/** An unexpected error is logged as usual, and the user is told, so the work can be saved. */
@Injectable()
export class AppErrorHandler extends ErrorHandler {
  private readonly board = inject(NoticeBoard);

  override handleError(error: unknown): void {
    super.handleError(error);
    this.board.error('Algo ha fallado. Exporta el montaje desde «Archivo» y recarga la página.');
  }
}
