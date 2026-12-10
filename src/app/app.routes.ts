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
  {
    path: 'account-mapping',
    loadChildren: () =>
      import('./features/account-mapping/account-mapping.routes').then((m) => m.ACCOUNT_MAPPING_ROUTES),
  },
  {
    path: 'audit-trail',
    loadChildren: () => import('./features/audit-trail/audit-trail.routes').then((m) => m.AUDIT_TRAIL_ROUTES),
  },
];
