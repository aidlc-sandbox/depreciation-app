import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { screen, waitFor, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { AppComponent } from '../../../app.component';
import { CURRENT_USER } from '../../../core/current-user';
import { LEGAL_ENTITIES } from '../../../core/legal-entities';
import { LOCAL_TIME_ZONE } from '../../../core/time-zone';
import { DS_APPLICATION } from '../../../design-system';
import { AccountMappingPage } from './account-mapping.page';

// DEP-BR-123: times are shown in the user's local time. The test user is two hours ahead of UTC.
const LOCAL = { provide: LOCAL_TIME_ZONE, useValue: '+0200' };

const PATH = '/api/depreciation-service/v1/account-mapping-versions';
const PROBLEM = { headers: { 'Content-Type': 'application/problem+json' } };
const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

interface Row {
  versionId: string;
  categoryCode: string;
  version: number;
  versionState: 'PROPOSED' | 'APPROVED' | 'REJECTED';
  validFromPeriod: string;
  depreciationExpenseAccount: string;
  accumulatedDepreciationAccount: string;
  disposalClearingAccount: string;
  proposedBy?: string;
  proposedAt?: string;
  decidedBy?: string;
  decidedAt?: string;
  migrated?: boolean;
  confirmations: { account: string; confirmedOn: string }[];
}

/** A version whose three accounts were confirmed by the general ledger on `confirmedOn`. */
function version(
  row: Partial<Row> &
    Pick<
      Row,
      | 'versionId'
      | 'categoryCode'
      | 'version'
      | 'depreciationExpenseAccount'
      | 'accumulatedDepreciationAccount'
      | 'disposalClearingAccount'
    >,
  confirmedOn = '2023-01-02',
): Record<string, unknown> {
  return {
    legalEntityId: 'LE01',
    versionState: 'APPROVED',
    validFromPeriod: '2023-P01',
    reason: 'Review',
    proposedBy: 'a.rossi',
    proposedAt: '2023-01-01T08:00:00Z',
    confirmations: [
      { account: row.depreciationExpenseAccount, confirmedOn },
      { account: row.accumulatedDepreciationAccount, confirmedOn },
      { account: row.disposalClearingAccount, confirmedOn },
    ],
    ...row,
  };
}

// DEP-10.1: the accounts of LE01; DEP-E01-S03 AC7: two approved versions of VEHI; AC14: proposed at 23:30 UTC.
const versions = [
  version({
    versionId: ID(1),
    categoryCode: 'MACH',
    version: 1,
    depreciationExpenseAccount: '681200',
    accumulatedDepreciationAccount: '122200',
    disposalClearingAccount: '129900',
    migrated: true,
    proposedBy: undefined,
    proposedAt: undefined,
    confirmations: [],
  }),
  version({
    versionId: ID(2),
    categoryCode: 'VEHI',
    version: 1,
    depreciationExpenseAccount: '682300',
    accumulatedDepreciationAccount: '124300',
    disposalClearingAccount: '129900',
    decidedBy: 'b.keller',
    decidedAt: '2024-05-03T09:20:00Z',
  }),
  version(
    {
      versionId: ID(3),
      categoryCode: 'VEHI',
      version: 2,
      validFromPeriod: '2024-P07',
      depreciationExpenseAccount: '682350',
      accumulatedDepreciationAccount: '124300',
      disposalClearingAccount: '129900',
      versionState: 'PROPOSED',
      proposedAt: '2024-05-01T23:30:00Z',
    },
    '2024-05-02',
  ),
  version({
    versionId: ID(4),
    categoryCode: 'ITHW',
    version: 1,
    versionState: 'REJECTED',
    depreciationExpenseAccount: '683100',
    accumulatedDepreciationAccount: '128100',
    disposalClearingAccount: '129900',
    decidedBy: 'b.keller',
    decidedAt: '2024-05-03T09:20:00Z',
    rejectionReason: 'No',
  } as Partial<Row> &
    Pick<
      Row,
      | 'versionId'
      | 'categoryCode'
      | 'version'
      | 'depreciationExpenseAccount'
      | 'accumulatedDepreciationAccount'
      | 'disposalClearingAccount'
    >),
];

const page = (items: unknown[], totalItems = items.length) => ({ page: 0, size: 50, totalItems, items });

type Roles = readonly string[];
const ACCOUNTANT = ['depreciation-accountant'];
const SUPERVISOR = ['depreciation-supervisor'];
const AUDITOR = ['depreciation-auditor'];

async function setUp(
  query = '?legalEntityId=LE01',
  roles: Roles = ACCOUNTANT,
  entities: readonly string[] = ['LE01', 'LE03'],
) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(
        [
          { path: 'account-mapping', component: AccountMappingPage },
          { path: 'account-mapping/:versionId', component: AppComponent },
        ],
        withComponentInputBinding(),
      ),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: DS_APPLICATION, useValue: { title: 'Depreciation app', navigation: [] } },
      { provide: LEGAL_ENTITIES, useValue: entities },
      { provide: CURRENT_USER, useValue: { id: 'a.rossi', roles } },
      LOCAL,
    ],
  });
  const fixture = TestBed.createComponent(AppComponent);
  const router = TestBed.inject(Router);
  fixture.detectChanges();
  await router.navigateByUrl(`/account-mapping${query}`);
  fixture.detectChanges();
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const answer = async (
    body: unknown,
    options: { status: number; statusText: string; headers?: Record<string, string> } = {
      status: 200,
      statusText: 'OK',
    },
  ) => {
    const request = http.expectOne((r) => r.url === PATH && r.method === 'GET');
    request.flush(body, options);
    await settle();
    return request.request;
  };
  const refuse = async (status: number, type: string, title: string, extra: Record<string, unknown> = {}) => {
    const request = http.expectOne((r) => r.url === PATH && r.method === 'POST');
    request.flush({ type, title, status, ...extra }, { status, statusText: 'x', ...PROBLEM });
    await settle();
  };
  return { fixture, router, http, answer, refuse, settle, container: fixture.nativeElement as HTMLElement };
}

function bodyRows(): string[][] {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      Array.from(row.querySelectorAll('td')).map((cell) =>
        (cell.textContent ?? '')
          .replace(cell.querySelector('ds-status-badge') ? /^[^\w\s]+/ : /^$/, '')
          .replace(/\s+/g, ' ')
          .trim(),
      ),
    );
}

interface Values {
  category?: string;
  period?: string;
  expense?: string;
  accumulated?: string;
  clearing?: string;
  reason?: string;
}

async function fill(values: Values) {
  const type = async (name: RegExp, text: string | undefined) => {
    if (text !== undefined && text !== '')
      await userEvent.type(within(screen.getByRole('dialog')).getByLabelText(name), text);
  };
  await type(/^Category/, values.category);
  await type(/^Valid from period/, values.period);
  await type(/^Depreciation expense account/, values.expense);
  await type(/^Accumulated depreciation account/, values.accumulated);
  await type(/^Disposal clearing account/, values.clearing);
  await type(/^Reason for the proposal/, values.reason);
}

// DEP-E01-S03 AC1: MACH, expense 681200, accumulated depreciation 122200, clearing 129900.
const GOOD: Values = {
  category: 'MACH',
  period: '2024-P08',
  expense: '681200',
  accumulated: '122200',
  clearing: '129900',
  reason: 'New cost account from August 2024.',
};

async function openDialog(settle: () => Promise<void>) {
  await userEvent.click(screen.getByRole('button', { name: 'Propose version' }));
  await settle();
  return screen.getByRole('dialog');
}

const submit = () =>
  userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Propose version' }));

describe('AccountMappingPage', () => {
  jest.setTimeout(60000);

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('Account mapping ready: DEP-E01-S03 AC7, AC15 DEP-BR-058 every version with its period, its three accounts, their confirmation dates and its state', async () => {
    const { container, answer } = await setUp();
    const request = await answer(page(versions));
    expect(request.params.get('legalEntityId')).toBe('LE01');
    expect(screen.getByRole('heading', { level: 1, name: 'Account mapping' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Account mapping versions of LE01' })).toBeTruthy();
    const rows = bodyRows();
    expect(rows).toHaveLength(4);
    // Category, Version, State, Valid from period, the three accounts, Proposed by, Proposed at, Decided by, Decided at
    expect(rows[1]).toEqual([
      'VEHI',
      '1',
      'Approved',
      '2023-P01',
      '682300 · confirmed 1/2/23',
      '124300 · confirmed 1/2/23',
      '129900 · confirmed 1/2/23',
      'a.rossi',
      '1/1/23, 10:00 AM',
      'b.keller',
      '5/3/24, 11:20 AM',
    ]);
    expect(rows[2].slice(0, 7)).toEqual([
      'VEHI',
      '2',
      'Proposed',
      '2024-P07',
      '682350 · confirmed 5/2/24',
      '124300 · confirmed 5/2/24',
      '129900 · confirmed 5/2/24',
    ]);
    expect(rows[3][2]).toBe('Rejected');
    expect(screen.getByRole('status').textContent).toContain('4 versions of the account mapping of LE01.');
    expect(screen.getByRole('button', { name: 'Propose version' })).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('DEP-E01-S03 AC8 DEP-BR-058 the five categories list their expense, accumulated depreciation and clearing accounts as in DEP-10.1, 129900 being the clearing account of all five', async () => {
    const { answer } = await setUp();
    const table: [string, string, string, string][] = [
      ['MACH', '681200', '122200', '129900'],
      ['VEHI', '682300', '124300', '129900'],
      ['ITHW', '683100', '128100', '129900'],
      ['FURN', '684000', '126000', '129900'],
      ['OFFC', '684500', '126500', '129900'],
    ];
    await answer(
      page(
        table.map(([categoryCode, expense, accumulated, clearing], index) =>
          version({
            versionId: ID(index + 1),
            categoryCode,
            version: 1,
            depreciationExpenseAccount: expense,
            accumulatedDepreciationAccount: accumulated,
            disposalClearingAccount: clearing,
          }),
        ),
      ),
    );
    expect(bodyRows().map((row) => [row[0], ...row.slice(4, 7).map((cell) => cell.split(' ')[0])])).toEqual(table);
  });

  it('DEP-E01-S03 AC9 DEP-BR-058 a mapping loaded at cut-over is Approved with its original period, "Cut-over load" as proposer, no times and "cut-over load" instead of a confirmation date', async () => {
    const { answer } = await setUp();
    await answer(page(versions));
    expect(bodyRows()[0]).toEqual([
      'MACH',
      '1',
      'Approved',
      '2023-P01',
      '681200 · cut-over load',
      '122200 · cut-over load',
      '129900 · cut-over load',
      'Cut-over load',
      '',
      '',
      '',
    ]);
  });

  it('DEP-E01-S03 AC14 DEP-BR-123 a version proposed at 23:30 UTC is shown as 01:30 on the next day to a user two hours ahead', async () => {
    const { answer } = await setUp();
    await answer(page(versions));
    expect(bodyRows()[2][8]).toBe('5/2/24, 1:30 AM');
  });

  it('Account mapping loading: the frame, the filters and the action stay and the table says Loading', async () => {
    const { container, answer } = await setUp();
    expect(screen.getByRole('button', { name: 'Apply filters' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Propose version' })).toBeTruthy();
    expect(screen.getByText('Loading')).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
    await answer(page([]));
  });

  it('Account mapping load-error: the problem title and a Retry that asks again', async () => {
    const { container, answer, settle } = await setUp();
    await answer(
      { type: 'about:blank', title: 'The account mapping could not be loaded', status: 500 },
      { status: 500, statusText: 'x', ...PROBLEM },
    );
    expect(screen.getByRole('alert').textContent).toContain('The account mapping could not be loaded');
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await settle();
    await answer(page(versions));
    expect(bodyRows()).toHaveLength(4);
  });

  it('Account mapping empty: the empty message, "Clear filters" and the proposal action', async () => {
    const { container, answer, router, settle } = await setUp(
      '?legalEntityId=LE01&categoryCode=ITHW&versionState=PROPOSED',
    );
    const request = await answer(page([]));
    expect(request.params.get('categoryCode')).toBe('ITHW');
    expect(request.params.get('versionState')).toBe('PROPOSED');
    expect(screen.getByText(/No version of category ITHW in state Proposed/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Propose version' })).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await settle();
    expect(router.url).toBe('/account-mapping?legalEntityId=LE01');
    const again = await answer(page(versions));
    expect(again.params.has('categoryCode')).toBe(false);
  });

  it.each([
    ['category', '?legalEntityId=LE01&categoryCode=ITHW', /No version of category ITHW matches/],
    ['state', '?legalEntityId=LE01&versionState=REJECTED', /No version in state Rejected matches/],
    ['nothing', '?legalEntityId=LE01', /No version of the account mapping of LE01 exists yet/],
  ])('Account mapping empty for a filter on %s says which filter matched nothing', async (_name, query, message) => {
    const { answer } = await setUp(query);
    await answer(page([]));
    expect(screen.getByText(message)).toBeTruthy();
  });

  it('Account mapping read-only: DEP-E01-S03 AC15 DEP-BR-004 an auditor sees every version and no control that changes data', async () => {
    const { container, answer } = await setUp('?legalEntityId=LE01', AUDITOR);
    await answer(page(versions));
    expect(bodyRows()).toHaveLength(4);
    expect(screen.queryByRole('button', { name: 'Propose version' })).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('DEP-E01-S03 AC12 DEP-BR-001 a user without a role offers no proposal either', async () => {
    const { answer } = await setUp('?legalEntityId=LE01', []);
    await answer(page(versions));
    expect(screen.queryByRole('button', { name: 'Propose version' })).toBeNull();
  });

  it('DEP-E01-S03 AC15 DEP-BR-001 a supervisor can propose too', async () => {
    const { answer } = await setUp('?legalEntityId=LE01', SUPERVISOR);
    await answer(page(versions));
    expect(screen.getByRole('button', { name: 'Propose version' })).toBeTruthy();
  });

  it('Account mapping forbidden: DEP-E01-S03 AC13 DEP-BR-002 an alert names LE02 and no version is shown', async () => {
    const { container, answer } = await setUp('?legalEntityId=LE02');
    await answer(
      { type: '/problems/depreciation/forbidden', title: 'Forbidden', status: 403 },
      { status: 403, statusText: 'x', ...PROBLEM },
    );
    expect(screen.getByRole('alert').textContent).toContain(
      'The account mapping of LE02 cannot be shown: you are not authorised for this legal entity.',
    );
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText(/No version of LE02 is shown/)).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('DEP-BR-002 offers only the legal entities of the user and chooses the first', async () => {
    const { answer } = await setUp('', ACCOUNTANT, ['LE03', 'LE01']);
    const request = await answer(page([]));
    expect(request.params.get('legalEntityId')).toBe('LE03');
    await userEvent.click(screen.getByRole('combobox', { name: /Legal entity/ }));
    expect(screen.getAllByRole('option').map((o) => o.textContent?.trim())).toEqual(['LE03', 'LE01']);
  });

  it('without a legal entity for the user says so and sends nothing', async () => {
    const { http } = await setUp('', ACCOUNTANT, []);
    expect(http.match(() => true)).toHaveLength(0);
    expect(screen.getByRole('alert').textContent).toContain('No legal entity is available to you');
  });

  it('Apply filters keeps the filters in the query parameters and reloads the versions', async () => {
    const { router, answer, settle } = await setUp();
    await answer(page(versions));
    await userEvent.type(screen.getByRole('textbox', { name: 'Category' }), 'VEHI');
    await userEvent.click(screen.getByRole('combobox', { name: /^State/ }));
    await userEvent.click(await screen.findByRole('option', { name: 'Proposed' }));
    await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await settle();
    expect(router.url).toBe('/account-mapping?legalEntityId=LE01&categoryCode=VEHI&versionState=PROPOSED');
    const request = await answer(page([versions[2]]));
    expect(request.params.get('categoryCode')).toBe('VEHI');
    expect(request.params.get('versionState')).toBe('PROPOSED');
  });

  it('opening a version by its category link goes to /account-mapping/<versionId>', async () => {
    const { router, answer, settle } = await setUp();
    await answer(page(versions));
    await userEvent.click(screen.getAllByRole('button', { name: 'VEHI' })[1]);
    await settle();
    expect(router.url).toBe(`/account-mapping/${ID(3)}`);
  });

  it('asks the next page of more than 50 versions from the service', async () => {
    const { answer, settle, router } = await setUp();
    await answer(page(versions, 120));
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await settle();
    expect(router.url).toBe('/account-mapping?legalEntityId=LE01&page=1');
    const request = await answer({ page: 1, size: 50, totalItems: 120, items: [] });
    expect(request.params.get('page')).toBe('1');
  });

  it('Account mapping propose-form: the dialog has the six fields, Cancel closes without saving', async () => {
    const { answer, settle, http } = await setUp();
    await answer(page(versions));
    const dialog = await openDialog(settle);
    expect(within(dialog).getByRole('heading', { name: 'Propose account mapping' })).toBeTruthy();
    for (const label of [
      /^Category/,
      /^Valid from period/,
      /^Depreciation expense account/,
      /^Accumulated depreciation account/,
      /^Disposal clearing account/,
      /^Reason for the proposal/,
    ]) {
      expect(within(dialog).getAllByLabelText(label).length).toBeGreaterThan(0);
    }
    expect(await axe(screen.getByRole('dialog'))).toHaveNoViolations();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(http.match(() => true)).toHaveLength(0);
  });

  it('Escape closes the proposal dialog without saving', async () => {
    const { answer, settle, http } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(http.match(() => true)).toHaveLength(0);
  });

  it('Account mapping proposed: DEP-E01-S03 AC1 DEP-BR-058, DEP-BR-059 MACH with 681200, 122200 and 129900 is sent, the status names the version and the confirmation date, and the new row is listed as Proposed', async () => {
    const { container, answer, settle, http } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await fill(GOOD);
    await submit();
    await settle();
    const post = http.expectOne((r) => r.url === PATH && r.method === 'POST');
    expect(post.request.body).toEqual({
      legalEntityId: 'LE01',
      categoryCode: 'MACH',
      validFromPeriod: '2024-P08',
      depreciationExpenseAccount: '681200',
      accumulatedDepreciationAccount: '122200',
      disposalClearingAccount: '129900',
      reason: 'New cost account from August 2024.',
    });
    const created = version(
      {
        versionId: ID(6),
        categoryCode: 'MACH',
        version: 2,
        versionState: 'PROPOSED',
        validFromPeriod: '2024-P08',
        depreciationExpenseAccount: '681200',
        accumulatedDepreciationAccount: '122200',
        disposalClearingAccount: '129900',
      },
      '2024-05-10',
    );
    post.flush(created, { status: 201, statusText: 'Created' });
    await settle();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(
      screen
        .getAllByRole('status')
        .map((status) => status.textContent)
        .join(' '),
    ).toContain(
      'Version 2 of MACH proposed for LE01, valid from period 2024-P08. The general ledger confirmed the three accounts on 5/10/24. A supervisor other than you must approve or reject it.',
    );
    await answer(page([...versions, created]));
    expect(bodyRows()).toHaveLength(5);
    expect(bodyRows()[4].slice(0, 3)).toEqual(['MACH', '2', 'Proposed']);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Account mapping propose-form: submitting nothing keeps the dialog open, shows each message and announces the number of errors', async () => {
    const { settle, answer, http } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await submit();
    await settle();
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Enter the category.')).toBeTruthy();
    expect(within(dialog).getByText('Enter the valid from period.')).toBeTruthy();
    expect(within(dialog).getByText('Enter the depreciation expense account.')).toBeTruthy();
    expect(within(dialog).getByText('Enter the accumulated depreciation account.')).toBeTruthy();
    expect(within(dialog).getByText('Enter the disposal clearing account.')).toBeTruthy();
    expect(within(dialog).getByText('Enter the reason for the proposal.')).toBeTruthy();
    expect(within(dialog).getByText(/6 errors/)).toBeTruthy();
    expect(http.match((r) => r.method === 'POST')).toHaveLength(0);
    expect(await axe(screen.getByRole('dialog'))).toHaveNoViolations();
  });

  it.each(['2024-P14', '2024-P00', '24-P05', '2024-05', '2024-p05'])(
    'DEP-BR-058 the period %s is not written year, P and two digits and is refused in the dialog, nothing is sent',
    async (period) => {
      const { settle, answer, http } = await setUp();
      await answer(page([]));
      await openDialog(settle);
      await fill({ ...GOOD, period });
      await submit();
      await settle();
      expect(
        within(screen.getByRole('dialog')).getByText('Enter the period as year, P and two digits, such as 2024-P08.'),
      ).toBeTruthy();
      expect(http.match((r) => r.method === 'POST')).toHaveLength(0);
    },
  );

  it('Account mapping propose-account-refused: DEP-E01-S03 AC2 DEP-BR-059 the account the general ledger does not confirm is named on its field, from the field the service names', async () => {
    const { settle, answer, refuse } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await fill({ ...GOOD, accumulated: '122299' });
    await submit();
    await settle();
    await refuse(409, '/problems/depreciation/account-not-postable', 'Account not postable', {
      errors: [{ field: 'accumulatedDepreciationAccount', message: 'not postable' }],
    });
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText(
        'Account 122299 is not confirmed by the general ledger as a valid, postable account of LE01.',
      ),
    ).toBeTruthy();
    expect(await axe(dialog)).toHaveNoViolations();
  });

  it('DEP-E01-S03 AC2 DEP-BR-059 when the service names the account only in its detail, the field holding that account shows it', async () => {
    const { settle, answer, refuse } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await fill({ ...GOOD, expense: '681299' });
    await submit();
    await settle();
    await refuse(409, '/problems/depreciation/account-not-postable', 'Account not postable', {
      detail: 'Account 681299 is not valid for LE01.',
    });
    expect(
      within(screen.getByRole('dialog')).getByText(
        'Account 681299 is not confirmed by the general ledger as a valid, postable account of LE01.',
      ),
    ).toBeTruthy();
  });

  it('DEP-E01-S03 AC2 DEP-BR-059 when the service names no account, its title is shown in the dialog and the page', async () => {
    const { settle, answer, refuse } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await fill(GOOD);
    await submit();
    await settle();
    await refuse(409, '/problems/depreciation/account-not-postable', 'An account is not postable');
    expect(within(screen.getByRole('dialog')).getByRole('alert').textContent).toContain('An account is not postable');
    expect(screen.getAllByRole('alert', { hidden: true })).toHaveLength(2);
  });

  it('Account mapping propose-category-refused: DEP-E01-S03 AC3 DEP-BR-058 LAND with method NONE is refused on the Category field', async () => {
    const { settle, answer, refuse } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await fill({ ...GOOD, category: 'LAND' });
    await submit();
    await settle();
    await refuse(409, '/problems/depreciation/category-not-depreciated', 'Category not depreciated');
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText('LAND is not depreciated: its method is NONE, so it has no account mapping.'),
    ).toBeTruthy();
    expect(await axe(dialog)).toHaveNoViolations();
  });

  it('Account mapping propose-period-refused: DEP-E01-S03 AC4 DEP-BR-058, DEP-BR-033 a period before the earliest open period is shown on the Valid from period field', async () => {
    const { settle, answer, refuse } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await fill({ ...GOOD, period: '2024-P04' });
    await submit();
    await settle();
    await refuse(409, '/problems/depreciation/valid-from-before-open-period', 'Valid from before the open period', {
      detail: 'The earliest open period of LE01 is 2024-P05.',
    });
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Period 2024-P04 is before the earliest open period of LE01/)).toBeTruthy();
    expect(within(dialog).getByText(/is 2024-P05/)).toBeTruthy();
    expect(await axe(dialog)).toHaveNoViolations();
  });

  it('DEP-E01-S03 AC4 DEP-BR-058, DEP-BR-033 a period before the earliest open period is shown without a detail too', async () => {
    const { settle, answer, refuse } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await fill({ ...GOOD, period: '2024-P04' });
    await submit();
    await settle();
    await refuse(409, '/problems/depreciation/valid-from-before-open-period', 'Valid from before the open period');
    expect(
      within(screen.getByRole('dialog')).getByText('Period 2024-P04 is before the earliest open period of LE01.'),
    ).toBeTruthy();
  });

  it('a field the service names in a 400 is shown on that field', async () => {
    const { settle, answer, refuse } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await fill(GOOD);
    await submit();
    await settle();
    await refuse(400, '/problems/depreciation/invalid-request', 'Invalid request', {
      errors: [{ field: 'reason', message: 'is too long' }],
    });
    expect(within(screen.getByRole('dialog')).getByText('is too long')).toBeTruthy();
  });

  it('DEP-E01-S03 AC12 DEP-BR-004 a refusal of the role that names no field shows its title and keeps the dialog usable', async () => {
    const { settle, answer, refuse } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await fill(GOOD);
    await submit();
    await settle();
    await refuse(403, '/problems/depreciation/forbidden', 'You may not propose an account mapping');
    expect(within(screen.getByRole('dialog')).getByRole('alert').textContent).toContain(
      'You may not propose an account mapping',
    );
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Propose version' })).toBeTruthy();
  });
});
