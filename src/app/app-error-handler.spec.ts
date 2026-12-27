import { TestBed } from '@angular/core/testing';
import { ErrorHandler } from '@angular/core';
import { appConfig } from './app.config';
import { AppErrorHandler } from './app-error-handler';
import { NoticeBoard } from './workbench/notice-board';

describe('AppErrorHandler', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is the error handler of the app', () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    expect(TestBed.inject(ErrorHandler)).toBeInstanceOf(AppErrorHandler);
  });

  it('tells the user that something failed, and still writes the error to the console', () => {
    const written = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    TestBed.configureTestingModule({ providers: [AppErrorHandler] });
    const error = new Error('boom');
    TestBed.inject(AppErrorHandler).handleError(error);
    expect(written).toHaveBeenCalledWith('ERROR', error);
    expect(TestBed.inject(NoticeBoard).notice()).toEqual({
      text: 'Algo ha fallado. Exporta el montaje desde «Archivo» y recarga la página.',
      tone: 'error',
    });
  });
});
