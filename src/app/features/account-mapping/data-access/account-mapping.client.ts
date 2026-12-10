import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { type Observable, catchError, throwError } from 'rxjs';

import { toProblemError } from '../../../core/problem';
import { DEPRECIATION_SERVICE_URL } from '../../../core/service-url';
import type { components, operations } from '../../../api/depreciation-service.api';

export type AccountMappingVersion = components['schemas']['AccountMappingVersion'];
export type AccountMappingProposal = components['schemas']['AccountMappingProposal'];
export type AccountMappingVersionPage = components['schemas']['AccountMappingVersionPage'];
export type VersionState = components['schemas']['VersionState'];

/** The query of `listAccountMappingVersions`. */
export interface MappingQuery {
  legalEntityId: string;
  categoryCode?: string;
  versionState?: VersionState;
  page?: number;
  size?: number;
}

/**
 * The typed client of the account mapping of the depreciation-service API (FCO-010),
 * generated from `contracts/depreciation-service/openapi.yaml`; every failure becomes a `ProblemError`.
 */
@Injectable({ providedIn: 'root' })
export class AccountMappingClient {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(DEPRECIATION_SERVICE_URL)}/v1/account-mapping-versions`;

  /** `depreciation-service#listAccountMappingVersions` */
  listAccountMappingVersions(query: MappingQuery): Observable<AccountMappingVersionPage> {
    type Found = operations['listAccountMappingVersions']['responses']['200']['content']['application/json'];
    let params = new HttpParams().set('legalEntityId', query.legalEntityId);
    if (query.categoryCode) params = params.set('categoryCode', query.categoryCode);
    if (query.versionState) params = params.set('versionState', query.versionState);
    if (query.page !== undefined) params = params.set('page', query.page);
    if (query.size !== undefined) params = params.set('size', query.size);
    return this.http.get<Found>(this.url, { params }).pipe(catchError((e) => throwError(() => toProblemError(e))));
  }

  /** `depreciation-service#getAccountMappingVersion` */
  getAccountMappingVersion(versionId: string): Observable<AccountMappingVersion> {
    type Found = operations['getAccountMappingVersion']['responses']['200']['content']['application/json'];
    return this.http
      .get<Found>(`${this.url}/${versionId}`)
      .pipe(catchError((e) => throwError(() => toProblemError(e))));
  }

  /** `depreciation-service#proposeAccountMapping` */
  proposeAccountMapping(proposal: AccountMappingProposal): Observable<AccountMappingVersion> {
    type Created = operations['proposeAccountMapping']['responses']['201']['content']['application/json'];
    return this.http.post<Created>(this.url, proposal).pipe(catchError((e) => throwError(() => toProblemError(e))));
  }

  /** `depreciation-service#approveAccountMapping` */
  approveAccountMapping(versionId: string): Observable<AccountMappingVersion> {
    type Approved = operations['approveAccountMapping']['responses']['200']['content']['application/json'];
    return this.http
      .post<Approved>(`${this.url}/${versionId}/approve`, null)
      .pipe(catchError((e) => throwError(() => toProblemError(e))));
  }

  /** `depreciation-service#rejectAccountMapping` */
  rejectAccountMapping(versionId: string, reason: string): Observable<AccountMappingVersion> {
    type Rejected = operations['rejectAccountMapping']['responses']['200']['content']['application/json'];
    return this.http
      .post<Rejected>(`${this.url}/${versionId}/reject`, { reason })
      .pipe(catchError((e) => throwError(() => toProblemError(e))));
  }
}
