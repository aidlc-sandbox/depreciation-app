import { formatCurrency, formatDate, formatNumber } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { MatSortModule, type Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';

import { DsButtonComponent } from '../button/button.component';
import { type DsStatus, DsStatusBadgeComponent } from '../status-badge/status-badge.component';

export type DsColumnType = 'text' | 'number' | 'amount' | 'date' | 'status' | 'link';

export interface DsColumn {
  key: string;
  header: string;
  type?: DsColumnType;
  sortable?: boolean;
  /** For `amount`: the key of the row's currency field. */
  currencyKey?: string;
}

export type DsRow = Readonly<Record<string, unknown>>;
export interface DsSort {
  key: string;
  direction: 'asc' | 'desc';
}
export interface DsPage {
  pageIndex: number;
  pageSize: number;
}

interface Cell {
  text: string;
  status: DsStatus | null;
}
interface ViewRow {
  source: DsRow;
  cells: Readonly<Record<string, Cell>>;
}

const PAGING_FROM = 50;

/** Design system 3.3: a collection as rows and columns. Wraps the Material table, sort header and paginator. */
@Component({
  selector: 'ds-table',
  imports: [MatTableModule, MatSortModule, MatPaginatorModule, DsButtonComponent, DsStatusBadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './table.component.css',
  templateUrl: './table.component.html',
})
export class DsTableComponent {
  private readonly locale = inject(LOCALE_ID);

  readonly caption = input.required<string>();
  readonly columns = input.required<readonly DsColumn[]>();
  readonly rows = input<readonly DsRow[]>([]);
  readonly totalItems = input<number | null>(null);
  readonly pageSize = input<25 | 50 | 100>(50);
  readonly sort = input<DsSort | null>(null);
  readonly loading = input(false, { transform: booleanAttribute });
  readonly error = input<string | null>(null);
  readonly emptyMessage = input($localize`:@@ds.table.empty:No items match`);
  readonly totals = input<DsRow | null>(null);

  readonly sortChange = output<DsSort | null>();
  readonly pageChange = output<DsPage>();
  readonly rowActivated = output<DsRow>();
  readonly retry = output<void>();

  protected readonly keys = computed(() => this.columns().map((column) => column.key));
  protected readonly numeric = computed(
    () =>
      new Set(
        this.columns()
          .filter((c) => c.type === 'number' || c.type === 'amount')
          .map((c) => c.key),
      ),
  );
  protected readonly view = computed<ViewRow[]>(() =>
    this.rows().map((row) => ({ source: row, cells: this.cellsOf(row) })),
  );
  protected readonly totalCells = computed((): Readonly<Record<string, Cell | undefined>> => {
    const totals = this.totals();
    return totals ? this.cellsOf(totals) : {};
  });
  protected readonly paged = computed(() => (this.totalItems() ?? this.rows().length) > PAGING_FROM);

  protected onSort(sort: Sort): void {
    this.sortChange.emit(sort.direction === '' ? null : { key: sort.active, direction: sort.direction });
  }

  protected onPage(page: PageEvent): void {
    this.pageChange.emit({ pageIndex: page.pageIndex, pageSize: page.pageSize });
  }

  private cellsOf(row: DsRow): Record<string, Cell> {
    const cells: Record<string, Cell> = {};
    for (const column of this.columns()) cells[column.key] = formatCell(column, row, this.locale);
    return cells;
  }
}

/** The text of one cell, formatted by its column type for the locale (design system 5.7). */
export function formatCell(column: DsColumn, row: DsRow, locale: string): Cell {
  const value = row[column.key];
  if (value === null || value === undefined || value === '') return { text: '', status: null };
  switch (column.type) {
    case 'status':
      return { text: (value as DsStatus).label, status: value as DsStatus };
    case 'number':
      return { text: formatNumber(Number(value), locale), status: null };
    case 'amount': {
      const currency = String(row[column.currencyKey ?? 'currency'] ?? '');
      return { text: formatCurrency(Number(value), locale, currency, currency), status: null };
    }
    case 'date':
      return { text: formatDate(value as string, 'shortDate', locale), status: null };
    default:
      return { text: String(value), status: null };
  }
}
