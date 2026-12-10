import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { AppComponent } from '../../../app.component';
import { LEGAL_ENTITIES } from '../../../core/legal-entities';
import { DS_APPLICATION } from '../../../design-system';
import { FiscalPeriodsPage } from './fiscal-periods.page';

type Status = 'OPEN' | 'CLOSING' | 'CLOSED';

const PATH = '/api/depreciation-service/v1/fiscal-periods';
const PROBLEM = { headers: { 'Content-Type': 'application/problem+json' } };

/** The twelve periods of 2024 as General Accounting announces them, and optional period 13. */
function year2024(statusOf: (period: number) => Status): Record<string, unknown>[] {
  const lastDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const periods: Record<string, unknown>[] = lastDays.map((last, index) => {
    const month = String(index + 1).padStart(2, '0');
    return {
      legalEntityId: 'LE01',
      fiscalYear: 2024,
      period: index + 1,
      startDate: `2024-${month}-01`,
      endDate: `2024-${month}-${last}`,
      status: statusOf(index + 1),
    };
  });
  periods.push({ legalEntityId: 'LE01', fiscalYear: 2024, period: 13, endDate: '2024-12-31', status: statusOf(13) });
  return periods;
}

// DEP-E01-S01 AC4: period 5 open, period 4 in closing, period 3 closed.
const statusOf = (period: number): Status => (period <= 3 ? 'CLOSED' : period === 4 ? 'CLOSING' : 'OPEN');

async function setUp(query = '?legalEntityId=LE01&fiscalYear=2024', entities: readonly string[] = ['LE01', 'LE03']) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'fiscal-periods', component: FiscalPeriodsPage }], withComponentInputBinding()),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: DS_APPLICATION, useValue: { title: 'Depreciation app', navigation: [] } },
      { provide: LEGAL_ENTITIES, useValue: entities },
    ],
  });
  // A pending call keeps the fixture unstable, so the page is not awaited to be stable before it is answered.
  const fixture = TestBed.createComponent(AppComponent);
  const router = TestBed.inject(Router);
  fixture.detectChanges();
  await router.navigateByUrl(`/fiscal-periods${query}`);
  fixture.detectChanges();
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  const container = fixture.nativeElement as HTMLElement;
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
  return { router, http, container, answer, settle };
}

/** The cells of every body row, read once: finding every cell by role is slow. */
function bodyRows(): string[][] {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      Array.from(row.querySelectorAll('td')).map((cell) =>
        (cell.textContent ?? '')
          .replace(/^[^\w]+/, '')
          .replace(/\s+/g, ' ')
          .trim(),
      ),
    );
}

const refusal = {
  status: 403,
  statusText: 'Forbidden',
  ...PROBLEM,
};
const forbidden = { type: 'https://errors.northwindlending.com/forbidden', title: 'Forbidden', status: 403 };

describe('FiscalPeriodsPage', () => {
  // The first test of the suite pays for compiling the component, which on a slow CI runner
  // exceeds Jest's default 5000 ms. The timeout is set in the spec, not in the Jest configuration.
  jest.setTimeout(60000);

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('Fiscal periods ready: DEP-E01-S01 AC1, AC2, AC4 DEP-BR-036, DEP-BR-038 the periods with dates and status', async () => {
    const { container, answer } = await setUp();
    const request = await answer(year2024(statusOf));
    expect(request.params.get('legalEntityId')).toBe('LE01');
    expect(request.params.get('fiscalYear')).toBe('2024');
    expect(screen.getByRole('heading', { level: 1, name: 'Fiscal periods' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Fiscal periods of LE01, fiscal year 2024' })).toBeTruthy();
    const rows = bodyRows();
    // AC1, DEP-BR-036: twelve periods with consecutive dates over the whole fiscal year.
    expect(rows).toHaveLength(13);
    expect(rows.slice(0, 12).map((r) => r[0])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
    expect(rows[0].slice(1, 3)).toEqual(['1/1/24', '1/31/24']);
    expect(rows[1].slice(1, 3)).toEqual(['2/1/24', '2/29/24']);
    expect(rows[11].slice(1, 3)).toEqual(['12/1/24', '12/31/24']);
    // AC2, DEP-BR-036: period 13 has no start date and the end date of period 12.
    expect(rows[12]).toEqual(['13', 'No start date', '12/31/24', 'Open', 'Accepted']);
    // AC4, DEP-BR-038: open, in closing (still accepts postings) and closed (accepts none).
    expect(rows[4].slice(3)).toEqual(['Open', 'Accepted']);
    expect(rows[3].slice(3)).toEqual(['In closing', 'Accepted']);
    expect(rows[2].slice(3)).toEqual(['Closed', 'Not accepted']);
    expect(screen.getByRole('status').textContent).toContain('13 fiscal periods of LE01 for fiscal year 2024.');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('DEP-E01-S01 AC3 DEP-BR-037, DEP-BR-123 period 3 runs from 2024-03-01 to 2024-03-31 and shows calendar dates without a time', async () => {
    const { answer } = await setUp();
    await answer(year2024(statusOf));
    const rows = bodyRows();
    expect(rows[2].slice(0, 3)).toEqual(['3', '3/1/24', '3/31/24']);
    expect(rows[3].slice(0, 3)).toEqual(['4', '4/1/24', '4/30/24']);
    expect(rows.flat().join(' ')).not.toMatch(/\d:\d\d/);
  });

  it('DEP-E01-S01 AC7 DEP-BR-001, DEP-BR-004 offers no control that creates or changes a period', async () => {
    const { answer } = await setUp();
    await answer(year2024(statusOf));
    expect(screen.getAllByRole('button').map((button) => button.textContent?.trim())).toEqual(['Apply filters']);
    expect(screen.queryByRole('link', { name: /new|create|edit|change/i })).toBeNull();
  });

  it('Fiscal periods loading: the filters stay and the table says Loading', async () => {
    const { container, http, answer } = await setUp();
    expect(screen.getByRole('button', { name: 'Apply filters' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Loading');
    expect(await axe(container)).toHaveNoViolations();
    await answer([]);
    expect(http.match(() => true)).toHaveLength(0);
  });

  it('Fiscal periods load-error: the problem title and a Retry action in place of the rows', async () => {
    const { container, answer } = await setUp();
    await answer(
      { type: 'about:blank', title: 'The fiscal periods could not be loaded', status: 500 },
      { status: 500, statusText: 'Server Error', ...PROBLEM },
    );
    expect(screen.getByRole('alert').textContent).toContain('The fiscal periods could not be loaded');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
    expect(screen.queryByRole('row')).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Retry calls depreciation-service#listFiscalPeriods again and shows the periods', async () => {
    const { answer, settle } = await setUp();
    await answer(
      { type: 'about:blank', title: 'Unavailable', status: 503 },
      { status: 503, statusText: 'x', ...PROBLEM },
    );
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await settle();
    expect(screen.getByRole('status').textContent).toContain('Loading');
    await answer(year2024(statusOf));
    expect(bodyRows()).toHaveLength(13);
  });

  it('Fiscal periods empty: the table names the legal entity and the year', async () => {
    const { container, answer } = await setUp('?legalEntityId=LE01&fiscalYear=2031');
    await answer([]);
    expect(screen.getByText('General Accounting has announced no fiscal periods for LE01 in 2031')).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Fiscal periods of LE01, fiscal year 2031' })).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Fiscal periods refused: DEP-E01-S01 AC8 DEP-BR-002 an alert names LE02 and no period is shown', async () => {
    const { container, answer } = await setUp('?legalEntityId=LE02&fiscalYear=2024');
    await answer(forbidden, refusal);
    expect(screen.getByRole('alert').textContent).toContain(
      'Fiscal periods of LE02 cannot be shown: you are not authorised for this legal entity.',
    );
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText(/No period of LE02 is shown/)).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Fiscal periods offers only the legal entities of the user, and the first one is chosen, DEP-BR-002', async () => {
    const { answer } = await setUp('', ['LE03', 'LE01']);
    const request = await answer([]);
    expect(request.params.get('legalEntityId')).toBe('LE03');
    expect(request.params.get('fiscalYear')).toBe(String(new Date().getFullYear()));
    const select = screen.getByRole('combobox', { name: /Legal entity/ });
    await userEvent.click(select);
    expect(screen.getAllByRole('option').map((option) => option.textContent?.trim())).toEqual(['LE03', 'LE01']);
  });

  it('Apply filters keeps the filters in the query parameters and reloads the periods', async () => {
    const { router, answer, settle } = await setUp();
    await answer(year2024(statusOf));
    const year = screen.getByRole('spinbutton', { name: /Fiscal year/ });
    await userEvent.clear(year);
    await userEvent.type(year, '2023');
    await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await settle();
    expect(router.url).toBe('/fiscal-periods?legalEntityId=LE01&fiscalYear=2023');
    const request = await answer([]);
    expect(request.params.get('fiscalYear')).toBe('2023');
  });

  it('Apply filters with a fiscal year out of range asks again and sends nothing', async () => {
    const { http, answer, settle } = await setUp();
    await answer(year2024(statusOf));
    const year = screen.getByRole('spinbutton', { name: /Fiscal year/ });
    await userEvent.clear(year);
    await userEvent.type(year, '20');
    await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await settle();
    expect(http.match(() => true)).toHaveLength(0);
    expect(screen.getByText(/Enter 1900 or more/)).toBeTruthy();
  });

  it('Fiscal periods without a legal entity for the user says so and sends nothing', async () => {
    const { container, http } = await setUp('', []);
    expect(http.match(() => true)).toHaveLength(0);
    expect(screen.getByRole('alert').textContent).toContain('No legal entity is available to you');
    expect(await axe(container)).toHaveNoViolations();
  });
});
