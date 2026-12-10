import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { ProblemError } from '../../../core/problem';
import { DEPRECIATION_SERVICE_URL } from '../../../core/service-url';
import { AccountMappingClient } from './account-mapping.client';

const PROBLEM = { headers: { 'Content-Type': 'application/problem+json' } };
const VERSION_ID = '7f0c2f4e-3b1a-4c55-9d1e-0a1b2c3d4e5f';
const PATH = '/api/v1/account-mapping-versions';

// A version as the Contract's AccountMappingVersion schema describes it.
const version = {
  legalEntityId: 'LE01',
  categoryCode: 'MACH',
  validFromPeriod: '2024-P08',
  depreciationExpenseAccount: '681200',
  accumulatedDepreciationAccount: '122200',
  disposalClearingAccount: '129900',
  reason: 'New cost account from August 2024.',
  proposedBy: 'a.rossi',
  proposedAt: '2024-05-01T23:30:00Z',
  versionId: VERSION_ID,
  version: 2,
  versionState: 'PROPOSED',
  confirmations: [
    { account: '681200', confirmedOn: '2024-05-10' },
    { account: '122200', confirmedOn: '2024-05-10' },
    { account: '129900', confirmedOn: '2024-05-10' },
  ],
};

describe('AccountMappingClient', () => {
  let client: AccountMappingClient;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DEPRECIATION_SERVICE_URL, useValue: '/api' },
      ],
    });
    client = TestBed.inject(AccountMappingClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function failWith(call: Promise<unknown>, status: number, type: string, title: string) {
    const request = http.expectOne((r) => r.url.startsWith(PATH));
    request.flush({ type, title, status }, { status, statusText: 'x', ...PROBLEM });
    await expect(call).rejects.toEqual(expect.any(ProblemError));
    await expect(call).rejects.toMatchObject({ problem: { status, title } });
  }

  it('listAccountMappingVersions sends the legal entity, the filters and the page, DEP-BR-058, DEP-3.2', async () => {
    const found = firstValueFrom(
      client.listAccountMappingVersions({
        legalEntityId: 'LE01',
        categoryCode: 'MACH',
        versionState: 'PROPOSED',
        page: 1,
        size: 25,
      }),
    );
    const request = http.expectOne((r) => r.url === PATH);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('legalEntityId')).toBe('LE01');
    expect(request.request.params.get('categoryCode')).toBe('MACH');
    expect(request.request.params.get('versionState')).toBe('PROPOSED');
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('size')).toBe('25');
    request.flush({ page: 1, size: 25, totalItems: 1, items: [version] });
    expect((await found).items[0].version).toBe(2);
  });

  it('listAccountMappingVersions sends only the legal entity when no filter is chosen', async () => {
    const found = firstValueFrom(client.listAccountMappingVersions({ legalEntityId: 'LE01' }));
    const request = http.expectOne((r) => r.url === PATH);
    expect(request.request.params.keys()).toEqual(['legalEntityId']);
    request.flush({ page: 0, size: 50, totalItems: 0, items: [] });
    expect((await found).items).toEqual([]);
  });

  it('listAccountMappingVersions turns a refusal of the legal entity into a ProblemError, DEP-BR-002', async () => {
    const call = firstValueFrom(client.listAccountMappingVersions({ legalEntityId: 'LE02' }));
    await failWith(call, 403, '/problems/depreciation/forbidden', 'Forbidden');
  });

  it('getAccountMappingVersion reads one version with its confirmations, DEP-18.1.3', async () => {
    const found = firstValueFrom(client.getAccountMappingVersion(VERSION_ID));
    const request = http.expectOne(`${PATH}/${VERSION_ID}`);
    expect(request.request.method).toBe('GET');
    request.flush(version);
    expect((await found).confirmations).toHaveLength(3);
  });

  it('getAccountMappingVersion turns a 404 into a ProblemError', async () => {
    const call = firstValueFrom(client.getAccountMappingVersion(VERSION_ID));
    await failWith(call, 404, '/problems/depreciation/not-found', 'Not found');
  });

  it('proposeAccountMapping posts the proposal and returns the created version, DEP-BR-058, DEP-BR-059', async () => {
    const proposal = {
      legalEntityId: 'LE01',
      categoryCode: 'MACH',
      validFromPeriod: '2024-P08',
      depreciationExpenseAccount: '681200',
      accumulatedDepreciationAccount: '122200',
      disposalClearingAccount: '129900',
      reason: 'New cost account from August 2024.',
    };
    const created = firstValueFrom(client.proposeAccountMapping(proposal));
    const request = http.expectOne(PATH);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(proposal);
    request.flush(version, { status: 201, statusText: 'Created' });
    expect((await created).versionState).toBe('PROPOSED');
  });

  it('proposeAccountMapping turns an account the general ledger does not confirm into a ProblemError, DEP-BR-059', async () => {
    const call = firstValueFrom(
      client.proposeAccountMapping({
        legalEntityId: 'LE01',
        categoryCode: 'MACH',
        validFromPeriod: '2024-P08',
        depreciationExpenseAccount: '1',
        accumulatedDepreciationAccount: '2',
        disposalClearingAccount: '3',
        reason: 'r',
      }),
    );
    await failWith(call, 409, '/problems/depreciation/account-not-postable', 'Account not postable');
  });

  it('approveAccountMapping posts to the approve path, DEP-BR-003', async () => {
    const approved = firstValueFrom(client.approveAccountMapping(VERSION_ID));
    const request = http.expectOne(`${PATH}/${VERSION_ID}/approve`);
    expect(request.request.method).toBe('POST');
    request.flush({ ...version, versionState: 'APPROVED', decidedBy: 'b.keller' });
    expect((await approved).versionState).toBe('APPROVED');
  });

  it('approveAccountMapping turns a four-eyes refusal into a ProblemError, DEP-BR-003', async () => {
    const call = firstValueFrom(client.approveAccountMapping(VERSION_ID));
    await failWith(call, 409, '/problems/depreciation/four-eyes', 'A different user must decide');
  });

  it('rejectAccountMapping posts the reason, DEP-BR-058', async () => {
    const rejected = firstValueFrom(client.rejectAccountMapping(VERSION_ID, 'Not agreed.'));
    const request = http.expectOne(`${PATH}/${VERSION_ID}/reject`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ reason: 'Not agreed.' });
    request.flush({ ...version, versionState: 'REJECTED', rejectionReason: 'Not agreed.' });
    expect((await rejected).rejectionReason).toBe('Not agreed.');
  });

  it('rejectAccountMapping turns a version decided meanwhile into a ProblemError', async () => {
    const call = firstValueFrom(client.rejectAccountMapping(VERSION_ID, 'x'));
    await failWith(call, 409, '/problems/depreciation/not-proposed', 'Not proposed');
  });
});
