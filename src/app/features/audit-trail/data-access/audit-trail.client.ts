import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { type Observable, catchError, throwError } from 'rxjs';

import { toProblemError } from '../../../core/problem';
import { DEPRECIATION_SERVICE_URL } from '../../../core/service-url';
import type { components, operations } from '../../../api/depreciation-service.api';

export { DEPRECIATION_SERVICE_URL };

export type AuditRecord = components['schemas']['AuditRecord'];
export type AuditRecordPage = components['schemas']['AuditRecordPage'];
export type AuditObjectType = components['schemas']['AuditObjectType'];

/** The query of `listAuditRecords`: `from` and `to` are date-times. */
export interface AuditQuery {
  legalEntityId: string;
  objectType?: AuditObjectType;
  objectId?: string;
  userId?: string;
  function?: string;
  from?: string;
  to?: string;
  page?: number;
  size?: number;
}

/**
 * The typed client of the audit trail of the depreciation-service API (FCO-010), generated from
 * `contracts/depreciation-service/openapi.yaml`; every failure becomes a `ProblemError`. The audit
 * trail is read only: the client has no operation that changes a record (DEP-BR-118).
 */
@Injectable({ providedIn: 'root' })
export class AuditTrailClient {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(DEPRECIATION_SERVICE_URL)}/v1/audit-records`;

  /** `depreciation-service#listAuditRecords` */
  listAuditRecords(query: AuditQuery): Observable<AuditRecordPage> {
    type Found = Extract<
      operations['listAuditRecords']['responses']['200']['content']['application/json'],
      { items: unknown }
    >;
    let params = new HttpParams().set('legalEntityId', query.legalEntityId);
    if (query.objectType) params = params.set('objectType', query.objectType);
    if (query.objectId) params = params.set('objectId', query.objectId);
    if (query.userId) params = params.set('userId', query.userId);
    if (query.function) params = params.set('function', query.function);
    if (query.from) params = params.set('from', query.from);
    if (query.to) params = params.set('to', query.to);
    if (query.page !== undefined) params = params.set('page', query.page);
    if (query.size !== undefined) params = params.set('size', query.size);
    return this.http.get<Found>(this.url, { params }).pipe(catchError((e) => throwError(() => toProblemError(e))));
  }
}
