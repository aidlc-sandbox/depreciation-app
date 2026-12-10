import { calendarDate } from '../../../shared/version-display';
import type { AccountMappingVersion } from '../data-access/account-mapping.client';

/** The three accounts of a version, with the key of each in the Contract. */
export const ACCOUNT_KEYS = [
  'depreciationExpenseAccount',
  'accumulatedDepreciationAccount',
  'disposalClearingAccount',
] as const;

export type AccountKey = (typeof ACCOUNT_KEYS)[number];

/** The date the general ledger confirmed an account of a version (DEP-BR-059), `undefined` when none did. */
export function confirmedOn(version: AccountMappingVersion, account: string): string | undefined {
  return version.confirmations.find((confirmation) => confirmation.account === account)?.confirmedOn;
}

/**
 * An account with the date it was confirmed, such as `681250 · confirmed 5/10/24`. A version taken over at
 * cut-over has no confirmation date: its accounts read "cut-over load" instead (the Design's Account mapping).
 */
export function accountWithConfirmation(version: AccountMappingVersion, key: AccountKey, locale: string): string {
  const account = version[key];
  const date = confirmedOn(version, account);
  return date === undefined
    ? $localize`:@@accountMapping.account.cutOver:${account}:account: · cut-over load`
    : $localize`:@@accountMapping.account.confirmed:${account}:account: · confirmed ${calendarDate(date, locale)}:date:`;
}
