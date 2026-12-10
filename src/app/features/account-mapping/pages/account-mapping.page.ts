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
  type DsDialogRef,
  DsDialogService,
  DsFormFieldComponent,
  type DsOption,
  type DsPage,
  DsPageLayoutComponent,
  type DsRow,
  DsTableComponent,
} from '../../../design-system';
import { calendarDate, localOffset, localTime, proposerOf, stateStatus } from '../../../shared/version-display';
import { type AccountKey, ACCOUNT_KEYS, accountWithConfirmation, confirmedOn } from '../components/account-display';
import {
  type AccountMappingVersion,
  AccountMappingClient,
  type VersionState,
} from '../data-access/account-mapping.client';

type Load =
  | { state: 'loading' }
  | { state: 'ready'; versions: AccountMappingVersion[]; total: number }
  | { state: 'failed'; title: string }
  | { state: 'refused' };

interface Criteria {
  legalEntityId: string;
  categoryCode: string;
  versionState: VersionState | '';
  page: number;
  size: 25 | 50 | 100;
}

/** The fiscal period as the Contract writes it: year, `P` and two digits from 01 to 13. */
const FISCAL_PERIOD = /^[0-9]{4}-P(0[1-9]|1[0-3])$/;

function periodRule(control: AbstractControl): ValidationErrors | null {
  const value = control.value as string;
  return value === '' || FISCAL_PERIOD.test(value)
    ? null
    : {
        period: $localize`:@@accountMapping.error.period:Enter the period as year, P and two digits, such as 2024-P08.`,
      };
}

/** Lists the versions of the category account mapping of a legal entity and proposes a new one: list with filters (5.1) and a form dialog (5.3). */
@Component({
  selector: 'depreciation-account-mapping',
  imports: [ReactiveFormsModule, DsPageLayoutComponent, DsFormFieldComponent, DsButtonComponent, DsTableComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './account-mapping.page.html',
})
export class AccountMappingPage {
  private readonly client = inject(AccountMappingClient);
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

  /** The offset of the user's local time, named in the help text above the table (DEP-BR-123). */
  protected readonly offset = localOffset(new Date().toISOString(), this.locale, this.zone);

  protected readonly breadcrumbs = [
    { label: $localize`:@@accountMapping.breadcrumb.root:Depreciation`, route: '/' },
    { label: $localize`:@@accountMapping.breadcrumb.page:Account mapping`, route: '/account-mapping' },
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
    { value: '', label: $localize`:@@accountMapping.state.all:All states` },
    { value: 'PROPOSED', label: $localize`:@@accountMapping.state.proposed:Proposed` },
    { value: 'APPROVED', label: $localize`:@@accountMapping.state.approved:Approved` },
    { value: 'REJECTED', label: $localize`:@@accountMapping.state.rejected:Rejected` },
  ];

  /** As the Design's Q1 decides: the choice offers the legal entities of the user's token; the first is chosen when the route names none. */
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
   * Assumption Q3: the Contract's list has no sort parameter, so no column is sortable and the order is the
   * service's; the Design's "sorting server side above 50 rows" cannot be offered.
   */
  protected readonly columns: DsColumn[] = [
    { key: 'categoryCode', header: $localize`:@@accountMapping.column.category:Category`, type: 'link' },
    { key: 'version', header: $localize`:@@accountMapping.column.version:Version`, type: 'number' },
    { key: 'state', header: $localize`:@@accountMapping.column.state:State`, type: 'status' },
    { key: 'validFromPeriod', header: $localize`:@@accountMapping.column.period:Valid from period`, type: 'text' },
    {
      key: 'depreciationExpenseAccount',
      header: $localize`:@@accountMapping.column.expense:Depreciation expense account`,
      type: 'text',
    },
    {
      key: 'accumulatedDepreciationAccount',
      header: $localize`:@@accountMapping.column.accumulated:Accumulated depreciation account`,
      type: 'text',
    },
    {
      key: 'disposalClearingAccount',
      header: $localize`:@@accountMapping.column.clearing:Disposal clearing account`,
      type: 'text',
    },
    { key: 'proposedBy', header: $localize`:@@accountMapping.column.proposedBy:Proposed by`, type: 'text' },
    { key: 'proposedAt', header: $localize`:@@accountMapping.column.proposedAt:Proposed at`, type: 'text' },
    { key: 'decidedBy', header: $localize`:@@accountMapping.column.decidedBy:Decided by`, type: 'text' },
    { key: 'decidedAt', header: $localize`:@@accountMapping.column.decidedAt:Decided at`, type: 'text' },
  ];

  private readonly attempt = signal(0);

  protected readonly load = toSignal(
    combineLatest([toObservable(this.criteria), toObservable(this.attempt)]).pipe(
      switchMap(([criteria]) =>
        criteria === null
          ? of<Load>({ state: 'ready', versions: [], total: 0 })
          : this.client
              .listAccountMappingVersions({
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
      $localize`:@@accountMapping.caption:Account mapping versions of ${this.criteria()?.legalEntityId}:legalEntity:`,
  );
  protected readonly emptyMessage = computed(() => {
    const criteria = this.criteria();
    const category = criteria?.categoryCode ?? '';
    const state = this.stateOptions.find((option) => option.value === criteria?.versionState)?.label ?? '';
    const filteredByState = criteria !== null && criteria.versionState !== '';
    if (category !== '' && filteredByState)
      return $localize`:@@accountMapping.empty.both:No version of category ${category}:category: in state ${state}:state: matches. Clear the filters to see every version.`;
    if (category !== '')
      return $localize`:@@accountMapping.empty.category:No version of category ${category}:category: matches. Clear the filters to see every version.`;
    if (filteredByState)
      return $localize`:@@accountMapping.empty.state:No version in state ${state}:state: matches. Clear the filters to see every version.`;
    return $localize`:@@accountMapping.empty.none:No version of the account mapping of ${criteria?.legalEntityId}:legalEntity: exists yet.`;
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
    validFromPeriod: new FormControl('', { nonNullable: true, validators: [Validators.required, periodRule] }),
    depreciationExpenseAccount: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    accumulatedDepreciationAccount: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    disposalClearingAccount: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    reason: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(500)] }),
  });
  /** The number of invalid fields after a submit, announced in the dialog. */
  protected readonly errorCount = signal(0);

  constructor() {
    this.filterForm.controls.legalEntityId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.apply());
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
    void this.router.navigate(['/account-mapping', row['versionId']]);
  }

  /** Opens the proposal dialog; the primary action of the page (FDS-007). */
  protected openProposal(): void {
    this.proposeForm.reset();
    this.errorCount.set(0);
    this.proposeFailure.set(null);
    const ref = this.dialogs.open({
      title: $localize`:@@accountMapping.propose.title:Propose account mapping`,
      kind: 'form',
      confirmLabel: $localize`:@@accountMapping.propose.confirm:Propose version`,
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
    if (invalid > 0 || legalEntityId === undefined) return;
    this.proposeFailure.set(null);
    ref.processing.set(true);
    this.client.proposeAccountMapping({ legalEntityId, ...form.getRawValue() }).subscribe({
      next: (created) => {
        ref.processing.set(false);
        ref.close();
        const confirmed = confirmedOn(created, created.depreciationExpenseAccount);
        this.proposed.set(
          $localize`:@@accountMapping.proposed:Version ${created.version}:version: of ${created.categoryCode}:category: proposed for ${created.legalEntityId}:legalEntity:, valid from period ${created.validFromPeriod}:period:. The general ledger confirmed the three accounts on ${calendarDate(confirmed, this.locale)}:date:. A supervisor other than you must approve or reject it.`,
        );
        this.retry();
      },
      error: (error: ProblemError) => {
        ref.processing.set(false);
        this.showProposalProblem(error, legalEntityId);
      },
    });
  }

  /** A refusal that concerns a field is shown on the field; any other at the top of the page (FDS-009). */
  private showProposalProblem(error: ProblemError, legalEntityId: string): void {
    const { problem } = error;
    const controls = this.proposeForm.controls;
    const onField = (control: AbstractControl, message: string) => {
      control.setErrors({ server: message });
      control.markAsTouched();
    };
    if (problem.type.endsWith('/account-not-postable')) {
      /**
       * Assumption Q1: the Contract does not say how `account-not-postable` names the account. The service
       * is taken to name the field in `errors`, or the account number in `detail`; with neither, the
       * problem title is shown in the dialog and on the page.
       */
      const named = (problem.errors ?? []).map((e) => e.field);
      const key =
        ACCOUNT_KEYS.find((candidate) => named.includes(candidate)) ??
        ACCOUNT_KEYS.find(
          (candidate) => controls[candidate].value !== '' && problem.detail?.includes(controls[candidate].value),
        );
      if (key !== undefined) {
        onField(
          controls[key],
          $localize`:@@accountMapping.error.notPostable:Account ${controls[key].value}:account: is not confirmed by the general ledger as a valid, postable account of ${legalEntityId}:legalEntity:.`,
        );
        return;
      }
    } else if (problem.type.endsWith('/category-not-depreciated')) {
      onField(
        controls.categoryCode,
        $localize`:@@accountMapping.error.notDepreciated:${controls.categoryCode.value}:category: is not depreciated: its method is NONE, so it has no account mapping.`,
      );
      return;
    } else if (problem.type.endsWith('/valid-from-before-open-period')) {
      /**
       * Assumption Q2: the problem has no field for the earliest open period, so the message names the
       * period entered and the legal entity and adds the `detail` the service gives, where it words the
       * earliest open period.
       */
      onField(
        controls.validFromPeriod,
        $localize`:@@accountMapping.error.beforeOpenPeriod:Period ${controls.validFromPeriod.value}:period: is before the earliest open period of ${legalEntityId}:legalEntity:.` +
          (problem.detail ? ` ${problem.detail}` : ''),
      );
      return;
    }
    const fields = problem.errors ?? [];
    for (const { field, message } of fields) {
      const control = this.proposeForm.get(field);
      if (control) onField(control, message);
    }
    if (fields.length === 0 || !fields.some(({ field }) => this.proposeForm.get(field))) {
      this.proposeFailure.set(problem.title);
    }
  }

  /** One row: dates by locale (DEP-BR-123), state as the Design's badge mapping gives it, each account with its confirmation. */
  private rowOf(version: AccountMappingVersion): DsRow {
    const account = (key: AccountKey) => accountWithConfirmation(version, key, this.locale);
    return {
      versionId: version.versionId,
      categoryCode: version.categoryCode,
      version: version.version,
      state: stateStatus(version.versionState),
      validFromPeriod: version.validFromPeriod,
      depreciationExpenseAccount: account('depreciationExpenseAccount'),
      accumulatedDepreciationAccount: account('accumulatedDepreciationAccount'),
      disposalClearingAccount: account('disposalClearingAccount'),
      proposedBy: proposerOf(version),
      proposedAt: localTime(version.proposedAt, this.locale, this.zone),
      decidedBy: version.decidedBy ?? '',
      decidedAt: localTime(version.decidedAt, this.locale, this.zone),
    };
  }
}
