import { InjectionToken } from '@angular/core';

/**
 * The legal entities the signed-in user is authorised for (the `legalEntities` claim, DEP-AD-007,
 * DEP-BR-002). The application never reads the access token itself (FCO-011): whatever
 * authenticates the user provides this list.
 *
 * Assumption Q1: the template has no authentication service yet, so the list is empty until
 * the application provides one; screens say so instead of guessing an entity.
 */
export const LEGAL_ENTITIES = new InjectionToken<readonly string[]>('LEGAL_ENTITIES', {
  factory: () => [],
});
