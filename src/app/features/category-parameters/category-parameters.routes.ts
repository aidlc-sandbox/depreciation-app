import type { Routes } from '@angular/router';

export const CATEGORY_PARAMETERS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/category-parameters.page').then((m) => m.CategoryParametersPage),
  },
  {
    path: ':versionId',
    loadComponent: () => import('./pages/category-parameter-version.page').then((m) => m.CategoryParameterVersionPage),
  },
];
