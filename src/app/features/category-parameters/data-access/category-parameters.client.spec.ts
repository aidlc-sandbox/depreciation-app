import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { ProblemError } from '../../../core/problem';
import { DEPRECIATION_SERVICE_URL } from '../../../core/service-url';
import { CategoryParametersClient } from './category-parameters.client';

const PROBLEM = { headers: { 'Content-Type': 'application/problem+json' } };
const VERSION_ID = '7f0c2f4e-3b1a-4c55-9d1e-0a1b2c3d4e5f';
const PATH = '/api/v1/category-parameter-versions';

// A version as the Contract's CategoryParametersVersion schema describes it.
const version = {
  legalEntityId: 'LE01',
  categoryCode: 'MACH',
  validFrom: '2024-08-01',
  method: 'SL',
  usefulLife: 9,
  residualValuePercentage: '5',
  lowValueEligible: false,
  reason: 'Longer useful life agreed after the 2024 asset review.',
  proposedBy: 'a.rossi',
  proposedAt: '2024-05-01T23:30:00Z',
  versionId: VERSION_ID,
  version: 3,
  versionState: 'PROPOSED',
};

describe('CategoryParametersClient', () => {
  let client: CategoryParametersClient;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DEPRECIATION_SERVICE_URL, useValue: '/api' },
      ],
    });
    client = TestBed.inject(CategoryParametersClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function failWith(call: Promise<unknown>, status: number, type: string, title: string) {
    const request = http.expectOne((r) => r.url.startsWith(PATH));
    request.flush({ type, title, status }, { status, statusText: 'x', ...PROBLEM });
    await expect(call).rejects.toEqual(expect.any(ProblemError));
    await expect(call).rejects.toMatchObject({ problem: { status, title } });
  }

  it('listCategoryParameterVersions sends the legal entity, the filters and the page, DEP-BR-033, DEP-3.2', async () => {
    const found = firstValueFrom(
      client.listCategoryParameterVersions({
        legalEntityId: 'LE01',
        categoryCode: 'MACH',
        versionState: 'PROPOSED',
        page: 1,
        size: 50,
      }),
    );
    const request = http.expectOne((r) => r.url === PATH);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('legalEntityId')).toBe('LE01');
    expect(request.request.params.get('categoryCode')).toBe('MACH');
    expect(request.request.params.get('versionState')).toBe('PROPOSED');
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('size')).toBe('50');
    request.flush({ page: 1, size: 50, totalItems: 51, items: [version] });
    expect((await found).items[0].versionId).toBe(VERSION_ID);
  });

  it('listCategoryParameterVersions sends only the legal entity when no filter is set', async () => {
    const found = firstValueFrom(client.listCategoryParameterVersions({ legalEntityId: 'LE01' }));
    const request = http.expectOne((r) => r.url === PATH);
    expect(request.request.params.keys()).toEqual(['legalEntityId']);
    request.flush({ page: 0, size: 50, totalItems: 0, items: [] });
    expect((await found).items).toEqual([]);
  });

  it('listCategoryParameterVersions turns a 403 into a ProblemError, DEP-BR-002', async () => {
    const found = firstValueFrom(client.listCategoryParameterVersions({ legalEntityId: 'LE02' }));
    await failWith(found, 403, '/problems/depreciation/forbidden', 'Forbidden');
  });

  it('getCategoryParameterVersion answers one version', async () => {
    const found = firstValueFrom(client.getCategoryParameterVersion(VERSION_ID));
    const request = http.expectOne(`${PATH}/${VERSION_ID}`);
    expect(request.request.method).toBe('GET');
    request.flush(version);
    expect((await found).version).toBe(3);
  });

  it('getCategoryParameterVersion turns a 404 into a ProblemError', async () => {
    const found = firstValueFrom(client.getCategoryParameterVersion(VERSION_ID));
    await failWith(found, 404, '/problems/depreciation/not-found', 'Not found');
  });

  it('proposeCategoryParameters posts the proposal and answers the created version, DEP-BR-031, DEP-BR-032', async () => {
    const proposal = {
      legalEntityId: 'LE01',
      categoryCode: 'BLDG',
      validFrom: '2024-05-01',
      method: 'SL' as const,
      usefulLife: 33,
      residualValuePercentage: '10',
      lowValueEligible: false,
      reason: 'Review',
    };
    const found = firstValueFrom(client.proposeCategoryParameters(proposal));
    const request = http.expectOne(PATH);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(proposal);
    request.flush({ ...version, ...proposal, version: 2 }, { status: 201, statusText: 'Created' });
    expect((await found).version).toBe(2);
  });

  it('proposeCategoryParameters turns a 409 into a ProblemError that keeps its type, DEP-BR-033', async () => {
    const found = firstValueFrom(
      client.proposeCategoryParameters({ ...version, method: 'SL', residualValuePercentage: '5' } as never),
    );
    await failWith(found, 409, '/problems/depreciation/unknown-category', 'Unknown category');
  });

  it('approveCategoryParameters posts to the approve path and answers the approved version, DEP-BR-033', async () => {
    const found = firstValueFrom(client.approveCategoryParameters(VERSION_ID));
    const request = http.expectOne(`${PATH}/${VERSION_ID}/approve`);
    expect(request.request.method).toBe('POST');
    request.flush({ ...version, versionState: 'APPROVED', decidedBy: 'b.keller', decidedAt: '2024-05-03T11:20:00Z' });
    expect((await found).versionState).toBe('APPROVED');
  });

  it('approveCategoryParameters turns a four-eyes 409 into a ProblemError, DEP-BR-003', async () => {
    const found = firstValueFrom(client.approveCategoryParameters(VERSION_ID));
    await failWith(found, 409, '/problems/depreciation/four-eyes', 'A different user must decide');
  });

  it('rejectCategoryParameters posts the reason and answers the rejected version, DEP-BR-033', async () => {
    const found = firstValueFrom(client.rejectCategoryParameters(VERSION_ID, 'Useful life contradicts the review.'));
    const request = http.expectOne(`${PATH}/${VERSION_ID}/reject`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ reason: 'Useful life contradicts the review.' });
    request.flush({ ...version, versionState: 'REJECTED', rejectionReason: 'Useful life contradicts the review.' });
    expect((await found).versionState).toBe('REJECTED');
  });

  it('rejectCategoryParameters turns a 400 into a ProblemError', async () => {
    const found = firstValueFrom(client.rejectCategoryParameters(VERSION_ID, ''));
    await failWith(found, 400, '/problems/depreciation/invalid-request', 'Invalid request');
  });

  it('serves from /api/depreciation-service by default', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const found = firstValueFrom(TestBed.inject(CategoryParametersClient).getCategoryParameterVersion(VERSION_ID));
    TestBed.inject(HttpTestingController)
      .expectOne(`/api/depreciation-service/v1/category-parameter-versions/${VERSION_ID}`)
      .flush(version);
    expect((await found).categoryCode).toBe('MACH');
  });
});
