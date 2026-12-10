import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { ProblemError } from '../../../core/problem';
import { DEPRECIATION_SERVICE_URL, FiscalPeriodsClient } from './fiscal-periods.client';

describe('FiscalPeriodsClient', () => {
  let client: FiscalPeriodsClient;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DEPRECIATION_SERVICE_URL, useValue: '/api' },
      ],
    });
    client = TestBed.inject(FiscalPeriodsClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('listFiscalPeriods answers the periods of a legal entity and fiscal year, DEP-BR-036', async () => {
    const found = firstValueFrom(client.listFiscalPeriods('LE01', 2024));
    const request = http.expectOne((r) => r.url === '/api/v1/fiscal-periods');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('legalEntityId')).toBe('LE01');
    expect(request.request.params.get('fiscalYear')).toBe('2024');
    request.flush([
      {
        legalEntityId: 'LE01',
        fiscalYear: 2024,
        period: 12,
        startDate: '2024-12-01',
        endDate: '2024-12-31',
        status: 'OPEN',
      },
      { legalEntityId: 'LE01', fiscalYear: 2024, period: 13, endDate: '2024-12-31', status: 'OPEN' },
    ]);
    const periods = await found;
    expect(periods).toHaveLength(2);
    expect(periods[1].startDate).toBeUndefined();
  });

  it('listFiscalPeriods turns a 403 Forbidden into a ProblemError, DEP-BR-002', async () => {
    const found = firstValueFrom(client.listFiscalPeriods('LE02', 2024));
    http
      .expectOne((r) => r.url === '/api/v1/fiscal-periods')
      .flush(
        { type: 'https://errors.northwindlending.com/forbidden', title: 'Forbidden', status: 403 },
        { status: 403, statusText: 'Forbidden', headers: { 'Content-Type': 'application/problem+json' } },
      );
    await expect(found).rejects.toEqual(expect.any(ProblemError));
    await expect(found).rejects.toMatchObject({ problem: { status: 403 } });
  });

  it('serves from /api/depreciation-service by default', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const found = firstValueFrom(TestBed.inject(FiscalPeriodsClient).listFiscalPeriods('LE01', 2024));
    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.url === '/api/depreciation-service/v1/fiscal-periods')
      .flush([]);
    expect(await found).toEqual([]);
  });
});
