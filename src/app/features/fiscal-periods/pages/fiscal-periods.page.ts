import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';

import type { ProblemError } from '../../../core/problem';
import { LEGAL_ENTITIES } from '../../../core/legal-entities';
import {
  DsButtonComponent,
  DsFormFieldComponent,
  type DsColumn,
  type DsOption,
  DsPageLayoutComponent,
  type DsRow,
  DsTableComponent,
} from '../../../design-system';
import { type FiscalPeriodStatus, FiscalPeriodsClient } from '../data-access/fiscal-periods.client';

type Load =
  | { state: 'loading' }
  | { state: 'ready'; periods: FiscalPeriodStatus[] }
  | { state: 'failed'; title: string }
  | { state: 'refused' };

interface Criteria {
  legalEntityId: string;
  fiscalYear: number;
}

/** Shows the fiscal periods of a legal entity and fiscal year, read only: list with filters (design system 5.1). */
@Component({
  selector: 'depreciation-fiscal-periods',
  imports: [ReactiveFormsModule, DsPageLayoutComponent, DsFormFieldComponent, DsButtonComponent, DsTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './fiscal-periods.page.html',
})
export class FiscalPeriodsPage {
  private readonly client = inject(FiscalPeriodsClient);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly locale = inject(LOCALE_ID);
  private readonly entities = inject(LEGAL_ENTITIES);

  /** The query parameters of the route (`withComponentInputBinding`): the filters are kept in the URL. */
  readonly legalEntityId = input<string>();
  readonly fiscalYear = input<string>();

  protected readonly breadcrumbs = [
    { label: $localize`:@@fiscalPeriods.breadcrumb.root:Depreciation`, route: '/' },
    { label: $localize`:@@fiscalPeriods.breadcrumb.page:Fiscal periods`, route: '/fiscal-periods' },
  ];

  protected readonly form = new FormGroup({
    legalEntityId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    fiscalYear: new FormControl<number | null>(null, {
      validators: [Validators.required, Validators.min(1900), Validators.max(9999)],
    }),
  });

  /**
   * Assumption Q2: without a fiscal year in the route the current calendar year is chosen, since
   * neither the Design nor the Contract names a current fiscal year.
   */
  protected readonly criteria = computed<Criteria | null>(() => {
    const legalEntityId = this.legalEntityId() ?? this.entities[0];
    if (legalEntityId === undefined) return null;
    const year = Number(this.fiscalYear());
    return { legalEntityId, fiscalYear: Number.isInteger(year) && year > 0 ? year : new Date().getFullYear() };
  });

  /** The legal entities of the user; a legal entity named in the route stays offered so that its refusal is shown. */
  protected readonly options = computed<DsOption[]>(() => {
    const chosen = this.criteria()?.legalEntityId;
    const codes = chosen === undefined || this.entities.includes(chosen) ? this.entities : [...this.entities, chosen];
    return codes.map((code) => ({ value: code, label: code }));
  });

  /**
   * Assumption Q3: a `date` column of `ds-table` cannot show "No start date" for period 13, so both
   * dates are formatted here with `formatDate` (the function behind the `date` pipe) in text columns.
   */
  protected readonly columns: DsColumn[] = [
    { key: 'period', header: $localize`:@@fiscalPeriods.column.period:Period`, type: 'number' },
    { key: 'startDate', header: $localize`:@@fiscalPeriods.column.startDate:Start date`, type: 'text' },
    { key: 'endDate', header: $localize`:@@fiscalPeriods.column.endDate:End date`, type: 'text' },
    { key: 'status', header: $localize`:@@fiscalPeriods.column.status:Status`, type: 'status' },
    { key: 'postings', header: $localize`:@@fiscalPeriods.column.postings:Postings`, type: 'text' },
  ];

  private readonly attempt = signal(0);

  protected readonly load = toSignal(
    combineLatest([toObservable(this.criteria), toObservable(this.attempt)]).pipe(
      switchMap(([criteria]) =>
        criteria === null
          ? of<Load>({ state: 'ready', periods: [] })
          : this.client.listFiscalPeriods(criteria.legalEntityId, criteria.fiscalYear).pipe(
              map((periods): Load => ({ state: 'ready', periods })),
              catchError((error: ProblemError) =>
                of<Load>(
                  error.problem.status === 403 ? { state: 'refused' } : { state: 'failed', title: error.problem.title },
                ),
              ),
              startWith<Load>({ state: 'loading' }),
            ),
      ),
    ),
    { initialValue: { state: 'loading' } as Load },
  );

  protected readonly rows = computed<DsRow[]>(() => {
    const load = this.load();
    return load.state === 'ready' ? load.periods.map((period) => this.rowOf(period)) : [];
  });
  protected readonly count = computed(() => this.rows().length);
  protected readonly ready = computed(() => this.load().state === 'ready' && this.count() > 0);
  protected readonly loading = computed(() => this.load().state === 'loading');
  protected readonly refused = computed(() => this.load().state === 'refused');
  protected readonly failure = computed(() => {
    const load = this.load();
    return load.state === 'failed' ? load.title : null;
  });
  protected readonly caption = computed(
    () =>
      $localize`:@@fiscalPeriods.caption:Fiscal periods of ${this.criteria()?.legalEntityId}:legalEntity:, fiscal year ${this.criteria()?.fiscalYear}:fiscalYear:`,
  );
  protected readonly emptyMessage = computed(
    () =>
      $localize`:@@fiscalPeriods.empty:General Accounting has announced no fiscal periods for ${this.criteria()?.legalEntityId}:legalEntity: in ${this.criteria()?.fiscalYear}:fiscalYear:`,
  );
  protected readonly noLegalEntity = computed(() => this.criteria() === null);

  constructor() {
    effect(() => {
      const criteria = this.criteria();
      if (criteria) this.form.setValue(criteria, { emitEvent: false });
    });
    this.form.controls.legalEntityId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.apply());
  }

  protected apply(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const { legalEntityId, fiscalYear } = this.form.getRawValue();
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { legalEntityId, fiscalYear },
    });
  }

  protected retry(): void {
    this.attempt.update((n) => n + 1);
  }

  /** One row: dates as locale-aware calendar dates without a time (DEP-BR-123), status as the Design maps it. */
  private rowOf(period: FiscalPeriodStatus): DsRow {
    const date = (value: string | undefined): string =>
      value === undefined
        ? $localize`:@@fiscalPeriods.noStartDate:No start date`
        : formatDate(value, 'shortDate', this.locale);
    const accepted = period.status !== 'CLOSED';
    return {
      period: period.period,
      startDate: date(period.startDate),
      endDate: date(period.endDate),
      status:
        period.status === 'OPEN'
          ? { kind: 'in-progress', label: $localize`:@@fiscalPeriods.status.open:Open` }
          : period.status === 'CLOSING'
            ? { kind: 'warning', label: $localize`:@@fiscalPeriods.status.closing:In closing` }
            : { kind: 'neutral', label: $localize`:@@fiscalPeriods.status.closed:Closed` },
      postings: accepted
        ? $localize`:@@fiscalPeriods.postings.accepted:Accepted`
        : $localize`:@@fiscalPeriods.postings.notAccepted:Not accepted`,
    };
  }
}
