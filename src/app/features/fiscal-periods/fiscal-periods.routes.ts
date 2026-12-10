import type { Routes } from '@angular/router';

export const FISCAL_PERIODS_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./pages/fiscal-periods.page').then((m) => m.FiscalPeriodsPage) },
];
