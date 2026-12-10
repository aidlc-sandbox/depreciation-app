import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { type Observable, catchError, throwError } from 'rxjs';

import { toProblemError } from '../../../core/problem';
import { DEPRECIATION_SERVICE_URL } from '../../../core/service-url';
import type { components, operations } from '../../../api/depreciation-service.api';

export type CategoryParametersVersion = components['schemas']['CategoryParametersVersion'];
export type CategoryParametersProposal = components['schemas']['CategoryParametersProposal'];
export type CategoryParametersVersionPage = components['schemas']['CategoryParametersVersionPage'];
export type VersionState = components['schemas']['VersionState'];

/** The query of `listCategoryParameterVersions`. */
export interface VersionQuery {
  legalEntityId: string;
  categoryCode?: string;
  versionState?: VersionState;
  page?: number;
  size?: number;
}

/**
 * The typed client of the category parameters of the depreciation-service API (FCO-010),
 * generated from `contracts/depreciation-service/openapi.yaml`; every failure becomes a `ProblemError`.
 */
@Injectable({ providedIn: 'root' })
export class CategoryParametersClient {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(DEPRECIATION_SERVICE_URL)}/v1/category-parameter-versions`;

  /** `depreciation-service#listCategoryParameterVersions` */
  listCategoryParameterVersions(query: VersionQuery): Observable<CategoryParametersVersionPage> {
    type Found = operations['listCategoryParameterVersions']['responses']['200']['content']['application/json'];
    let params = new HttpParams().set('legalEntityId', query.legalEntityId);
    if (query.categoryCode) params = params.set('categoryCode', query.categoryCode);
    if (query.versionState) params = params.set('versionState', query.versionState);
    if (query.page !== undefined) params = params.set('page', query.page);
    if (query.size !== undefined) params = params.set('size', query.size);
    return this.http.get<Found>(this.url, { params }).pipe(catchError((e) => throwError(() => toProblemError(e))));
  }

  /** `depreciation-service#getCategoryParameterVersion` */
  getCategoryParameterVersion(versionId: string): Observable<CategoryParametersVersion> {
    type Found = operations['getCategoryParameterVersion']['responses']['200']['content']['application/json'];
    return this.http
      .get<Found>(`${this.url}/${versionId}`)
      .pipe(catchError((e) => throwError(() => toProblemError(e))));
  }

  /** `depreciation-service#proposeCategoryParameters` */
  proposeCategoryParameters(proposal: CategoryParametersProposal): Observable<CategoryParametersVersion> {
    type Created = operations['proposeCategoryParameters']['responses']['201']['content']['application/json'];
    return this.http.post<Created>(this.url, proposal).pipe(catchError((e) => throwError(() => toProblemError(e))));
  }

  /** `depreciation-service#approveCategoryParameters` */
  approveCategoryParameters(versionId: string): Observable<CategoryParametersVersion> {
    type Approved = operations['approveCategoryParameters']['responses']['200']['content']['application/json'];
    return this.http
      .post<Approved>(`${this.url}/${versionId}/approve`, null)
      .pipe(catchError((e) => throwError(() => toProblemError(e))));
  }

  /** `depreciation-service#rejectCategoryParameters` */
  rejectCategoryParameters(versionId: string, reason: string): Observable<CategoryParametersVersion> {
    type Rejected = operations['rejectCategoryParameters']['responses']['200']['content']['application/json'];
    return this.http
      .post<Rejected>(`${this.url}/${versionId}/reject`, { reason })
      .pipe(catchError((e) => throwError(() => toProblemError(e))));
  }
}
