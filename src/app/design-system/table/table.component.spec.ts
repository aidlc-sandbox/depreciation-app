import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { type DsColumn, DsTableComponent, formatCell } from './table.component';

const COLUMNS: DsColumn[] = [
  { key: 'id', header: 'Asset', type: 'link' },
  { key: 'name', header: 'Name', sortable: true },
  { key: 'state', header: 'State', type: 'status' },
  { key: 'cost', header: 'Cost', type: 'amount', currencyKey: 'currency' },
  { key: 'units', header: 'Units', type: 'number' },
  { key: 'since', header: 'In service', type: 'date' },
];
const ROWS = [
  {
    id: 'FA-00071202',
    name: 'Forklift',
    state: { kind: 'success', label: 'Posted' },
    cost: '18240.5',
    currency: 'EUR',
    units: 1200,
    since: '2026-03-02',
  },
  { id: 'FA-00069914', name: 'Van', state: null, cost: '-246.84', currency: 'EUR', units: null, since: '' },
];

describe('ds-table', () => {
  it('formats each column by type and opens a row from its link', async () => {
    const rowActivated = jest.fn();
    const { container } = await render(
      `<ds-table caption="Assets of LE01" [columns]="columns" [rows]="rows" [totals]="totals" (rowActivated)="rowActivated($event)" />`,
      {
        imports: [DsTableComponent],
        componentProperties: {
          columns: COLUMNS,
          rows: ROWS,
          totals: { cost: '17993.66', currency: 'EUR' },
          rowActivated,
        },
      },
    );
    const table = screen.getByRole('table', { name: 'Assets of LE01' });
    expect(within(table).getByText('Posted')).toBeTruthy();
    expect(within(table).getByText('EUR18,240.50')).toBeTruthy();
    expect(within(table).getByText('-EUR246.84')).toBeTruthy();
    expect(within(table).getByText('1,200')).toBeTruthy();
    expect(within(table).getByText('3/2/26')).toBeTruthy();
    expect(within(table).getByText('EUR17,993.66')).toBeTruthy();
    expect(within(table).getByText('Cost').closest('th')?.className).toContain('ds-numeric');
    await userEvent.click(screen.getByRole('button', { name: 'FA-00069914' }));
    expect(rowActivated).toHaveBeenCalledWith(ROWS[1]);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('sorts on a sortable header and pages above 50 rows', async () => {
    const sortChange = jest.fn();
    const pageChange = jest.fn();
    const { container } = await render(
      `<ds-table caption="Assets" [columns]="columns" [rows]="rows" [totalItems]="120" [sort]="{ key: 'name', direction: 'asc' }" (sortChange)="sortChange($event)" (pageChange)="pageChange($event)" />`,
      { imports: [DsTableComponent], componentProperties: { columns: COLUMNS, rows: ROWS, sortChange, pageChange } },
    );
    await userEvent.click(screen.getByRole('button', { name: /Name/ }));
    expect(sortChange).toHaveBeenLastCalledWith({ key: 'name', direction: 'desc' });
    await userEvent.click(screen.getByRole('button', { name: /Name/ }));
    expect(sortChange).toHaveBeenLastCalledWith(null);
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(pageChange).toHaveBeenCalledWith({ pageIndex: 1, pageSize: 50 });
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows the loading state', async () => {
    const { container } = await render(`<ds-table caption="Assets" [columns]="columns" loading />`, {
      imports: [DsTableComponent],
      componentProperties: { columns: COLUMNS },
    });
    expect(screen.getByRole('status').textContent).toContain('Loading');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows the empty state', async () => {
    await render(`<ds-table caption="Assets" [columns]="columns" emptyMessage="No assets yet" />`, {
      imports: [DsTableComponent],
      componentProperties: { columns: COLUMNS },
    });
    expect(screen.getByText('No assets yet')).toBeTruthy();
  });

  it('shows the error state with a retry action', async () => {
    const retry = jest.fn();
    const { container } = await render(
      `<ds-table caption="Assets" [columns]="columns" error="Service unavailable" (retry)="retry()" />`,
      { imports: [DsTableComponent], componentProperties: { columns: COLUMNS, retry } },
    );
    const alert = screen.getByRole('alert');
    expect(within(alert).getByText('Service unavailable')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(retry).toHaveBeenCalled();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('formatCell', () => {
  it('shows text as it is, and empty values as nothing', () => {
    expect(formatCell({ key: 'a', header: 'A' }, { a: 'LE01' }, 'en-US').text).toBe('LE01');
    expect(formatCell({ key: 'a', header: 'A', type: 'amount' }, { a: '1', currency: 'JPY' }, 'en-US').text).toBe(
      'JPY1',
    );
    expect(formatCell({ key: 'a', header: 'A' }, {}, 'en-US').text).toBe('');
  });
});
