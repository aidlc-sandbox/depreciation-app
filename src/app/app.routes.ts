import type { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'fiscal-periods' },
  {
    path: 'fiscal-periods',
    loadChildren: () => import('./features/fiscal-periods/fiscal-periods.routes').then((m) => m.FISCAL_PERIODS_ROUTES),
  },
  {
    path: 'category-parameters',
    loadChildren: () =>
      import('./features/category-parameters/category-parameters.routes').then((m) => m.CATEGORY_PARAMETERS_ROUTES),
  },
];
