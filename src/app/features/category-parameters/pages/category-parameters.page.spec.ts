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
import { CategoryParametersPage } from './category-parameters.page';

// DEP-BR-123: times are shown in the user's local time. The test user is two hours ahead of UTC.
const LOCAL = { provide: LOCAL_TIME_ZONE, useValue: '+0200' };

const PATH = '/api/depreciation-service/v1/category-parameter-versions';
const PROBLEM = { headers: { 'Content-Type': 'application/problem+json' } };
const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

interface Row {
  versionId: string;
  categoryCode: string;
  version: number;
  versionState: 'PROPOSED' | 'APPROVED' | 'REJECTED';
  method: 'SL' | 'DB' | 'NONE';
  usefulLife?: number;
  decliningBalanceRate?: string;
  residualValuePercentage: string;
  lowValueEligible: boolean;
  validFrom: string;
  validTo?: string;
  proposedBy?: string;
  proposedAt?: string;
  decidedBy?: string;
  decidedAt?: string;
  migrated?: boolean;
}

function version(row: Partial<Row> & Pick<Row, 'versionId' | 'categoryCode' | 'version'>): Record<string, unknown> {
  return {
    legalEntityId: 'LE01',
    versionState: 'APPROVED',
    method: 'SL',
    usefulLife: 7,
    residualValuePercentage: '5',
    lowValueEligible: false,
    validFrom: '2023-01-01',
    reason: 'Review',
    proposedBy: 'a.rossi',
    proposedAt: '2023-01-01T08:00:00Z',
    ...row,
  };
}

// DEP-E01-S02 AC8: MACH 1 valid 2023-01-01 to 2024-06-30, MACH 2 from 2024-07-01 without end; DEP-7.2: LAND is NONE.
const versions = [
  version({ versionId: ID(1), categoryCode: 'MACH', version: 1, validTo: '2024-06-30' }),
  version({
    versionId: ID(2),
    categoryCode: 'MACH',
    version: 2,
    usefulLife: 8,
    validFrom: '2024-07-01',
    decidedBy: 'b.keller',
    decidedAt: '2024-05-03T09:20:00Z',
  }),
  version({
    versionId: ID(3),
    categoryCode: 'MACH',
    version: 3,
    versionState: 'PROPOSED',
    usefulLife: 9,
    validFrom: '2024-08-01',
    proposedAt: '2024-05-01T23:30:00Z',
  }),
  version({
    versionId: ID(4),
    categoryCode: 'LAND',
    version: 1,
    method: 'NONE',
    usefulLife: undefined,
    residualValuePercentage: '0',
    migrated: true,
    proposedBy: undefined,
    proposedAt: undefined,
  }),
  version({
    versionId: ID(5),
    categoryCode: 'VEHI',
    version: 1,
    method: 'DB',
    usefulLife: 5,
    decliningBalanceRate: '40',
    versionState: 'REJECTED',
    decidedBy: 'b.keller',
    decidedAt: '2024-05-03T09:20:00Z',
    rejectionReason: 'No',
  } as Partial<Row>),
];

const page = (items: unknown[], totalItems = items.length) => ({ page: 0, size: 50, totalItems, items });

type Roles = readonly string[];
const ACCOUNTANT = ['depreciation-accountant'];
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
          { path: 'category-parameters', component: CategoryParametersPage },
          { path: 'category-parameters/:versionId', component: AppComponent },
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
  await router.navigateByUrl(`/category-parameters${query}`);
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
  validFrom?: string;
  method?: 'SL' | 'DB' | 'NONE';
  life?: string;
  rate?: string;
  residual?: string;
  lowValue?: 'Yes' | 'No';
  reason?: string;
}

async function choose(name: RegExp, option: string) {
  await userEvent.click(screen.getByRole('combobox', { name }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

async function fill(values: Values) {
  const type = async (name: RegExp, text: string | undefined) => {
    if (text !== undefined && text !== '')
      await userEvent.type(within(screen.getByRole('dialog')).getByLabelText(name), text);
  };
  await type(/^Category/, values.category);
  await type(/^Valid from/, values.validFrom);
  if (values.method) await choose(/^Method/, values.method);
  await type(/^Useful life/, values.life);
  await type(/^Declining-balance rate/, values.rate);
  await type(/^Residual value/, values.residual);
  if (values.lowValue) await choose(/^Low-value eligibility/, values.lowValue);
  await type(/^Reason for the proposal/, values.reason);
}

const GOOD: Values = {
  category: 'BLDG',
  validFrom: '5/1/2024',
  method: 'SL',
  life: '33',
  residual: '10',
  lowValue: 'No',
  reason: 'Review of 2024',
};

async function openDialog(settle: () => Promise<void>) {
  await userEvent.click(screen.getByRole('button', { name: 'Propose version' }));
  await settle();
  return screen.getByRole('dialog');
}

const submit = () =>
  userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Propose version' }));

describe('CategoryParametersPage', () => {
  jest.setTimeout(60000);

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('Category parameters ready: DEP-E01-S02 AC8, AC18 DEP-BR-033 every version with validity, state and decider', async () => {
    const { container, answer } = await setUp();
    const request = await answer(page(versions));
    expect(request.params.get('legalEntityId')).toBe('LE01');
    expect(screen.getByRole('heading', { level: 1, name: 'Category parameters' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Category parameter versions of LE01' })).toBeTruthy();
    const rows = bodyRows();
    expect(rows).toHaveLength(5);
    // Category, Version, State, Method, Life, DB rate, Residual, Low value, Valid from, Valid to
    expect(rows[0].slice(0, 10)).toEqual(['MACH', '1', 'Approved', 'SL', '7', '–', '5', 'No', '1/1/23', '6/30/24']);
    // AC8: the second version starts on 2024-07-01 and has no end.
    expect(rows[1].slice(8, 14)).toEqual([
      '7/1/24',
      'No end date',
      'a.rossi',
      '1/1/23, 10:00 AM',
      'b.keller',
      '5/3/24, 11:20 AM',
    ]);
    expect(rows[2][2]).toBe('Proposed');
    expect(rows[4].slice(2, 7)).toEqual(['Rejected', 'DB', '5', '40', '5']);
    expect(screen.getByRole('status').textContent).toContain('5 versions of the category parameters of LE01.');
    expect(screen.getByRole('button', { name: 'Propose version' })).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('DEP-E01-S02 AC12 DEP-7.2 LAND shows method NONE, no useful life and no rate; a version taken over at cut-over shows "Cut-over load" and no times', async () => {
    const { answer } = await setUp();
    await answer(page(versions));
    expect(bodyRows()[3].slice(0, 8)).toEqual(['LAND', '1', 'Approved', 'NONE', '–', '–', '0', 'No']);
    expect(bodyRows()[3].slice(10, 14)).toEqual(['Cut-over load', '', '', '']);
  });

  it('DEP-E01-S02 AC17 DEP-BR-123 a version proposed at 23:30 UTC is shown as 01:30 on the next day to a user two hours ahead', async () => {
    const { answer } = await setUp();
    await answer(page(versions));
    expect(bodyRows()[2][11]).toBe('5/2/24, 1:30 AM');
  });

  it('Category parameters loading: the frame, the filters and the action stay and the table says Loading', async () => {
    const { container, answer } = await setUp();
    expect(screen.getByRole('button', { name: 'Apply filters' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Propose version' })).toBeTruthy();
    expect(screen.getByText('Loading')).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
    await answer(page([]));
  });

  it('Category parameters load-error: the problem title and a Retry that asks again', async () => {
    const { container, answer, settle } = await setUp();
    await answer(
      { type: 'about:blank', title: 'The category parameters could not be loaded', status: 500 },
      { status: 500, statusText: 'x', ...PROBLEM },
    );
    expect(screen.getByRole('alert').textContent).toContain('The category parameters could not be loaded');
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await settle();
    await answer(page(versions));
    expect(bodyRows()).toHaveLength(5);
  });

  it('Category parameters empty: the empty message, "Clear filters" and the proposal action', async () => {
    const { container, answer, router, settle } = await setUp(
      '?legalEntityId=LE01&categoryCode=BLDG&versionState=PROPOSED',
    );
    const request = await answer(page([]));
    expect(request.params.get('categoryCode')).toBe('BLDG');
    expect(request.params.get('versionState')).toBe('PROPOSED');
    expect(screen.getByText(/No version of category BLDG in state Proposed/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Propose version' })).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await settle();
    expect(router.url).toBe('/category-parameters?legalEntityId=LE01');
    const again = await answer(page(versions));
    expect(again.params.has('categoryCode')).toBe(false);
  });

  it('Category parameters read-only: DEP-E01-S02 AC16 DEP-BR-004 an auditor sees every version and no control that changes data', async () => {
    const { container, answer } = await setUp('?legalEntityId=LE01', AUDITOR);
    await answer(page(versions));
    expect(bodyRows()).toHaveLength(5);
    expect(screen.queryByRole('button', { name: 'Propose version' })).toBeNull();
    expect(screen.getAllByRole('button').map((b) => b.textContent?.trim())).not.toContain('Propose version');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('DEP-E01-S02 AC15 DEP-BR-001 a user without a role offers no proposal either', async () => {
    const { answer } = await setUp('?legalEntityId=LE01', []);
    await answer(page(versions));
    expect(screen.queryByRole('button', { name: 'Propose version' })).toBeNull();
  });

  it('Category parameters forbidden: DEP-E01-S02 AC16 DEP-BR-002 an alert names LE02 and no version is shown', async () => {
    const { container, answer } = await setUp('?legalEntityId=LE02');
    await answer(
      { type: '/problems/depreciation/forbidden', title: 'Forbidden', status: 403 },
      { status: 403, statusText: 'x', ...PROBLEM },
    );
    expect(screen.getByRole('alert').textContent).toContain(
      'Category parameters of LE02 cannot be shown: you are not authorised for this legal entity.',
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
    await userEvent.type(screen.getByRole('textbox', { name: 'Category' }), 'MACH');
    await choose(/^State/, 'Proposed');
    await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await settle();
    expect(router.url).toBe('/category-parameters?legalEntityId=LE01&categoryCode=MACH&versionState=PROPOSED');
    const request = await answer(page([versions[2]]));
    expect(request.params.get('categoryCode')).toBe('MACH');
    expect(request.params.get('versionState')).toBe('PROPOSED');
  });

  it('opening a version by its category link goes to /category-parameters/<versionId>', async () => {
    const { router, answer, settle } = await setUp();
    await answer(page(versions));
    await userEvent.click(screen.getAllByRole('button', { name: 'MACH' })[2]);
    await settle();
    expect(router.url).toBe(`/category-parameters/${ID(3)}`);
  });

  it('asks the next page of more than 50 versions from the service', async () => {
    const { answer, settle, router } = await setUp();
    await answer(page(versions, 120));
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await settle();
    expect(router.url).toBe('/category-parameters?legalEntityId=LE01&page=1');
    const request = await answer({ page: 1, size: 50, totalItems: 120, items: [] });
    expect(request.params.get('page')).toBe('1');
  });

  it('Category parameters propose-form: the dialog has the eight fields, Cancel closes without saving', async () => {
    const { answer, settle, http } = await setUp();
    await answer(page(versions));
    const dialog = await openDialog(settle);
    expect(within(dialog).getByRole('heading', { name: 'Propose category parameters' })).toBeTruthy();
    for (const label of [
      /^Category/,
      /^Valid from/,
      /^Useful life/,
      /^Declining-balance rate/,
      /^Residual value/,
      /^Reason for the proposal/,
    ]) {
      expect(within(dialog).getAllByLabelText(label).length).toBeGreaterThan(0);
    }
    expect(within(dialog).getByRole('combobox', { name: /^Method/ })).toBeTruthy();
    expect(within(dialog).getByRole('combobox', { name: /^Low-value eligibility/ })).toBeTruthy();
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

  it('Category parameters proposed: DEP-E01-S02 AC1 DEP-BR-031, DEP-BR-032 BLDG SL 33 years, residual 10 %, low value No is sent and the new version is listed as Proposed', async () => {
    const { container, answer, settle, http } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await fill(GOOD);
    await submit();
    await settle();
    const post = http.expectOne((r) => r.url === PATH && r.method === 'POST');
    expect(post.request.body).toEqual({
      legalEntityId: 'LE01',
      categoryCode: 'BLDG',
      validFrom: '2024-05-01',
      method: 'SL',
      usefulLife: 33,
      residualValuePercentage: '10',
      lowValueEligible: false,
      reason: 'Review of 2024',
    });
    post.flush(
      {
        ...version({
          versionId: ID(6),
          categoryCode: 'BLDG',
          version: 2,
          versionState: 'PROPOSED',
          validFrom: '2024-05-01',
          usefulLife: 33,
        }),
      },
      { status: 201, statusText: 'Created' },
    );
    await settle();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(
      screen
        .getAllByRole('status')
        .map((status) => status.textContent)
        .join(' '),
    ).toContain(
      'Version 2 of BLDG proposed for LE01, valid from 5/1/24. A supervisor other than you must approve or reject it.',
    );
    // The list is asked again and shows the new row.
    await answer(
      page([
        ...versions,
        version({
          versionId: ID(6),
          categoryCode: 'BLDG',
          version: 2,
          versionState: 'PROPOSED',
          validFrom: '2024-05-01',
          usefulLife: 33,
        }),
      ]),
    );
    expect(bodyRows()).toHaveLength(6);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Category parameters propose-invalid: submitting nothing keeps the dialog open, shows each message and announces the number of errors', async () => {
    const { settle, answer, http } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await submit();
    await settle();
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Enter the category.')).toBeTruthy();
    expect(within(dialog).getByText('Enter the valid from.')).toBeTruthy();
    expect(within(dialog).getByText('Enter the method.')).toBeTruthy();
    expect(within(dialog).getByText('Enter the residual value (%).')).toBeTruthy();
    expect(within(dialog).getByText('Enter the low-value eligibility.')).toBeTruthy();
    expect(within(dialog).getByText('Enter the reason for the proposal.')).toBeTruthy();
    expect(within(dialog).getByText(/6 errors/)).toBeTruthy();
    expect(http.match((r) => r.method === 'POST')).toHaveLength(0);
    expect(await axe(screen.getByRole('dialog'))).toHaveNoViolations();
  });

  describe('DEP-BR-032 values', () => {
    const base: Values = {
      category: 'VEHI',
      validFrom: '8/1/2024',
      method: 'DB',
      life: '5',
      rate: '40',
      residual: '5',
      lowValue: 'No',
      reason: 'r',
    };
    const accepted: [string, Values, Record<string, unknown>][] = [
      [
        'DEP-E01-S02 AC3 DB for VEHI with life 5, rate 40 % and residual value 5 % is accepted',
        base,
        { method: 'DB', usefulLife: 5, decliningBalanceRate: '40', residualValuePercentage: '5' },
      ],
      [
        'DEP-E01-S02 AC4 a residual value of 50 % is accepted',
        { ...base, residual: '50' },
        { residualValuePercentage: '50' },
      ],
      [
        'DEP-E01-S02 AC1 NONE needs no useful life and no rate',
        { ...base, method: 'NONE', life: '', rate: '' },
        { method: 'NONE' },
      ],
    ];
    it.each(accepted)('%s', async (_name, values, expected) => {
      const { settle, answer, http } = await setUp();
      await answer(page([]));
      await openDialog(settle);
      await fill(values);
      await submit();
      await settle();
      const post = http.expectOne((r) => r.url === PATH && r.method === 'POST');
      expect(post.request.body).toMatchObject(expected);
      post.flush(version({ versionId: ID(6), categoryCode: 'VEHI', version: 2 }), {
        status: 201,
        statusText: 'Created',
      });
      await settle();
      await answer(page([]));
    });

    const refused: [string, Values, string][] = [
      [
        'DEP-E01-S02 AC2 a useful life of 0 years',
        { ...base, life: '0' },
        'Enter a whole number of years from 1 to 50.',
      ],
      [
        'DEP-E01-S02 AC2 a useful life of 51 years',
        { ...base, life: '51' },
        'Enter a whole number of years from 1 to 50.',
      ],
      [
        'DEP-E01-S02 AC2 a useful life of 7.5 years',
        { ...base, life: '7.5' },
        'Enter a whole number of years from 1 to 50.',
      ],
      [
        'DEP-E01-S02 AC3 DB with no rate',
        { ...base, rate: '' },
        'Enter a rate greater than 0 and at most 100 for the declining-balance method.',
      ],
      [
        'DEP-E01-S02 AC3 DB with a rate of 0',
        { ...base, rate: '0' },
        'Enter a rate greater than 0 and at most 100 for the declining-balance method.',
      ],
      [
        'DEP-E01-S02 AC3 DB with a rate of 100.01',
        { ...base, rate: '100.01' },
        'Enter a rate greater than 0 and at most 100 for the declining-balance method.',
      ],
      [
        'DEP-E01-S02 AC3 DB with a rate of three decimals',
        { ...base, rate: '40.123' },
        'Enter a rate greater than 0 and at most 100 for the declining-balance method.',
      ],
      [
        'DEP-E01-S02 AC3 SL with a rate',
        { ...base, method: 'SL', rate: '40' },
        'Leave the rate empty unless the method is DB.',
      ],
      [
        'DEP-E01-S02 AC3 NONE with a rate',
        { ...base, method: 'NONE', life: '', rate: '40' },
        'Leave the rate empty unless the method is DB.',
      ],
      [
        'DEP-E01-S02 AC4 a residual value of 50.01 %',
        { ...base, residual: '50.01' },
        'Enter a residual value from 0 to 50 with up to two decimals.',
      ],
      [
        'DEP-E01-S02 AC4 a residual value of -1 %',
        { ...base, residual: '-1' },
        'Enter a residual value from 0 to 50 with up to two decimals.',
      ],
      [
        'DEP-E01-S02 AC4 a residual value of three decimals',
        { ...base, residual: '10.123' },
        'Enter a residual value from 0 to 50 with up to two decimals.',
      ],
    ];
    it.each(refused)('DEP-BR-032 is refused in the dialog, nothing is sent: %s', async (_name, values, message) => {
      const { settle, answer, http } = await setUp();
      await answer(page([]));
      await openDialog(settle);
      await fill(values);
      await submit();
      await settle();
      expect(within(screen.getByRole('dialog')).getByText(message)).toBeTruthy();
      expect(http.match((r) => r.method === 'POST')).toHaveLength(0);
    });

    it('changing the method asks the useful life and the rate again', async () => {
      const { settle, answer } = await setUp();
      await answer(page([]));
      await openDialog(settle);
      await fill({ method: 'SL', life: '5', rate: '40' });
      await submit();
      await settle();
      expect(screen.getByText('Leave the rate empty unless the method is DB.')).toBeTruthy();
      await choose(/^Method/, 'DB');
      await settle();
      expect(screen.queryByText('Leave the rate empty unless the method is DB.')).toBeNull();
    });
  });

  it('Category parameters propose-period-refused: DEP-E01-S02 AC6 DEP-BR-033 a valid-from before the earliest open period is shown on the Valid from field', async () => {
    const { settle, answer, refuse } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await fill({ ...GOOD, category: 'MACH', validFrom: '4/30/2024' });
    await submit();
    await settle();
    await refuse(409, '/problems/depreciation/valid-from-before-open-period', 'Valid from before the open period', {
      detail: 'The earliest open period of LE01 starts on 2024-05-01.',
    });
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/4\/30\/24 is before the earliest open period of LE01/)).toBeTruthy();
    expect(within(dialog).getByText(/starts on 2024-05-01/)).toBeTruthy();
    expect(await axe(screen.getByRole('dialog'))).toHaveNoViolations();
  });

  it('Category parameters propose-unknown-category: DEP-E01-S02 AC5 DEP-BR-032 an unknown category is shown on the Category field', async () => {
    const { settle, answer, refuse } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await fill({ ...GOOD, category: 'XYZ' });
    await submit();
    await settle();
    await refuse(409, '/problems/depreciation/unknown-category', 'Unknown category');
    expect(within(screen.getByRole('dialog')).getByText('XYZ is not a category of the Asset Register.')).toBeTruthy();
    expect(await axe(screen.getByRole('dialog'))).toHaveNoViolations();
  });

  it('a field the service names in a 400 is shown on that field', async () => {
    const { settle, answer, refuse } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await fill(GOOD);
    await submit();
    await settle();
    await refuse(400, '/problems/depreciation/invalid-request', 'Invalid request', {
      errors: [{ field: 'usefulLife', message: 'must be between 1 and 50' }],
    });
    expect(within(screen.getByRole('dialog')).getByText('must be between 1 and 50')).toBeTruthy();
  });

  it('a refusal that names no field shows its title in the message slot of the page and keeps the dialog', async () => {
    const { settle, answer, refuse } = await setUp();
    await answer(page(versions));
    await openDialog(settle);
    await fill(GOOD);
    await submit();
    await settle();
    await refuse(403, '/problems/depreciation/forbidden', 'You may not propose category parameters');
    // The page behind the modal dialog is hidden from assistive technology, so the dialog says it too.
    expect(within(screen.getByRole('dialog')).getByRole('alert').textContent).toContain(
      'You may not propose category parameters',
    );
    expect(screen.getAllByRole('alert', { hidden: true })).toHaveLength(2);
    // The confirm button is usable again.
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Propose version' })).toBeTruthy();
  });
});
