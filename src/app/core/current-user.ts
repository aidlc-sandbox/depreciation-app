import { InjectionToken } from '@angular/core';

/** The roles of the depreciation-service Contract (`x-roles-allowed`, DEP-BR-001). */
export type DepreciationRole = 'depreciation-accountant' | 'depreciation-supervisor' | 'depreciation-auditor';

/** The signed-in user: the subject of their token and the roles it holds. */
export interface CurrentUser {
  id: string;
  roles: readonly string[];
}

/**
 * The signed-in user (DEP-AD-007). The application never reads the access token itself (FCO-011):
 * whatever authenticates the user provides this value. The backend enforces every role (DEP-BR-001);
 * the screens only hide what the user may not do.
 *
 * Assumption Q1: the template has no authentication service yet, so the user has no id and no
 * role until the application provides one; screens then offer no control that changes data.
 */
export const CURRENT_USER = new InjectionToken<CurrentUser>('CURRENT_USER', {
  factory: () => ({ id: '', roles: [] }),
});
