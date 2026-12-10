import { formatDate, formatNumber } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  type TemplateRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  type AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  type ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';

import { CURRENT_USER } from '../../../core/current-user';
import { LEGAL_ENTITIES } from '../../../core/legal-entities';
import type { ProblemError } from '../../../core/problem';
import { LOCAL_TIME_ZONE } from '../../../core/time-zone';
import {
  DsButtonComponent,
  type DsColumn,
  DsDialogRef,
  DsDialogService,
  DsFormFieldComponent,
  type DsOption,
  DsPageLayoutComponent,
  type DsPage,
  type DsRow,
  DsTableComponent,
} from '../../../design-system';
import { calendarDate, localTime, proposerOf, stateStatus } from '../components/version-display';
import {
  type CategoryParametersVersion,
  CategoryParametersClient,
  type VersionState,
} from '../data-access/category-parameters.client';

type Load =
  | { state: 'loading' }
  | { state: 'ready'; versions: CategoryParametersVersion[]; total: number }
  | { state: 'failed'; title: string }
  | { state: 'refused' };

interface Criteria {
  legalEntityId: string;
  categoryCode: string;
  versionState: VersionState | '';
  page: number;
  size: 25 | 50 | 100;
}

type Method = 'SL' | 'DB' | 'NONE';

const PERCENTAGE = /^\d{1,3}(\.\d{1,2})?$/;

/**
 * The value of a number field: `ds-form-field` sets the input type by a binding, so the control may hold the
 * text typed or a number. An empty field is `null`, a text that is no number is `NaN`.
 */
function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  return Number(value);
}

/** DEP-BR-032: a useful life of 1 to 50 whole years for SL and DB. */
function usefulLifeRule(control: AbstractControl): ValidationErrors | null {
  const method = control.parent?.get('method')?.value as Method | null | undefined;
  if (method !== 'SL' && method !== 'DB') return null;
  const value = toNumber(control.value);
  return value !== null && Number.isInteger(value) && value >= 1 && value <= 50
    ? null
    : { usefulLife: $localize`:@@categoryParameters.error.usefulLife:Enter a whole number of years from 1 to 50.` };
}

/** DEP-BR-032: a rate above 0 and at most 100 with two decimals for DB, and no rate for SL and NONE. */
function rateRule(control: AbstractControl): ValidationErrors | null {
  const method = control.parent?.get('method')?.value as Method | null | undefined;
  const value = toNumber(control.value);
  if (method === 'DB') {
    return value !== null && value > 0 && value <= 100 && PERCENTAGE.test(String(control.value))
      ? null
      : {
          rate: $localize`:@@categoryParameters.error.rate:Enter a rate greater than 0 and at most 100 for the declining-balance method.`,
        };
  }
  return method !== undefined && method !== null && value !== null
    ? { rate: $localize`:@@categoryParameters.error.rateNotDb:Leave the rate empty unless the method is DB.` }
    : null;
}

/** DEP-BR-032: a residual value from 0 to 50 % with up to two decimals. */
function residualRule(control: AbstractControl): ValidationErrors | null {
  const value = toNumber(control.value);
  if (value === null) return null;
  return value >= 0 && value <= 50 && PERCENTAGE.test(String(control.value))
    ? null
    : {
        residual: $localize`:@@categoryParameters.error.residual:Enter a residual value from 0 to 50 with up to two decimals.`,
      };
}

/** Lists the versions of the category parameters of a legal entity and proposes a new one: list with filters (5.1) and a form dialog (5.3). */
@Component({
  selector: 'depreciation-category-parameters',
  imports: [ReactiveFormsModule, DsPageLayoutComponent, DsFormFieldComponent, DsButtonComponent, DsTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './category-parameters.page.html',
})
export class CategoryParametersPage {
  private readonly client = inject(CategoryParametersClient);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly locale = inject(LOCALE_ID);
  private readonly zone = inject(LOCAL_TIME_ZONE);
  private readonly entities = inject(LEGAL_ENTITIES);
  private readonly user = inject(CURRENT_USER);
  private readonly dialogs = inject(DsDialogService);
  private readonly destroyRef = inject(DestroyRef);

  /** The query parameters of the route (`withComponentInputBinding`): the filters are kept in the URL. */
  readonly legalEntityId = input<string>();
  readonly categoryCode = input<string>();
  readonly versionState = input<string>();
  readonly page = input<string>();
  readonly size = input<string>();

  private readonly proposalFields = viewChild.required<TemplateRef<unknown>>('proposalFields');

  protected readonly breadcrumbs = [
    { label: $localize`:@@categoryParameters.breadcrumb.root:Depreciation`, route: '/' },
    { label: $localize`:@@categoryParameters.breadcrumb.page:Category parameters`, route: '/category-parameters' },
  ];

  /** DEP-BR-001, DEP-BR-004: the accountant and the supervisor propose, the auditor only reads. */
  protected readonly canPropose = computed(
    () => this.user.roles.includes('depreciation-accountant') || this.user.roles.includes('depreciation-supervisor'),
  );

  protected readonly filterForm = new FormGroup({
    legalEntityId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    categoryCode: new FormControl('', { nonNullable: true }),
    versionState: new FormControl('', { nonNullable: true }),
  });

  protected readonly stateOptions: DsOption[] = [
    { value: '', label: $localize`:@@categoryParameters.state.all:All states` },
    { value: 'PROPOSED', label: $localize`:@@categoryParameters.state.proposed:Proposed` },
    { value: 'APPROVED', label: $localize`:@@categoryParameters.state.approved:Approved` },
    { value: 'REJECTED', label: $localize`:@@categoryParameters.state.rejected:Rejected` },
  ];

  /**
   * As the Design's Q1 decides: no operation lists the legal entities of a user, so the choice offers the
   * legal entities of the user's token and the first one is chosen when the route names none.
   */
  protected readonly criteria = computed<Criteria | null>(() => {
    const legalEntityId = this.legalEntityId() ?? this.entities[0];
    if (legalEntityId === undefined) return null;
    const state = this.versionState();
    const page = Number(this.page());
    const size = Number(this.size());
    return {
      legalEntityId,
      categoryCode: this.categoryCode() ?? '',
      versionState: state === 'PROPOSED' || state === 'APPROVED' || state === 'REJECTED' ? state : '',
      page: Number.isInteger(page) && page > 0 ? page : 0,
      size: size === 25 || size === 100 ? size : 50,
    };
  });

  protected readonly options = computed<DsOption[]>(() => {
    const chosen = this.criteria()?.legalEntityId;
    const codes = chosen === undefined || this.entities.includes(chosen) ? this.entities : [...this.entities, chosen];
    return codes.map((code) => ({ value: code, label: code }));
  });

  /**
   * Assumption Q2: `ds-table` formats a `number` column with the locale but cannot show "–" for a value
   * a version does not have (LAND has no useful life and no rate, DEP-7.2), so the figures are formatted
   * here with `formatNumber` (the function behind the `number` pipe) in text columns.
   *
   * Assumption Q4: the Contract's list has no sort parameter, so no column is sortable and the order is
   * the service's; the Design's "sorting server side above 50 rows" cannot be offered.
   */
  protected readonly columns: DsColumn[] = [
    { key: 'categoryCode', header: $localize`:@@categoryParameters.column.category:Category`, type: 'link' },
    { key: 'version', header: $localize`:@@categoryParameters.column.version:Version`, type: 'number' },
    { key: 'state', header: $localize`:@@categoryParameters.column.state:State`, type: 'status' },
    { key: 'method', header: $localize`:@@categoryParameters.column.method:Method`, type: 'text' },
    { key: 'usefulLife', header: $localize`:@@categoryParameters.column.life:Life (years)`, type: 'text' },
    { key: 'rate', header: $localize`:@@categoryParameters.column.rate:DB rate (%)`, type: 'text' },
    { key: 'residual', header: $localize`:@@categoryParameters.column.residual:Residual (%)`, type: 'text' },
    { key: 'lowValue', header: $localize`:@@categoryParameters.column.lowValue:Low value`, type: 'text' },
    { key: 'validFrom', header: $localize`:@@categoryParameters.column.validFrom:Valid from`, type: 'text' },
    { key: 'validTo', header: $localize`:@@categoryParameters.column.validTo:Valid to`, type: 'text' },
    { key: 'proposedBy', header: $localize`:@@categoryParameters.column.proposedBy:Proposed by`, type: 'text' },
    { key: 'proposedAt', header: $localize`:@@categoryParameters.column.proposedAt:Proposed at`, type: 'text' },
    { key: 'decidedBy', header: $localize`:@@categoryParameters.column.decidedBy:Decided by`, type: 'text' },
    { key: 'decidedAt', header: $localize`:@@categoryParameters.column.decidedAt:Decided at`, type: 'text' },
  ];

  private readonly attempt = signal(0);

  protected readonly load = toSignal(
    combineLatest([toObservable(this.criteria), toObservable(this.attempt)]).pipe(
      switchMap(([criteria]) =>
        criteria === null
          ? of<Load>({ state: 'ready', versions: [], total: 0 })
          : this.client
              .listCategoryParameterVersions({
                legalEntityId: criteria.legalEntityId,
                categoryCode: criteria.categoryCode,
                versionState: criteria.versionState === '' ? undefined : criteria.versionState,
                page: criteria.page,
                size: criteria.size,
              })
              .pipe(
                map((found): Load => ({ state: 'ready', versions: found.items, total: found.totalItems })),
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
    return load.state === 'ready' ? load.versions.map((version) => this.rowOf(version)) : [];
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
  protected readonly filtered = computed(() => {
    const criteria = this.criteria();
    return criteria !== null && (criteria.categoryCode !== '' || criteria.versionState !== '');
  });
  protected readonly showClear = computed(() => this.load().state === 'ready' && this.count() === 0 && this.filtered());
  protected readonly caption = computed(
    () =>
      $localize`:@@categoryParameters.caption:Category parameter versions of ${this.criteria()?.legalEntityId}:legalEntity:`,
  );
  protected readonly emptyMessage = computed(() => {
    const criteria = this.criteria();
    const category = criteria?.categoryCode ?? '';
    const state = this.stateOptions.find((option) => option.value === criteria?.versionState)?.label ?? '';
    if (category !== '' && state !== '' && criteria?.versionState !== '')
      return $localize`:@@categoryParameters.empty.both:No version of category ${category}:category: in state ${state}:state: matches. Clear the filters to see every version.`;
    if (category !== '')
      return $localize`:@@categoryParameters.empty.category:No version of category ${category}:category: matches. Clear the filters to see every version.`;
    if (criteria?.versionState !== '' && criteria !== null)
      return $localize`:@@categoryParameters.empty.state:No version in state ${state}:state: matches. Clear the filters to see every version.`;
    return $localize`:@@categoryParameters.empty.none:No version of the category parameters of ${criteria?.legalEntityId}:legalEntity: exists yet.`;
  });

  /** The result of the last proposal, announced in the message slot (FDS-013). */
  protected readonly proposed = signal<string | null>(null);
  /** A refusal of a proposal that names no field, shown in the message slot with the problem title. */
  protected readonly proposeFailure = signal<string | null>(null);

  protected readonly proposeForm = new FormGroup({
    categoryCode: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(10)],
    }),
    validFrom: new FormControl<Date | null>(null, { validators: [Validators.required] }),
    method: new FormControl<Method | null>(null, { validators: [Validators.required] }),
    usefulLife: new FormControl<string | number | null>(null, { validators: [usefulLifeRule] }),
    decliningBalanceRate: new FormControl<string | number | null>(null, { validators: [rateRule] }),
    residualValuePercentage: new FormControl<string | number | null>(null, {
      validators: [Validators.required, residualRule],
    }),
    lowValueEligible: new FormControl<boolean | null>(null, { validators: [Validators.required] }),
    reason: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(500)] }),
  });
  protected readonly methodOptions: DsOption[] = [
    { value: 'SL', label: 'SL' },
    { value: 'DB', label: 'DB' },
    { value: 'NONE', label: 'NONE' },
  ];
  protected readonly lowValueOptions: DsOption[] = [
    { value: true, label: $localize`:@@categoryParameters.yes:Yes` },
    { value: false, label: $localize`:@@categoryParameters.no:No` },
  ];
  /** The number of invalid fields after a submit, announced in the dialog. */
  protected readonly errorCount = signal(0);

  constructor() {
    this.filterForm.controls.legalEntityId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.apply());
    this.proposeForm.controls.method.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.proposeForm.controls.usefulLife.updateValueAndValidity();
      this.proposeForm.controls.decliningBalanceRate.updateValueAndValidity();
    });
    toObservable(this.criteria)
      .pipe(takeUntilDestroyed())
      .subscribe((criteria) => {
        if (criteria) {
          const { legalEntityId, categoryCode, versionState } = criteria;
          this.filterForm.setValue({ legalEntityId, categoryCode, versionState }, { emitEvent: false });
        }
      });
  }

  protected apply(): void {
    this.navigate(this.filterForm.getRawValue());
  }

  protected clear(): void {
    this.navigate({ ...this.filterForm.getRawValue(), categoryCode: '', versionState: '' });
  }

  protected retry(): void {
    this.attempt.update((n) => n + 1);
  }

  /** The page and its size are kept in the query parameters like the filters. */
  protected changePage(page: DsPage): void {
    this.proposed.set(null);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { page: page.pageIndex || null, size: page.pageSize === 50 ? null : page.pageSize },
      queryParamsHandling: 'merge',
    });
  }

  protected open(row: DsRow): void {
    void this.router.navigate(['/category-parameters', row['versionId']]);
  }

  /** Opens the proposal dialog; the primary action of the page (FDS-007). */
  protected openProposal(): void {
    this.proposeForm.reset();
    this.errorCount.set(0);
    this.proposeFailure.set(null);
    const ref = this.dialogs.open({
      title: $localize`:@@categoryParameters.propose.title:Propose category parameters`,
      kind: 'form',
      confirmLabel: $localize`:@@categoryParameters.propose.confirm:Propose version`,
      content: this.proposalFields(),
    });
    ref.confirmed.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.submitProposal(ref));
  }

  private navigate(values: { legalEntityId: string; categoryCode: string; versionState: string }): void {
    this.proposed.set(null);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        legalEntityId: values.legalEntityId,
        categoryCode: values.categoryCode || null,
        versionState: values.versionState || null,
        page: null,
        size: this.criteria()?.size === 50 ? null : this.criteria()?.size,
      },
    });
  }

  private submitProposal(ref: DsDialogRef): void {
    const form = this.proposeForm;
    form.markAllAsTouched();
    const invalid = Object.values(form.controls).filter((control) => control.invalid).length;
    this.errorCount.set(invalid);
    const legalEntityId = this.criteria()?.legalEntityId;
    const values = form.getRawValue();
    if (invalid > 0 || legalEntityId === undefined || values.validFrom === null || values.method === null) return;
    this.proposeFailure.set(null);
    ref.processing.set(true);
    this.client
      .proposeCategoryParameters({
        legalEntityId,
        categoryCode: values.categoryCode,
        validFrom: formatDate(values.validFrom, 'yyyy-MM-dd', this.locale),
        method: values.method,
        ...(values.method === 'NONE' || toNumber(values.usefulLife) === null
          ? {}
          : { usefulLife: Number(values.usefulLife) }),
        ...(values.method === 'DB' && toNumber(values.decliningBalanceRate) !== null
          ? { decliningBalanceRate: String(values.decliningBalanceRate) }
          : {}),
        residualValuePercentage: String(values.residualValuePercentage),
        lowValueEligible: values.lowValueEligible === true,
        reason: values.reason,
      })
      .subscribe({
        next: (created) => {
          ref.processing.set(false);
          ref.close();
          this.proposed.set(
            $localize`:@@categoryParameters.proposed:Version ${created.version}:version: of ${created.categoryCode}:category: proposed for ${created.legalEntityId}:legalEntity:, valid from ${calendarDate(created.validFrom, this.locale)}:validFrom:. A supervisor other than you must approve or reject it.`,
          );
          this.retry();
        },
        error: (error: ProblemError) => {
          ref.processing.set(false);
          this.showProposalProblem(error, legalEntityId, values.validFrom);
        },
      });
  }

  /** A refusal that concerns a field is shown on the field; any other at the top of the page (FDS-009). */
  private showProposalProblem(error: ProblemError, legalEntityId: string, validFrom: Date | null): void {
    const { problem } = error;
    const controls = this.proposeForm.controls;
    const onField = (control: AbstractControl, message: string) => {
      control.setErrors({ server: message });
      control.markAsTouched();
    };
    if (problem.type.endsWith('/valid-from-before-open-period') && validFrom !== null) {
      const date = formatDate(validFrom, 'shortDate', this.locale);
      /**
       * Assumption Q3: the problem has no field for the start of the earliest open period, so the message
       * names the date and the legal entity and adds the `detail` the service gives, which is where
       * the service words the start of that period.
       */
      onField(
        controls.validFrom,
        $localize`:@@categoryParameters.error.beforeOpenPeriod:${date}:date: is before the earliest open period of ${legalEntityId}:legalEntity:.` +
          (problem.detail ? ` ${problem.detail}` : ''),
      );
      return;
    }
    if (problem.type.endsWith('/unknown-category')) {
      onField(
        controls.categoryCode,
        $localize`:@@categoryParameters.error.unknownCategory:${controls.categoryCode.value}:category: is not a category of the Asset Register.`,
      );
      return;
    }
    const fields = problem.errors ?? [];
    for (const { field, message } of fields) {
      const control = this.proposeForm.get(field);
      if (control) onField(control, message);
    }
    if (fields.length === 0) this.proposeFailure.set(problem.title);
  }

  /** One row: figures and dates by locale (FCO-015, DEP-BR-123), state as the Design's badge mapping gives it. */
  private rowOf(version: CategoryParametersVersion): DsRow {
    const figure = (value: number | string | undefined): string =>
      value === undefined ? '–' : formatNumber(Number(value), this.locale, '1.0-2');
    return {
      versionId: version.versionId,
      categoryCode: version.categoryCode,
      version: version.version,
      state: stateStatus(version.versionState),
      method: version.method,
      usefulLife: figure(version.usefulLife),
      rate: figure(version.decliningBalanceRate),
      residual: figure(version.residualValuePercentage),
      lowValue: version.lowValueEligible ? this.lowValueOptions[0].label : this.lowValueOptions[1].label,
      validFrom: calendarDate(version.validFrom, this.locale),
      validTo:
        version.validTo === undefined
          ? $localize`:@@categoryParameters.noEnd:No end date`
          : calendarDate(version.validTo, this.locale),
      proposedBy: proposerOf(version),
      proposedAt: localTime(version.proposedAt, this.locale, this.zone),
      decidedBy: version.decidedBy ?? '',
      decidedAt: localTime(version.decidedAt, this.locale, this.zone),
    };
  }
}
