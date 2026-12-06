import type { Routes } from '@angular/router';
import { WorkbenchPage } from './workbench/workbench-page';

export const routes: Routes = [
  { path: '', component: WorkbenchPage, title: 'Simulador de montaje de paneles' },
  { path: '**', redirectTo: '' },
];
