import { formatDate } from '@angular/common';

import type { DsStatus } from '../design-system';

/** The state of a proposed, approved or rejected version, as the Design's badge mapping names it. */
export type VersionStateValue = 'PROPOSED' | 'APPROVED' | 'REJECTED';

/** The badge of a version state, as the Design's badge mapping gives it (FDS-012). */
export function stateStatus(state: VersionStateValue): DsStatus {
  switch (state) {
    case 'APPROVED':
      return { kind: 'success', label: $localize`:@@categoryParameters.state.approved:Approved` };
    case 'REJECTED':
      return { kind: 'error', label: $localize`:@@categoryParameters.state.rejected:Rejected` };
    default:
      return { kind: 'in-progress', label: $localize`:@@categoryParameters.state.proposed:Proposed` };
  }
}

/** A date-time in the user's local time (DEP-BR-123), empty when there is none. */
export function localTime(value: string | undefined, locale: string, zone?: string): string {
  return value === undefined ? '' : formatDate(value, 'short', locale, zone);
}

/** The date and the time of a date-time in the user's local time, apart. */
export function localDateAndTime(
  value: string | undefined,
  locale: string,
  zone?: string,
): { date: string; time: string } {
  return value === undefined
    ? { date: '', time: '' }
    : { date: formatDate(value, 'shortDate', locale, zone), time: formatDate(value, 'shortTime', locale, zone) };
}

/** The offset of the user's local time at that instant, such as `UTC+02:00`. */
export function localOffset(value: string, locale: string, zone?: string): string {
  const offset = formatDate(value, 'ZZZZZ', locale, zone);
  return `UTC${offset === 'Z' ? '+00:00' : offset}`;
}

/** A calendar date without a time (DEP-BR-123). */
export function calendarDate(value: string | undefined, locale: string): string {
  return value === undefined ? '' : formatDate(value, 'shortDate', locale);
}

/**
 * The Contract returns users as identifiers, never names, so a user is shown by identifier, and a
 * version taken over at cut-over shows "Cut-over load" as its proposer.
 */
export function proposerOf(version: { migrated?: boolean; proposedBy?: string }): string {
  return version.migrated === true
    ? $localize`:@@categoryParameters.cutOver:Cut-over load`
    : (version.proposedBy ?? '');
}
