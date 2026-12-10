import type { Routes } from '@angular/router';

export const AUDIT_TRAIL_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./pages/audit-trail.page').then((m) => m.AuditTrailPage) },
];
