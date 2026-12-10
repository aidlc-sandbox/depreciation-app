import type { Routes } from '@angular/router';

export const ACCOUNT_MAPPING_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/account-mapping.page').then((m) => m.AccountMappingPage),
  },
  {
    path: ':versionId',
    loadComponent: () => import('./pages/account-mapping-version.page').then((m) => m.AccountMappingVersionPage),
  },
];
