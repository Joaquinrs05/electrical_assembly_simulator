import { isDevMode } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { startWebAnalytics } from './app/web-analytics';

bootstrapApplication(App, appConfig).catch((err: unknown) => {
  console.error(err);
});

if (!isDevMode()) {
  startWebAnalytics(document);
}
