import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, LOCALE_ID, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';

import { LEGAL_ENTITIES } from '../../../core/legal-entities';
import type { ProblemError } from '../../../core/problem';
import { LOCAL_TIME_ZONE } from '../../../core/time-zone';
import {
  DsButtonComponent,
  type DsColumn,
  DsFormFieldComponent,
  type DsOption,
  type DsPage,
  DsPageLayoutComponent,
  type DsRow,
  DsTableComponent,
} from '../../../design-system';
import { localOffset, localTime } from '../../../shared/version-display';
import { type AuditObjectType, type AuditRecord, AuditTrailClient } from '../data-access/audit-trail.client';
import { endOfLocalDay, startOfLocalDay } from '../local-day';

type Load =
  | { state: 'loading' }
  | { state: 'ready'; records: AuditRecord[]; total: number }
  | { state: 'failed'; title: string }
  | { state: 'refused' };

interface Criteria {
  legalEntityId: string;
  objectType: AuditObjectType | '';
  objectId: string;
  userId: string;
  function: string;
  /** A calendar day of the user's local time, `yyyy-MM-dd`, or empty. */
  from: string;
  to: string;
  page: number;
  size: 25 | 50 | 100;
}

const OBJECT_TYPES: readonly AuditObjectType[] = [
  'PROFILE',
  'CATEGORY_PARAMETERS',
  'ACCOUNT_MAPPING',
  'CHANGE_IN_ESTIMATE',
  'RUN',
  'NOTICE',
  'PROJECTION',
  'EXPORT',
];

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A `yyyy-MM-dd` day as the date the date field holds, or null. */
function toDate(day: string): Date | null {
  if (!DAY.test(day)) return null;
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
}

/** The date a date field holds as the `yyyy-MM-dd` day of the query, or empty. */
function toDay(value: Date | null): string {
  return value instanceof Date && !Number.isNaN(value.getTime()) ? formatDate(value, 'yyyy-MM-dd', 'en-US') : '';
}

/** Shows the audit trail of a legal entity, read only: list with filters (design system 5.1). */
@Component({
  selector: 'depreciation-audit-trail',
  imports: [ReactiveFormsModule, DsPageLayoutComponent, DsFormFieldComponent, DsButtonComponent, DsTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './audit-trail.page.html',
})
export class AuditTrailPage {
  private readonly client = inject(AuditTrailClient);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly locale = inject(LOCALE_ID);
  private readonly zone = inject(LOCAL_TIME_ZONE);
  private readonly entities = inject(LEGAL_ENTITIES);

  /** The query parameters of the route (`withComponentInputBinding`): the filters are kept in the URL. */
  readonly legalEntityId = input<string>();
  readonly objectType = input<string>();
  readonly objectId = input<string>();
  readonly userId = input<string>();
  readonly function = input<string>();
  readonly from = input<string>();
  readonly to = input<string>();
  readonly page = input<string>();
  readonly size = input<string>();

  protected readonly breadcrumbs = [
    { label: $localize`:@@auditTrail.breadcrumb.root:Depreciation`, route: '/' },
    { label: $localize`:@@auditTrail.breadcrumb.page:Audit trail`, route: '/audit-trail' },
  ];

  protected readonly filterForm = new FormGroup({
    legalEntityId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    objectType: new FormControl('', { nonNullable: true }),
    objectId: new FormControl('', { nonNullable: true }),
    userId: new FormControl('', { nonNullable: true }),
    function: new FormControl('', { nonNullable: true }),
    from: new FormControl<Date | null>(null),
    to: new FormControl<Date | null>(null),
  });

  private readonly objectTypeLabels: Readonly<Record<AuditObjectType, string>> = {
    PROFILE: $localize`:@@auditTrail.objectType.profile:Profile`,
    CATEGORY_PARAMETERS: $localize`:@@auditTrail.objectType.categoryParameters:Category parameters`,
    ACCOUNT_MAPPING: $localize`:@@auditTrail.objectType.accountMapping:Account mapping`,
    CHANGE_IN_ESTIMATE: $localize`:@@auditTrail.objectType.changeInEstimate:Change in estimate`,
    RUN: $localize`:@@auditTrail.objectType.run:Run`,
    NOTICE: $localize`:@@auditTrail.objectType.notice:Notice`,
    PROJECTION: $localize`:@@auditTrail.objectType.projection:Projection`,
    EXPORT: $localize`:@@auditTrail.objectType.export:Export`,
  };

  protected readonly objectTypeOptions: DsOption[] = [
    { value: '', label: $localize`:@@auditTrail.objectType.all:All objects` },
    ...OBJECT_TYPES.map((type) => ({ value: type, label: this.objectTypeLabels[type] })),
  ];

  /**
   * As the Design's Q1 decides: no operation lists the legal entities of a user, so the choice offers the
   * legal entities of the user's token and the first one is chosen when the route names none.
   */
  protected readonly criteria = computed<Criteria | null>(() => {
    const legalEntityId = this.legalEntityId() ?? this.entities[0];
    if (legalEntityId === undefined) return null;
    const type = this.objectType();
    const page = Number(this.page());
    const size = Number(this.size());
    const day = (value: string | undefined) => (value !== undefined && DAY.test(value) ? value : '');
    return {
      legalEntityId,
      objectType: OBJECT_TYPES.find((known) => known === type) ?? '',
      objectId: this.objectId() ?? '',
      userId: this.userId() ?? '',
      function: this.function() ?? '',
      from: day(this.from()),
      to: day(this.to()),
      page: Number.isInteger(page) && page > 0 ? page : 0,
      size: size === 25 || size === 100 ? size : 50,
    };
  });

  /** The legal entities of the user; a legal entity named in the route stays offered so that its refusal is shown. */
  protected readonly options = computed<DsOption[]>(() => {
    const chosen = this.criteria()?.legalEntityId;
    const codes = chosen === undefined || this.entities.includes(chosen) ? this.entities : [...this.entities, chosen];
    return codes.map((code) => ({ value: code, label: code }));
  });

  protected readonly columns: DsColumn[] = [
    { key: 'time', header: $localize`:@@auditTrail.column.time:Time`, type: 'text' },
    { key: 'objectType', header: $localize`:@@auditTrail.column.objectType:Object type`, type: 'text' },
    { key: 'objectId', header: $localize`:@@auditTrail.column.object:Object`, type: 'text' },
    { key: 'user', header: $localize`:@@auditTrail.column.user:User`, type: 'text' },
    { key: 'function', header: $localize`:@@auditTrail.column.function:Function`, type: 'text' },
    { key: 'before', header: $localize`:@@auditTrail.column.before:Before`, type: 'text' },
    { key: 'after', header: $localize`:@@auditTrail.column.after:After`, type: 'text' },
  ];

  private readonly attempt = signal(0);

  protected readonly load = toSignal(
    combineLatest([toObservable(this.criteria), toObservable(this.attempt)]).pipe(
      switchMap(([criteria]) =>
        criteria === null
          ? of<Load>({ state: 'ready', records: [], total: 0 })
          : this.client
              .listAuditRecords({
                legalEntityId: criteria.legalEntityId,
                objectType: criteria.objectType === '' ? undefined : criteria.objectType,
                objectId: criteria.objectId,
                userId: criteria.userId,
                function: criteria.function,
                from: criteria.from === '' ? undefined : startOfLocalDay(criteria.from, this.zone),
                to: criteria.to === '' ? undefined : endOfLocalDay(criteria.to, this.zone),
                page: criteria.page,
                size: criteria.size,
              })
              .pipe(
                map((found): Load => ({ state: 'ready', records: found.items, total: found.totalItems })),
                catchError((error: ProblemError) =>
                  of<Load>(
                    error.problem.status === 403
                      ? { state: 'refused' }
                      : { state: 'failed', title: error.problem.title },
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
    return load.state === 'ready' ? load.records.map((record) => this.rowOf(record)) : [];
  });
  protected readonly count = computed(() => this.rows().length);
  protected readonly total = computed(() => {
    const load = this.load();
    return load.state === 'ready' ? load.total : 0;
  });
  protected readonly ready = computed(() => this.load().state === 'ready' && this.count() > 0);
  protected readonly loading = computed(() => this.load().state === 'loading');
  protected readonly refused = computed(() => this.load().state === 'refused');
  protected readonly failure = computed(() => {
    const load = this.load();
    return load.state === 'failed' ? load.title : null;
  });
  protected readonly noLegalEntity = computed(() => this.criteria() === null);
  /** Any filter beyond the legal entity is set. */
  protected readonly filtered = computed(() => {
    const criteria = this.criteria();
    return (
      criteria !== null &&
      (criteria.objectType !== '' ||
        criteria.objectId !== '' ||
        criteria.userId !== '' ||
        criteria.function !== '' ||
        criteria.from !== '' ||
        criteria.to !== '')
    );
  });
  protected readonly showClear = computed(() => this.load().state === 'ready' && this.filtered());
  protected readonly caption = computed(
    () =>
      $localize`:@@auditTrail.caption:Audit records of ${this.criteria()?.legalEntityId}:legalEntity:, latest first`,
  );
  /**
   * Assumption Q3: the Design words the empty state only for a filtered trail, so a legal entity with no
   * record at all and no filter says that none exists yet, as the other list screens do.
   */
  protected readonly emptyMessage = computed(() =>
    this.filtered()
      ? $localize`:@@auditTrail.empty.filtered:No audit record of ${this.criteria()?.legalEntityId}:legalEntity: matches the filters. Clear the filters to see every record.`
      : $localize`:@@auditTrail.empty.none:No audit record of ${this.criteria()?.legalEntityId}:legalEntity: exists yet.`,
  );
  /** The offset of the user's local time, such as `UTC+02:00`, named next to the times (DEP-BR-123). */
  protected readonly offset = localOffset(new Date().toISOString(), this.locale, this.zone);

  constructor() {
    this.filterForm.controls.legalEntityId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.apply());
    toObservable(this.criteria)
      .pipe(takeUntilDestroyed())
      .subscribe((criteria) => {
        if (criteria) {
          this.filterForm.setValue(
            {
              legalEntityId: criteria.legalEntityId,
              objectType: criteria.objectType,
              objectId: criteria.objectId,
              userId: criteria.userId,
              function: criteria.function,
              from: toDate(criteria.from),
              to: toDate(criteria.to),
            },
            { emitEvent: false },
          );
        }
      });
  }

  protected apply(): void {
    this.navigate(this.filterForm.getRawValue());
  }

  protected clear(): void {
    const { legalEntityId } = this.filterForm.getRawValue();
    this.navigate({ legalEntityId, objectType: '', objectId: '', userId: '', function: '', from: null, to: null });
  }

  protected retry(): void {
    this.attempt.update((n) => n + 1);
  }

  /** The page and its size are kept in the query parameters like the filters. */
  protected changePage(page: DsPage): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: page.pageIndex || null, size: page.pageSize === 50 ? null : page.pageSize },
      queryParamsHandling: 'merge',
    });
  }

  private navigate(values: ReturnType<typeof this.filterForm.getRawValue>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        legalEntityId: values.legalEntityId,
        objectType: values.objectType || null,
        objectId: values.objectId.trim() || null,
        userId: values.userId.trim() || null,
        function: values.function.trim() || null,
        from: toDay(values.from) || null,
        to: toDay(values.to) || null,
        page: null,
      },
      queryParamsHandling: 'merge',
    });
  }

  /** One row: the time in the user's local time (DEP-BR-123), the user as an identifier or the notice that caused it. */
  private rowOf(record: AuditRecord): DsRow {
    return {
      time: localTime(record.recordedAt, this.locale, this.zone),
      objectType: this.objectTypeLabels[record.objectType],
      objectId: record.objectId,
      // Assumption Q2: a record caused by a notice has no user, so the User column names the notice by its identifier.
      user:
        record.userId ??
        (record.noticeId === undefined ? '' : $localize`:@@auditTrail.notice:Notice ${record.noticeId}:notice:`),
      function: record.function,
      before: this.values(record.before),
      after: this.values(record.after),
    };
  }

  /**
   * Assumption Q1: the Contract leaves the before and after values as free objects, so each is one line
   * of text: the state first, then the other fields as `name: value`, and "–" when there is no value
   * (a proposal has no before value).
   */
  private values(value: Record<string, unknown> | undefined): string {
    if (value === undefined || Object.keys(value).length === 0) return '–';
    const text = (entry: unknown): string =>
      typeof entry === 'object' && entry !== null ? JSON.stringify(entry) : String(entry);
    const { state, ...others } = value;
    const parts = Object.entries(others).map(([name, entry]) => `${name}: ${text(entry)}`);
    return (state === undefined ? parts : [$localize`:@@auditTrail.state:State ${text(state)}:state:`, ...parts]).join(
      '; ',
    );
  }
}
