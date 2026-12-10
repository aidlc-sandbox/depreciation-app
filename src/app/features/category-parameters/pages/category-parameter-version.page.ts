import { formatNumber } from '@angular/common';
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
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';

import { CURRENT_USER } from '../../../core/current-user';
import type { ProblemError } from '../../../core/problem';
import { LOCAL_TIME_ZONE } from '../../../core/time-zone';
import {
  DsButtonComponent,
  type DsColumn,
  type DsDialogRef,
  DsDialogService,
  DsFormFieldComponent,
  DsPageLayoutComponent,
  DsStatusBadgeComponent,
  DsTableComponent,
} from '../../../design-system';
import {
  calendarDate,
  localDateAndTime,
  localOffset,
  localTime,
  proposerOf,
  stateStatus,
} from '../components/version-display';
import { type CategoryParametersVersion, CategoryParametersClient } from '../data-access/category-parameters.client';

type Load =
  | { state: 'loading' }
  | { state: 'ready'; version: CategoryParametersVersion }
  | { state: 'failed'; title: string }
  | { state: 'not-found' };

/** One version of the category parameters, and its approval or rejection by a supervisor: detail page (5.2) and confirmation (5.4). */
@Component({
  selector: 'depreciation-category-parameter-version',
  imports: [
    ReactiveFormsModule,
    DsPageLayoutComponent,
    DsButtonComponent,
    DsFormFieldComponent,
    DsStatusBadgeComponent,
    DsTableComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './category-parameter-version.page.html',
})
export class CategoryParameterVersionPage {
  private readonly client = inject(CategoryParametersClient);
  private readonly locale = inject(LOCALE_ID);
  private readonly zone = inject(LOCAL_TIME_ZONE);
  private readonly user = inject(CURRENT_USER);
  private readonly dialogs = inject(DsDialogService);
  private readonly destroyRef = inject(DestroyRef);

  /** The `versionId` of the route (`withComponentInputBinding`). */
  readonly versionId = input.required<string>();

  private readonly rejectFields = viewChild.required<TemplateRef<unknown>>('rejectFields');

  private readonly attempt = signal(0);
  protected readonly noColumns: DsColumn[] = [];

  private readonly loaded = toSignal(
    combineLatest([toObservable(this.versionId), toObservable(this.attempt)]).pipe(
      switchMap(([versionId]) =>
        this.client.getCategoryParameterVersion(versionId).pipe(
          map((version): Load => ({ state: 'ready', version })),
          catchError((error: ProblemError) =>
            of<Load>(
              error.problem.status === 404 || error.problem.status === 403
                ? { state: 'not-found' }
                : { state: 'failed', title: error.problem.title },
            ),
          ),
          startWith<Load>({ state: 'loading' }),
        ),
      ),
    ),
    { initialValue: { state: 'loading' } as Load },
  );

  /** The version as the last decision or the last refusal left it: the service answered it, so it is not asked again. */
  private readonly decided = signal<CategoryParametersVersion | null>(null);

  protected readonly load = computed<Load>(() => {
    const loaded = this.loaded();
    const decided = this.decided();
    return loaded.state === 'ready' && decided !== null && decided.versionId === loaded.version.versionId
      ? { state: 'ready', version: decided }
      : loaded;
  });
  protected readonly version = computed(() => {
    const load = this.load();
    return load.state === 'ready' ? load.version : null;
  });
  protected readonly failure = computed(() => {
    const load = this.load();
    return load.state === 'failed' ? load.title : null;
  });
  protected readonly loading = computed(() => this.load().state === 'loading');
  protected readonly notFound = computed(() => this.load().state === 'not-found');

  /** The result of the decision, announced in the message slot (FDS-013). */
  protected readonly status = signal<string | null>(null);
  /** A refusal, shown as an alert in the message slot. */
  protected readonly alert = signal<string | null>(null);
  /** DEP-BR-003: the service refused the user as the proposer, whatever roles they hold. */
  private readonly fourEyes = signal(false);

  protected readonly isSupervisor = computed(() => this.user.roles.includes('depreciation-supervisor'));
  private readonly own = computed(() => {
    const version = this.version();
    return version !== null && version.proposedBy !== undefined && version.proposedBy === this.user.id;
  });
  /** DEP-BR-003: approve and reject only on a Proposed version, for a supervisor other than its proposer. */
  protected readonly canDecide = computed(
    () => this.isSupervisor() && this.version()?.versionState === 'PROPOSED' && !this.own() && !this.fourEyes(),
  );
  protected readonly waiting = computed(() => this.isSupervisor() && this.loading());
  protected readonly proposedOwn = computed(
    () => this.isSupervisor() && this.version()?.versionState === 'PROPOSED' && this.own(),
  );
  protected readonly waitingReason = $localize`:@@categoryParameterVersion.loadingReason:The version must load before it can be decided`;

  protected readonly title = computed(() => {
    const version = this.version();
    return version === null
      ? $localize`:@@categoryParameterVersion.titleLoading:Category parameter version`
      : $localize`:@@categoryParameterVersion.title:${version.categoryCode}:category: version ${version.version}:version:`;
  });
  protected readonly breadcrumbs = computed(() => {
    const crumbs = [
      { label: $localize`:@@categoryParameterVersion.breadcrumb.root:Depreciation`, route: '/' },
      {
        label: $localize`:@@categoryParameterVersion.breadcrumb.list:Category parameters`,
        route: '/category-parameters',
      },
    ];
    return this.version() === null
      ? crumbs
      : [...crumbs, { label: this.title(), route: `/category-parameters/${this.versionId()}` }];
  });
  protected readonly caption = $localize`:@@categoryParameterVersion.caption:Category parameter version`;

  /** The summary and decision as pairs of term and value, the figures and dates by locale (FCO-015, DEP-BR-123). */
  protected readonly summary = computed(() => {
    const v = this.version();
    if (v === null) return [];
    const none = $localize`:@@categoryParameterVersion.none:None`;
    const percent = (value: string) =>
      $localize`:@@categoryParameterVersion.percent:${formatNumber(Number(value), this.locale, '1.0-2')}:value: %`;
    return [
      [$localize`:@@categoryParameterVersion.legalEntity:Legal entity`, v.legalEntityId],
      [$localize`:@@categoryParameterVersion.category:Category`, v.categoryCode],
      [$localize`:@@categoryParameterVersion.version:Version`, formatNumber(v.version, this.locale)],
      [$localize`:@@categoryParameterVersion.validFrom:Valid from`, calendarDate(v.validFrom, this.locale)],
      [
        $localize`:@@categoryParameterVersion.validTo:Valid to`,
        v.validTo === undefined
          ? $localize`:@@categoryParameterVersion.noEnd:No end date`
          : calendarDate(v.validTo, this.locale),
      ],
      [$localize`:@@categoryParameterVersion.method:Method`, v.method],
      [
        $localize`:@@categoryParameterVersion.life:Useful life`,
        v.usefulLife === undefined
          ? none
          : $localize`:@@categoryParameterVersion.years:${formatNumber(v.usefulLife, this.locale)}:years: years`,
      ],
      [
        $localize`:@@categoryParameterVersion.rate:Declining-balance rate`,
        v.decliningBalanceRate === undefined ? none : percent(v.decliningBalanceRate),
      ],
      [$localize`:@@categoryParameterVersion.residual:Residual value`, percent(v.residualValuePercentage)],
      [
        $localize`:@@categoryParameterVersion.lowValue:Low-value eligibility`,
        v.lowValueEligible
          ? $localize`:@@categoryParameterVersion.yes:Yes`
          : $localize`:@@categoryParameterVersion.no:No`,
      ],
    ] as const;
  });
  protected readonly state = computed(() => {
    const v = this.version();
    return v === null ? null : stateStatus(v.versionState);
  });
  protected readonly proposal = computed(() => {
    const v = this.version();
    if (v === null) return [];
    const zone = (value: string | undefined): string =>
      value === undefined
        ? ''
        : $localize`:@@categoryParameterVersion.localTime:${localTime(value, this.locale, this.zone)}:time: (your local time, ${localOffset(value, this.locale, this.zone)}:offset:)`;
    const rows: (readonly [string, string])[] = [
      [$localize`:@@categoryParameterVersion.proposedBy:Proposed by`, proposerOf(v)],
      [$localize`:@@categoryParameterVersion.proposedAt:Proposed at`, zone(v.proposedAt)],
      [$localize`:@@categoryParameterVersion.proposalReason:Reason for the proposal`, v.reason],
    ];
    if (v.versionState === 'APPROVED') {
      rows.push(
        [$localize`:@@categoryParameterVersion.approvedBy:Approved by`, v.decidedBy ?? ''],
        [$localize`:@@categoryParameterVersion.approvedAt:Approved at`, localTime(v.decidedAt, this.locale, this.zone)],
      );
    } else if (v.versionState === 'REJECTED') {
      rows.push(
        [$localize`:@@categoryParameterVersion.rejectedBy:Rejected by`, v.decidedBy ?? ''],
        [$localize`:@@categoryParameterVersion.rejectedAt:Rejected at`, localTime(v.decidedAt, this.locale, this.zone)],
        [$localize`:@@categoryParameterVersion.rejectionReason:Reason for the rejection`, v.rejectionReason ?? ''],
      );
    } else {
      rows.push([
        $localize`:@@categoryParameterVersion.decision:Decision`,
        $localize`:@@categoryParameterVersion.waiting:Waiting for a supervisor other than the proposer.`,
      ]);
    }
    return rows;
  });

  protected readonly rejectForm = new FormGroup({
    reason: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(500)] }),
  });

  protected retry(): void {
    this.attempt.update((n) => n + 1);
  }

  /** Approve version: asks for a confirmation naming the effect before anything is sent (FDS-011). */
  protected openApproval(): void {
    const v = this.version();
    if (v === null) return;
    const life =
      v.method === 'NONE' || v.usefulLife === undefined
        ? ''
        : $localize`:@@categoryParameterVersion.approve.life:, useful life ${formatNumber(v.usefulLife, this.locale)}:years: years`;
    const ref = this.dialogs.open({
      title: $localize`:@@categoryParameterVersion.approve.title:Approve category parameters`,
      kind: 'confirmation',
      message: $localize`:@@categoryParameterVersion.approve.message:Approve version ${v.version}:version: of ${v.categoryCode}:category: for ${v.legalEntityId}:legalEntity:, valid from ${calendarDate(v.validFrom, this.locale)}:validFrom:: method ${v.method}:method:${life}:life:, residual value ${formatNumber(Number(v.residualValuePercentage), this.locale, '1.0-2')}:residual: %? An approved version can no longer be changed or deleted, and the approval is published to other systems.`,
      confirmLabel: $localize`:@@categoryParameterVersion.approve.confirm:Approve version`,
      confirmVariant: 'primary',
    });
    ref.confirmed.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.approve(ref, v));
  }

  /** Reject version: asks for the reason in a form dialog. */
  protected openRejection(): void {
    const v = this.version();
    if (v === null) return;
    this.rejectForm.reset();
    const ref = this.dialogs.open({
      title: $localize`:@@categoryParameterVersion.reject.title:Reject category parameters`,
      kind: 'form',
      message: $localize`:@@categoryParameterVersion.reject.message:Reject version ${v.version}:version: of ${v.categoryCode}:category: for ${v.legalEntityId}:legalEntity:? A rejected version never becomes valid.`,
      confirmLabel: $localize`:@@categoryParameterVersion.reject.confirm:Reject version`,
      confirmVariant: 'danger',
      content: this.rejectFields(),
    });
    ref.confirmed.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reject(ref, v));
  }

  private approve(ref: DsDialogRef, v: CategoryParametersVersion): void {
    this.status.set(null);
    this.alert.set(null);
    ref.processing.set(true);
    this.client.approveCategoryParameters(v.versionId).subscribe({
      next: (approved) => {
        ref.processing.set(false);
        ref.close();
        this.decided.set(approved);
        this.status.set(
          $localize`:@@categoryParameterVersion.approved:Version ${approved.version}:version: of ${approved.categoryCode}:category: approved. It is valid from ${calendarDate(approved.validFrom, this.locale)}:validFrom:.`,
        );
      },
      error: (error: ProblemError) => {
        ref.processing.set(false);
        ref.close();
        this.refused(error, v);
      },
    });
  }

  private reject(ref: DsDialogRef, v: CategoryParametersVersion): void {
    this.rejectForm.markAllAsTouched();
    if (this.rejectForm.invalid) return;
    this.status.set(null);
    this.alert.set(null);
    ref.processing.set(true);
    this.client.rejectCategoryParameters(v.versionId, this.rejectForm.getRawValue().reason).subscribe({
      next: (rejected) => {
        ref.processing.set(false);
        ref.close();
        this.decided.set(rejected);
        this.status.set(
          $localize`:@@categoryParameterVersion.rejected:Version ${rejected.version}:version: of ${rejected.categoryCode}:category: rejected. It never becomes valid.`,
        );
      },
      error: (error: ProblemError) => {
        ref.processing.set(false);
        const fields = error.problem.errors ?? [];
        const onReason = fields.find((f) => f.field === 'reason');
        if (onReason) {
          this.rejectForm.controls.reason.setErrors({ server: onReason.message });
          this.rejectForm.controls.reason.markAsTouched();
          return;
        }
        ref.close();
        this.refused(error, v);
      },
    });
  }

  /** The refusals of a decision as the Design draws them; any other problem shows its title. */
  private refused(error: ProblemError, v: CategoryParametersVersion): void {
    const { problem } = error;
    if (problem.type.endsWith('/valid-from-taken')) {
      this.alert.set(
        $localize`:@@categoryParameterVersion.refused.taken:Approval refused: an approved version of ${v.categoryCode}:category: already starts on ${calendarDate(v.validFrom, this.locale)}:validFrom:. Reject this version, or ask for it to be proposed again with another valid-from date.`,
      );
    } else if (problem.type.endsWith('/not-proposed')) {
      this.alert.set(
        $localize`:@@categoryParameterVersion.refused.notProposed:Decision refused: this version is no longer proposed.`,
      );
      this.client.getCategoryParameterVersion(v.versionId).subscribe({
        next: (current) => {
          this.decided.set(current);
          const when = localDateAndTime(current.decidedAt, this.locale, this.zone);
          const state =
            current.versionState === 'REJECTED'
              ? $localize`:@@categoryParameterVersion.refused.rejectedBy:rejected`
              : $localize`:@@categoryParameterVersion.refused.approvedBy:approved`;
          this.alert.set(
            $localize`:@@categoryParameterVersion.refused.decided:Decision refused: this version is no longer proposed. It was ${state}:state: by ${current.decidedBy ?? ''}:user: on ${when.date}:date: at ${when.time}:time:.`,
          );
        },
        error: () => undefined,
      });
    } else {
      if (problem.type.endsWith('/four-eyes')) this.fourEyes.set(true);
      this.alert.set(problem.title);
    }
  }
}
