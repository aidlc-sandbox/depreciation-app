import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { AppComponent } from '../../../app.component';
import { CURRENT_USER } from '../../../core/current-user';
import { LEGAL_ENTITIES } from '../../../core/legal-entities';
import { LOCAL_TIME_ZONE } from '../../../core/time-zone';
import { DS_APPLICATION } from '../../../design-system';
import { AuditTrailPage } from './audit-trail.page';

// DEP-BR-123: times are shown in the user's local time. The test user is two hours ahead of UTC.
const LOCAL = { provide: LOCAL_TIME_ZONE, useValue: '+0200' };

const PATH = '/api/depreciation-service/v1/audit-records';
const PROBLEM = { headers: { 'Content-Type': 'application/problem+json' } };
const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

function record(row: Record<string, unknown>): Record<string, unknown> {
  return {
    recordId: ID(9),
    legalEntityId: 'LE01',
    correlationId: 'c-1',
    objectType: 'CATEGORY_PARAMETERS',
    ...row,
  };
}

// DEP-E01-S04 AC1: a category parameters version proposed by A and approved by B, an account mapping
// version proposed by A and rejected by B with a reason; latest first.
const records = [
  record({
    recordId: ID(1),
    recordedAt: '2024-05-03T09:20:00Z',
    userId: 'b.keller',
    function: 'rejectAccountMapping',
    objectType: 'ACCOUNT_MAPPING',
    objectId: ID(5),
    before: { state: 'PROPOSED' },
    after: { state: 'REJECTED', reason: 'Wrong account' },
  }),
  record({
    recordId: ID(2),
    recordedAt: '2024-05-03T07:42:00Z',
    userId: 'b.keller',
    function: 'approveCategoryParameters',
    objectId: ID(3),
    before: { state: 'PROPOSED' },
    after: { state: 'APPROVED' },
  }),
  record({
    recordId: ID(3),
    recordedAt: '2024-05-02T08:05:00Z',
    userId: 'a.rossi',
    function: 'proposeAccountMapping',
    objectType: 'ACCOUNT_MAPPING',
    objectId: ID(5),
    after: { state: 'PROPOSED', categoryCode: 'VEHI' },
  }),
  record({
    recordId: ID(4),
    recordedAt: '2024-05-01T23:30:00Z',
    userId: 'a.rossi',
    function: 'proposeCategoryParameters',
    objectId: ID(3),
    after: { state: 'PROPOSED', usefulLife: 8 },
  }),
  record({
    recordId: ID(6),
    recordedAt: '2024-05-01T07:00:00Z',
    noticeId: ID(7),
    function: 'processNotice',
    objectType: 'NOTICE',
    objectId: ID(7),
  }),
];

const page = (items: unknown[], totalItems = items.length) => ({ page: 0, size: 50, totalItems, items });

type Roles = readonly string[];

async function setUp(
  query = '?legalEntityId=LE01',
  roles: Roles = ['depreciation-auditor'],
  entities: readonly string[] = ['LE01', 'LE03'],
) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'audit-trail', component: AuditTrailPage }], withComponentInputBinding()),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: DS_APPLICATION, useValue: { title: 'Depreciation app', navigation: [] } },
      { provide: LEGAL_ENTITIES, useValue: entities },
      { provide: CURRENT_USER, useValue: { id: 'x.user', roles } },
      LOCAL,
    ],
  });
  const fixture = TestBed.createComponent(AppComponent);
  const router = TestBed.inject(Router);
  fixture.detectChanges();
  await router.navigateByUrl(`/audit-trail${query}`);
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
    const request = http.expectOne((r) => r.url === PATH);
    request.flush(body, options);
    await settle();
    return request.request;
  };
  return { fixture, router, http, answer, settle, container: fixture.nativeElement as HTMLElement };
}

function bodyRows(): string[][] {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      Array.from(row.querySelectorAll('td')).map((cell) => (cell.textContent ?? '').replace(/\s+/g, ' ').trim()),
    );
}

async function choose(name: RegExp, option: string) {
  await userEvent.click(screen.getByRole('combobox', { name }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

describe('AuditTrailPage', () => {
  jest.setTimeout(60000);

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('Audit trail ready: DEP-E01-S04 AC1 DEP-BR-118, DEP-UF-12 each change with object, before and after, user, function and time, latest first', async () => {
    const { container, answer } = await setUp();
    const request = await answer(page(records));
    expect(request.params.get('legalEntityId')).toBe('LE01');
    expect(screen.getByRole('heading', { level: 1, name: 'Audit trail' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Audit records of LE01, latest first' })).toBeTruthy();
    const rows = bodyRows();
    expect(rows).toHaveLength(5);
    // Time, Object type, Object, User, Function, Before, After; latest first, as the service answers.
    expect(rows[0]).toEqual([
      '5/3/24, 11:20 AM',
      'Account mapping',
      ID(5),
      'b.keller',
      'rejectAccountMapping',
      'State PROPOSED',
      'State REJECTED; reason: Wrong account',
    ]);
    expect(rows[1]).toEqual([
      '5/3/24, 9:42 AM',
      'Category parameters',
      ID(3),
      'b.keller',
      'approveCategoryParameters',
      'State PROPOSED',
      'State APPROVED',
    ]);
    expect(rows[2].slice(3, 7)).toEqual([
      'a.rossi',
      'proposeAccountMapping',
      '–',
      'State PROPOSED; categoryCode: VEHI',
    ]);
    expect(rows[3].slice(5, 7)).toEqual(['–', 'State PROPOSED; usefulLife: 8']);
    expect(screen.getByRole('status').textContent).toContain('5 audit records of LE01, latest first.');
    expect(screen.getByText(/shown in your local time \(UTC\+02:00\)/)).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('DEP-BR-118 a change made by a notice shows the notice where the user would be', async () => {
    const { answer } = await setUp();
    await answer(page(records));
    expect(bodyRows()[4].slice(1, 5)).toEqual(['Notice', ID(7), `Notice ${ID(7)}`, 'processNotice']);
  });

  it('DEP-E01-S04 AC8 DEP-BR-123 a record made at 23:30 UTC is shown as 01:30 on the next day to a user two hours ahead', async () => {
    const { answer } = await setUp();
    await answer(page(records));
    expect(bodyRows()[3][0]).toBe('5/2/24, 1:30 AM');
  });

  it('DEP-E01-S04 AC2 DEP-BR-118 filtering by object type and object asks the service for that object only', async () => {
    const { router, answer, settle } = await setUp();
    await answer(page(records));
    await choose(/^Object type/, 'Category parameters');
    await userEvent.type(screen.getByRole('textbox', { name: 'Object' }), ID(3));
    await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await settle();
    expect(router.url).toBe(`/audit-trail?legalEntityId=LE01&objectType=CATEGORY_PARAMETERS&objectId=${ID(3)}`);
    const request = await answer(page([records[1], records[3]]));
    expect(request.params.get('objectType')).toBe('CATEGORY_PARAMETERS');
    expect(request.params.get('objectId')).toBe(ID(3));
    expect(bodyRows()).toHaveLength(2);
  });

  it('Audit trail filtered: DEP-E01-S04 AC3 DEP-BR-118 user, function and time range combined list only the matching record, with "Clear filters"', async () => {
    const { router, container, answer, settle } = await setUp();
    await answer(page(records));
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
    await userEvent.type(screen.getByRole('textbox', { name: 'User' }), 'b.keller');
    await userEvent.type(screen.getByRole('textbox', { name: 'Function' }), 'approveCategoryParameters');
    await userEvent.type(screen.getByRole('textbox', { name: 'From date' }), '5/1/2024');
    await userEvent.type(screen.getByRole('textbox', { name: 'To date' }), '5/31/2024');
    await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await settle();
    expect(router.url).toBe(
      '/audit-trail?legalEntityId=LE01&userId=b.keller&function=approveCategoryParameters&from=2024-05-01&to=2024-05-31',
    );
    const request = await answer(page([records[1]]));
    expect(request.params.get('userId')).toBe('b.keller');
    expect(request.params.get('function')).toBe('approveCategoryParameters');
    expect(bodyRows()).toHaveLength(1);
    expect(screen.getByRole('status').textContent).toContain('1 audit record of LE01 matches all the filters.');
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'User' }) as HTMLInputElement).value).toBe('b.keller');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('DEP-E01-S04 AC8 DEP-BR-123 a time filter is understood in the local time of the user, two hours ahead of UTC', async () => {
    const { answer } = await setUp('?legalEntityId=LE01&from=2024-05-02&to=2024-05-03');
    const request = await answer(page(records));
    expect(request.params.get('from')).toBe('2024-05-01T22:00:00.000Z');
    expect(request.params.get('to')).toBe('2024-05-03T21:59:59.999Z');
    expect((screen.getByRole('textbox', { name: 'From date' }) as HTMLInputElement).value).toBe('5/2/2024');
  });

  it('Audit trail loading: the filters stay and the table says Loading', async () => {
    const { http, container } = await setUp();
    expect(screen.getByRole('button', { name: 'Apply filters' })).toBeTruthy();
    expect(screen.getByText(/Loading/)).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
    http.expectOne((r) => r.url === PATH);
  });

  it('Audit trail load-error: the problem title and a Retry that asks again', async () => {
    const { container, answer, settle, http } = await setUp();
    await answer(
      {
        type: 'https://errors.northwindlending.com/unavailable',
        title: 'The audit trail could not be loaded',
        status: 503,
      },
      { status: 503, statusText: 'Unavailable', ...PROBLEM },
    );
    expect(screen.getByText('The audit trail could not be loaded')).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await settle();
    http.expectOne((r) => r.url === PATH).flush(page(records));
    await settle();
    expect(bodyRows()).toHaveLength(5);
  });

  it('Audit trail empty: the empty message and "Clear filters" that lists every record again', async () => {
    const { router, container, answer, settle } = await setUp('?legalEntityId=LE01&objectType=NOTICE');
    await answer(page([]));
    expect(
      screen.getByText('No audit record of LE01 matches the filters. Clear the filters to see every record.'),
    ).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await settle();
    expect(router.url).toBe('/audit-trail?legalEntityId=LE01');
    const request = await answer(page(records));
    expect(request.params.has('objectType')).toBe(false);
  });

  it('without a filter and without a record says that none exists yet', async () => {
    const { answer } = await setUp();
    await answer(page([]));
    expect(screen.getByText('No audit record of LE01 exists yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
  });

  it('Audit trail forbidden: DEP-E01-S04 AC7 DEP-BR-002 an alert names LE02 and no record is shown', async () => {
    const { container, answer } = await setUp('?legalEntityId=LE02');
    await answer(
      { type: 'https://errors.northwindlending.com/forbidden', title: 'Forbidden', status: 403 },
      { status: 403, statusText: 'Forbidden', ...PROBLEM },
    );
    expect(screen.getByRole('alert').textContent).toContain(
      'The audit trail of LE02 cannot be shown: you are not authorised for this legal entity.',
    );
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText(/No record of LE02 is shown/)).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('DEP-E01-S04 AC7 DEP-BR-002 offers only the legal entities of the user and chooses the first', async () => {
    const { answer } = await setUp('');
    const request = await answer(page(records));
    expect(request.params.get('legalEntityId')).toBe('LE01');
    await userEvent.click(screen.getByRole('combobox', { name: /^Legal entity/ }));
    expect(screen.getAllByRole('option').map((option) => option.textContent?.trim())).toEqual(['LE01', 'LE03']);
  });

  it('changing the legal entity asks the service for that legal entity', async () => {
    const { router, answer, settle } = await setUp();
    await answer(page(records));
    await choose(/^Legal entity/, 'LE03');
    await settle();
    expect(router.url).toBe('/audit-trail?legalEntityId=LE03');
    const request = await answer(page([]));
    expect(request.params.get('legalEntityId')).toBe('LE03');
  });

  it('without a legal entity for the user says so and sends nothing', async () => {
    await setUp('', ['depreciation-auditor'], []);
    expect(screen.getByRole('alert').textContent).toContain('No legal entity is available to you');
  });

  it('asks the next page of more than 50 records from the service', async () => {
    const { answer, settle, router } = await setUp();
    await answer(page(records, 120));
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await settle();
    expect(router.url).toBe('/audit-trail?legalEntityId=LE01&page=1');
    const request = await answer({ page: 1, size: 50, totalItems: 120, items: [] });
    expect(request.params.get('page')).toBe('1');
  });

  describe.each([
    ['accountant', 'depreciation-accountant'],
    ['supervisor', 'depreciation-supervisor'],
    ['auditor', 'depreciation-auditor'],
  ])('the %s', (_name, role) => {
    it(`DEP-E01-S04 AC4, AC6 DEP-BR-001, DEP-BR-004, DEP-BR-118 reads the audit trail and has no control that changes or deletes a record`, async () => {
      const { answer } = await setUp('?legalEntityId=LE01', [role]);
      await answer(page(records));
      expect(bodyRows()).toHaveLength(5);
      // Only the two calendar toggles of the date filters and "Apply filters": nothing writes.
      expect(
        screen.getAllByRole('button').map((button) => button.getAttribute('aria-label') ?? button.textContent?.trim()),
      ).toEqual(['Open calendar', 'Open calendar', 'Apply filters']);
      expect(screen.queryByRole('button', { name: /delete|change|edit|remove/i })).toBeNull();
    });
  });
});
