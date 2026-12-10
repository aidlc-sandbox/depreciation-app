import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { ProblemError } from '../../../core/problem';
import { AuditTrailClient, DEPRECIATION_SERVICE_URL } from './audit-trail.client';

describe('AuditTrailClient', () => {
  let client: AuditTrailClient;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DEPRECIATION_SERVICE_URL, useValue: '/api' },
      ],
    });
    client = TestBed.inject(AuditTrailClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('listAuditRecords answers a page of the audit records of a legal entity, DEP-BR-118', async () => {
    const found = firstValueFrom(client.listAuditRecords({ legalEntityId: 'LE01' }));
    const request = http.expectOne((r) => r.url === '/api/v1/audit-records');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('legalEntityId')).toBe('LE01');
    expect(request.request.params.keys()).toEqual(['legalEntityId']);
    request.flush({
      page: 0,
      size: 50,
      totalItems: 1,
      items: [
        {
          recordId: '00000000-0000-4000-8000-000000000001',
          recordedAt: '2024-05-03T09:42:00Z',
          userId: 'b.keller',
          function: 'approveCategoryParameters',
          objectType: 'CATEGORY_PARAMETERS',
          objectId: '5d1c9a42-0b7e-4c8f-a3d6-91e2f4b7c803',
          legalEntityId: 'LE01',
          before: { state: 'PROPOSED' },
          after: { state: 'APPROVED' },
          correlationId: 'c-1',
        },
      ],
    });
    const page = await found;
    expect(page.totalItems).toBe(1);
    expect(page.items[0].function).toBe('approveCategoryParameters');
  });

  it('listAuditRecords sends every filter and the page, DEP-BR-118', async () => {
    const found = firstValueFrom(
      client.listAuditRecords({
        legalEntityId: 'LE01',
        objectType: 'CATEGORY_PARAMETERS',
        objectId: 'abc',
        userId: 'b.keller',
        function: 'approveCategoryParameters',
        from: '2024-05-01T00:00:00.000Z',
        to: '2024-05-31T23:59:59.999Z',
        page: 2,
        size: 25,
      }),
    );
    const request = http.expectOne((r) => r.url === '/api/v1/audit-records');
    const params = request.request.params;
    expect(params.get('objectType')).toBe('CATEGORY_PARAMETERS');
    expect(params.get('objectId')).toBe('abc');
    expect(params.get('userId')).toBe('b.keller');
    expect(params.get('function')).toBe('approveCategoryParameters');
    expect(params.get('from')).toBe('2024-05-01T00:00:00.000Z');
    expect(params.get('to')).toBe('2024-05-31T23:59:59.999Z');
    expect(params.get('page')).toBe('2');
    expect(params.get('size')).toBe('25');
    request.flush({ page: 2, size: 25, totalItems: 0, items: [] });
    await found;
  });

  it('listAuditRecords turns a 403 Forbidden into a ProblemError, DEP-BR-002', async () => {
    const found = firstValueFrom(client.listAuditRecords({ legalEntityId: 'LE02' }));
    const request = http.expectOne((r) => r.url === '/api/v1/audit-records');
    request.flush(
      { type: 'https://errors.northwindlending.com/forbidden', title: 'Forbidden', status: 403 },
      { status: 403, statusText: 'Forbidden', headers: { 'Content-Type': 'application/problem+json' } },
    );
    await expect(found).rejects.toBeInstanceOf(ProblemError);
    await expect(found).rejects.toMatchObject({ problem: { status: 403 } });
  });
});
