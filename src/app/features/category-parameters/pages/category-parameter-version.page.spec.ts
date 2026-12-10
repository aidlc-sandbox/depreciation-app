import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { screen, waitFor, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { AppComponent } from '../../../app.component';
import { CURRENT_USER } from '../../../core/current-user';
import { LOCAL_TIME_ZONE } from '../../../core/time-zone';
import { DS_APPLICATION } from '../../../design-system';
import { CategoryParameterVersionPage } from './category-parameter-version.page';

// DEP-BR-123: times are shown in the user's local time. The test user is two hours ahead of UTC.
const LOCAL = { provide: LOCAL_TIME_ZONE, useValue: '+0200' };

const ID = '7f0c2f4e-3b1a-4c55-9d1e-0a1b2c3d4e5f';
const PATH = `/api/depreciation-service/v1/category-parameter-versions/${ID}`;
const PROBLEM = { headers: { 'Content-Type': 'application/problem+json' } };

// MACH version 3 of LE01, proposed by a.rossi at 23:30 UTC (DEP-E01-S02 AC17), valid from 2024-08-01.
const proposed = {
  legalEntityId: 'LE01',
  categoryCode: 'MACH',
  validFrom: '2024-08-01',
  method: 'SL',
  usefulLife: 9,
  residualValuePercentage: '5',
  lowValueEligible: false,
  reason: 'Longer useful life agreed after the 2024 asset review.',
  proposedBy: 'a.rossi',
  proposedAt: '2024-04-30T23:30:00Z',
  versionId: ID,
  version: 3,
  versionState: 'PROPOSED',
};
const approved = { ...proposed, versionState: 'APPROVED', decidedBy: 'b.keller', decidedAt: '2024-05-03T09:20:00Z' };
const rejected = {
  ...proposed,
  versionState: 'REJECTED',
  decidedBy: 'b.keller',
  decidedAt: '2024-05-03T09:20:00Z',
  rejectionReason: 'Useful life contradicts the asset review of April 2024.',
};

const ACCOUNTANT = ['depreciation-accountant'];
const SUPERVISOR = ['depreciation-supervisor'];
const AUDITOR = ['depreciation-auditor'];

async function setUp(roles: readonly string[] = SUPERVISOR, userId = 'b.keller') {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [
          { path: 'category-parameters/:versionId', component: CategoryParameterVersionPage },
          { path: 'category-parameters', component: AppComponent },
        ],
        withComponentInputBinding(),
      ),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: DS_APPLICATION, useValue: { title: 'Depreciation app', navigation: [] } },
      { provide: CURRENT_USER, useValue: { id: userId, roles } },
      LOCAL,
    ],
  });
  const fixture = TestBed.createComponent(AppComponent);
  const router = TestBed.inject(Router);
  fixture.detectChanges();
  await router.navigateByUrl(`/category-parameters/${ID}`);
  fixture.detectChanges();
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const reply = async (
    method: 'GET' | 'POST',
    url: string,
    body: unknown,
    options: { status: number; statusText: string; headers?: Record<string, string> } = {
      status: 200,
      statusText: 'OK',
    },
  ) => {
    const request = http.expectOne((r) => r.url === url && r.method === method);
    request.flush(body, options);
    await settle();
    return request.request;
  };
  const load = (body: unknown) => reply('GET', PATH, body);
  const loadFails = (status: number, title: string) =>
    reply('GET', PATH, { type: '/problems/depreciation/x', title, status }, { status, statusText: 'x', ...PROBLEM });
  const refuse = (url: string, status: number, type: string, title: string) =>
    reply('POST', url, { type, title, status }, { status, statusText: 'x', ...PROBLEM });
  return {
    fixture,
    router,
    http,
    settle,
    load,
    loadFails,
    reply,
    refuse,
    container: fixture.nativeElement as HTMLElement,
  };
}

const approveButton = () => screen.getByRole('button', { name: 'Approve version' });
const rejectButton = () => screen.getByRole('button', { name: 'Reject version' });

async function openApprove(settle: () => Promise<void>) {
  await userEvent.click(approveButton());
  await settle();
  return screen.getByRole('dialog');
}

async function openReject(settle: () => Promise<void>) {
  await userEvent.click(rejectButton());
  await settle();
  return screen.getByRole('dialog');
}

describe('CategoryParameterVersionPage', () => {
  jest.setTimeout(60000);

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('Category parameter version proposed: DEP-E01-S02 AC7 DEP-BR-003 a supervisor sees the summary, the proposal and both decision actions on another user’s version', async () => {
    const { container, load } = await setUp();
    await load(proposed);
    expect(screen.getByRole('heading', { level: 1, name: 'MACH version 3' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Summary' })).toBeTruthy();
    const terms = Array.from(container.querySelectorAll('dt')).map((dt) => [
      dt.textContent?.trim(),
      dt.nextElementSibling?.textContent?.replace(/\s+/g, ' ').trim(),
    ]);
    expect(Object.fromEntries(terms)).toMatchObject({
      State: expect.stringMatching(/Proposed$/),
      'Legal entity': 'LE01',
      Category: 'MACH',
      Version: '3',
      'Valid from': '8/1/24',
      'Valid to': 'No end date',
      Method: 'SL',
      'Useful life': '9 years',
      'Declining-balance rate': 'None',
      'Residual value': '5 %',
      'Low-value eligibility': 'No',
      'Proposed by': 'a.rossi',
      'Reason for the proposal': 'Longer useful life agreed after the 2024 asset review.',
      Decision: 'Waiting for a supervisor other than the proposer.',
    });
    expect(approveButton()).toBeTruthy();
    expect(rejectButton()).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('DEP-E01-S02 AC17 DEP-BR-123 a version proposed at 23:30 UTC is shown as 01:30 on the next day with the offset of the user', async () => {
    const { container, load } = await setUp();
    await load(proposed);
    const proposedAt = Array.from(container.querySelectorAll('dt')).find((dt) => dt.textContent === 'Proposed at');
    expect(proposedAt?.nextElementSibling?.textContent?.trim()).toBe('5/1/24, 1:30 AM (your local time, UTC+02:00)');
  });

  it('Category parameter version proposed-own: DEP-E01-S02 AC7 DEP-BR-003 a supervisor sees no decision control on a version they proposed', async () => {
    const { container, load } = await setUp(SUPERVISOR, 'a.rossi');
    await load(proposed);
    expect(screen.queryByRole('button', { name: 'Approve version' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reject version' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain(
      'You proposed this version, so another supervisor must approve or reject it.',
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it.each([
    ['an accountant who is not a supervisor', ACCOUNTANT],
    ['an auditor', AUDITOR],
  ])(
    'Category parameter version proposed-read-only: DEP-E01-S02 AC15, AC16 DEP-BR-001, DEP-BR-004 %s sees no decision control',
    async (_who, roles) => {
      const { container, load } = await setUp(roles);
      await load(proposed);
      expect(screen.queryByRole('button', { name: /version$/ })).toBeNull();
      expect(screen.getByText('Waiting for a supervisor other than the proposer.')).toBeTruthy();
      expect(await axe(container)).toHaveNoViolations();
    },
  );

  it('Category parameter version confirm-approve: the confirmation names the version, its values and that it can no longer be changed', async () => {
    const { settle, load } = await setUp();
    await load(proposed);
    const dialog = await openApprove(settle);
    expect(within(dialog).getByRole('heading', { name: 'Approve category parameters' })).toBeTruthy();
    expect(dialog.textContent).toContain(
      'Approve version 3 of MACH for LE01, valid from 8/1/24: method SL, useful life 9 years, residual value 5 %? An approved version can no longer be changed or deleted, and the approval is published to other systems.',
    );
    expect(await axe(screen.getByRole('dialog'))).toHaveNoViolations();
  });

  it('Cancel and Escape close the confirmation without calling the service', async () => {
    const { settle, load, http } = await setUp();
    await load(proposed);
    const dialog = await openApprove(settle);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await openApprove(settle);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(http.match(() => true)).toHaveLength(0);
  });

  it('Category parameter version approving: the dialog shows processing and cannot be closed until the service answers', async () => {
    const { settle, load, http } = await setUp();
    await load(proposed);
    const dialog = await openApprove(settle);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve version' }));
    await settle();
    const request = http.expectOne(`${PATH}/approve`);
    expect(request.request.method).toBe('POST');
    expect(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }).hasAttribute('disabled') ||
        within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }).getAttribute('aria-disabled') ===
          'true',
    ).toBe(true);
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(await axe(screen.getByRole('dialog'))).toHaveNoViolations();
    request.flush(approved);
    await settle();
  });

  it('Category parameter version approved: DEP-E01-S02 AC7 DEP-BR-033 the approval is sent once, the badge is Approved with the approver and time, and no action is left', async () => {
    const { container, settle, load, reply } = await setUp();
    await load(proposed);
    const dialog = await openApprove(settle);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve version' }));
    await settle();
    await reply('POST', `${PATH}/approve`, approved);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('status').textContent).toContain('Version 3 of MACH approved. It is valid from 8/1/24.');
    const terms = Object.fromEntries(
      Array.from(container.querySelectorAll('dt')).map((dt) => [
        dt.textContent?.trim(),
        dt.nextElementSibling?.textContent?.replace(/\s+/g, ' ').trim(),
      ]),
    );
    expect(terms['State']).toMatch(/Approved$/);
    expect(terms['Approved by']).toBe('b.keller');
    expect(terms['Approved at']).toBe('5/3/24, 11:20 AM');
    expect(screen.queryByRole('button', { name: 'Approve version' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reject version' })).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Category parameter version reject-form: the reason is asked in a form dialog whose confirm button says Reject version', async () => {
    const { settle, load } = await setUp();
    await load(proposed);
    const dialog = await openReject(settle);
    expect(within(dialog).getByRole('heading', { name: 'Reject category parameters' })).toBeTruthy();
    expect(dialog.textContent).toContain('Reject version 3 of MACH for LE01? A rejected version never becomes valid.');
    expect(await axe(screen.getByRole('dialog'))).toHaveNoViolations();
  });

  it('Category parameter version reject-reason-missing: DEP-E01-S02 AC10 DEP-BR-033 rejecting without a reason is refused in the dialog and sends nothing', async () => {
    const { settle, load, http } = await setUp();
    await load(proposed);
    const dialog = await openReject(settle);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject version' }));
    await settle();
    expect(within(screen.getByRole('dialog')).getByText('Enter the reason for the rejection.')).toBeTruthy();
    expect(http.match((r) => r.method === 'POST')).toHaveLength(0);
    expect(await axe(screen.getByRole('dialog'))).toHaveNoViolations();
  });

  it('Category parameter version rejected: DEP-E01-S02 AC10 DEP-BR-033 the reason is sent, the badge is Rejected with the rejecter, time and reason, and no action is left', async () => {
    const { container, settle, load, reply } = await setUp();
    await load(proposed);
    const dialog = await openReject(settle);
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: /^Reason for the rejection/ }),
      'Useful life contradicts the asset review of April 2024.',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject version' }));
    await settle();
    const request = await reply('POST', `${PATH}/reject`, rejected);
    expect(request.body).toEqual({ reason: 'Useful life contradicts the asset review of April 2024.' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('status').textContent).toContain('Version 3 of MACH rejected. It never becomes valid.');
    const terms = Object.fromEntries(
      Array.from(container.querySelectorAll('dt')).map((dt) => [
        dt.textContent?.trim(),
        dt.nextElementSibling?.textContent?.replace(/\s+/g, ' ').trim(),
      ]),
    );
    expect(terms['State']).toMatch(/Rejected$/);
    expect(terms['Rejected by']).toBe('b.keller');
    expect(terms['Rejected at']).toBe('5/3/24, 11:20 AM');
    expect(terms['Reason for the rejection']).toBe('Useful life contradicts the asset review of April 2024.');
    expect(screen.queryByRole('button', { name: 'Reject version' })).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Category parameter version refused-valid-from-taken: DEP-E01-S02 AC9 DEP-BR-033 an alert names the date and the version stays Proposed with its two actions', async () => {
    const { container, settle, load, refuse } = await setUp();
    await load(proposed);
    const dialog = await openApprove(settle);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve version' }));
    await settle();
    await refuse(`${PATH}/approve`, 409, '/problems/depreciation/valid-from-taken', 'Valid-from date taken');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('alert').textContent).toContain(
      'Approval refused: an approved version of MACH already starts on 8/1/24. Reject this version, or ask for it to be proposed again with another valid-from date.',
    );
    expect(approveButton()).toBeTruthy();
    expect(rejectButton()).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Category parameter version refused-not-proposed: DEP-E01-S02 AC11 DEP-BR-033 an alert names who decided and when, and the page shows the version as decided without actions', async () => {
    const { container, settle, load, refuse, reply } = await setUp();
    await load(proposed);
    const dialog = await openApprove(settle);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve version' }));
    await settle();
    await refuse(`${PATH}/approve`, 409, '/problems/depreciation/not-proposed', 'The version is not proposed');
    await reply('GET', PATH, { ...approved, decidedBy: 'd.novak', decidedAt: '2024-05-03T07:42:00Z' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('alert').textContent).toContain(
      'Decision refused: this version is no longer proposed. It was approved by d.novak on 5/3/24 at 9:42 AM.',
    );
    expect(screen.queryByRole('button', { name: 'Approve version' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reject version' })).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('DEP-E01-S02 AC11 a rejection of a version decided meanwhile gives the same refusal', async () => {
    const { settle, load, refuse, reply } = await setUp();
    await load(proposed);
    const dialog = await openReject(settle);
    await userEvent.type(within(dialog).getByRole('textbox', { name: /^Reason for the rejection/ }), 'No');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject version' }));
    await settle();
    await refuse(`${PATH}/reject`, 409, '/problems/depreciation/not-proposed', 'The version is not proposed');
    await reply('GET', PATH, rejected);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('alert').textContent).toContain('It was rejected by b.keller on 5/3/24 at 11:20 AM.');
  });

  it('a refusal for a version decided meanwhile still says so when the version cannot be read again', async () => {
    const { settle, load, refuse, loadFails } = await setUp();
    await load(proposed);
    const dialog = await openApprove(settle);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve version' }));
    await settle();
    await refuse(`${PATH}/approve`, 409, '/problems/depreciation/not-proposed', 'The version is not proposed');
    await loadFails(500, 'Unavailable');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('alert').textContent).toContain('Decision refused: this version is no longer proposed.');
  });

  it('DEP-E01-S02 AC7 DEP-BR-003 a four-eyes refusal shows its problem title in the message slot and hides the actions', async () => {
    const { settle, load, refuse } = await setUp();
    await load(proposed);
    const dialog = await openApprove(settle);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve version' }));
    await settle();
    await refuse(`${PATH}/approve`, 409, '/problems/depreciation/four-eyes', 'A different user must decide');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('alert').textContent).toContain('A different user must decide');
    expect(screen.queryByRole('button', { name: 'Approve version' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reject version' })).toBeNull();
  });

  it('DEP-BR-004 an authorisation refusal of a decision shows its problem title and keeps the actions', async () => {
    const { settle, load, refuse } = await setUp();
    await load(proposed);
    const dialog = await openApprove(settle);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve version' }));
    await settle();
    await refuse(`${PATH}/approve`, 403, '/problems/depreciation/forbidden', 'You may not approve category parameters');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('alert').textContent).toContain('You may not approve category parameters');
  });

  it('a field the service names when it refuses a rejection is shown on the reason field', async () => {
    const { settle, load, reply } = await setUp();
    await load(proposed);
    const dialog = await openReject(settle);
    await userEvent.type(within(dialog).getByRole('textbox', { name: /^Reason for the rejection/ }), 'No');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject version' }));
    await settle();
    await reply(
      'POST',
      `${PATH}/reject`,
      {
        type: '/problems/depreciation/invalid-request',
        title: 'Invalid request',
        status: 400,
        errors: [{ field: 'reason', message: 'is too long' }],
      },
      { status: 400, statusText: 'x', ...PROBLEM },
    );
    expect(within(screen.getByRole('dialog')).getByText('is too long')).toBeTruthy();
  });

  it('Category parameter version loading: the frame and the back link stay and both actions are disabled with the reason', async () => {
    const { container, load } = await setUp();
    expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe('/category-parameters');
    expect(screen.getByRole('status').textContent).toContain('Loading the version.');
    expect(
      screen.getByRole('button', { name: 'Approve version' }).hasAttribute('disabled') ||
        screen.getByRole('button', { name: 'Approve version' }).getAttribute('aria-disabled') === 'true',
    ).toBe(true);
    expect(screen.getByRole('button', { name: 'Reject version' }).closest('ds-button')?.getAttribute('title')).toBe(
      'The version must load before it can be decided',
    );
    expect(await axe(container)).toHaveNoViolations();
    await load(proposed);
  });

  it('Category parameter version load-error: the problem title and a Retry that asks again', async () => {
    const { container, settle, loadFails, load } = await setUp();
    await loadFails(500, 'The version could not be loaded');
    expect(screen.getByRole('alert').textContent).toContain('The version could not be loaded');
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await settle();
    await load(proposed);
    expect(screen.getByRole('heading', { level: 1, name: 'MACH version 3' })).toBeTruthy();
  });

  it('Category parameter version not-found: DEP-E01-S02 AC16 DEP-BR-002 an alert says so and no data and no action is shown', async () => {
    const { container, loadFails } = await setUp();
    await loadFails(404, 'Not found');
    expect(screen.getByRole('alert').textContent).toContain(
      'This version does not exist, or belongs to a legal entity you are not authorised for.',
    );
    expect(screen.queryByRole('button', { name: /version$/ })).toBeNull();
    expect(screen.queryByText('Summary')).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('DEP-BR-002 a 403 on the version is shown as the same alert', async () => {
    const { loadFails } = await setUp();
    await loadFails(403, 'Forbidden');
    expect(screen.getByRole('alert').textContent).toContain(
      'This version does not exist, or belongs to a legal entity you are not authorised for.',
    );
  });

  it('DEP-E01-S02 AC12 a version taken over at cut-over shows "Cut-over load" as its proposer, no times, and LAND with no useful life and no rate', async () => {
    const { container, load } = await setUp(AUDITOR);
    await load({
      ...approved,
      categoryCode: 'LAND',
      method: 'NONE',
      usefulLife: undefined,
      residualValuePercentage: '0',
      migrated: true,
      proposedBy: undefined,
      proposedAt: undefined,
      decidedBy: undefined,
      decidedAt: undefined,
      validFrom: '2023-01-01',
    });
    const terms = Object.fromEntries(
      Array.from(container.querySelectorAll('dt')).map((dt) => [
        dt.textContent?.trim(),
        dt.nextElementSibling?.textContent?.replace(/\s+/g, ' ').trim(),
      ]),
    );
    expect(terms).toMatchObject({
      'Proposed by': 'Cut-over load',
      'Proposed at': '',
      Method: 'NONE',
      'Useful life': 'None',
      'Declining-balance rate': 'None',
      'Valid from': '1/1/23',
    });
  });

  it('shows the declining-balance rate of a DB version', async () => {
    const { container, load } = await setUp(AUDITOR);
    await load({ ...approved, method: 'DB', decliningBalanceRate: '40', usefulLife: 5 });
    const rate = Array.from(container.querySelectorAll('dt')).find((dt) => dt.textContent === 'Declining-balance rate');
    expect(rate?.nextElementSibling?.textContent?.trim()).toBe('40 %');
  });
});
