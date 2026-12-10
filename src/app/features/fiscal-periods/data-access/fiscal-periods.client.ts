import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { type Observable, catchError, throwError } from 'rxjs';

import { toProblemError } from '../../../core/problem';
import { DEPRECIATION_SERVICE_URL } from '../../../core/service-url';
import type { components, operations } from '../../../api/depreciation-service.api';

export { DEPRECIATION_SERVICE_URL };

export type FiscalPeriodStatus = components['schemas']['FiscalPeriodStatus'];

/**
 * The typed client of the fiscal periods of the depreciation-service API (FCO-010), generated
 * from `contracts/depreciation-service/openapi.yaml`; every failure becomes a `ProblemError`.
 */
@Injectable({ providedIn: 'root' })
export class FiscalPeriodsClient {
  private readonly http = inject(HttpClient);
  private readonly url = inject(DEPRECIATION_SERVICE_URL);

  /** `depreciation-service#listFiscalPeriods` */
  listFiscalPeriods(legalEntityId: string, fiscalYear: number): Observable<FiscalPeriodStatus[]> {
    type Found = operations['listFiscalPeriods']['responses']['200']['content']['application/json'];
    const params = new HttpParams().set('legalEntityId', legalEntityId).set('fiscalYear', fiscalYear);
    return this.http
      .get<Found>(`${this.url}/v1/fiscal-periods`, { params })
      .pipe(catchError((e) => throwError(() => toProblemError(e))));
  }
}
