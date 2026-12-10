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
} from '../../../shared/version-display';
import { confirmedOn } from '../components/account-display';
import { type AccountMappingVersion, AccountMappingClient } from '../data-access/account-mapping.client';

type Load =
  | { state: 'loading' }
  | { state: 'ready'; version: AccountMappingVersion }
  | { state: 'failed'; title: string }
  | { state: 'not-found' };

/** One version of the account mapping, and its approval or rejection by a supervisor: detail page (5.2) and confirmation (5.4). */
@Component({
  selector: 'depreciation-account-mapping-version',
  imports: [
    ReactiveFormsModule,
    DsPageLayoutComponent,
    DsButtonComponent,
    DsFormFieldComponent,
    DsStatusBadgeComponent,
    DsTableComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './account-mapping-version.page.html',
})
export class AccountMappingVersionPage {
  private readonly client = inject(AccountMappingClient);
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
        this.client.getAccountMappingVersion(versionId).pipe(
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
  private readonly decided = signal<AccountMappingVersion | null>(null);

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
  protected readonly waitingReason = $localize`:@@accountMappingVersion.loadingReason:The version must load before it can be decided`;

  protected readonly title = computed(() => {
    const version = this.version();
    return version === null
      ? $localize`:@@accountMappingVersion.titleLoading:Account mapping version`
      : $localize`:@@accountMappingVersion.title:${version.categoryCode}:category: account mapping version ${version.version}:version:`;
  });
  protected readonly breadcrumbs = computed(() => {
    const version = this.version();
    const crumbs = [
      { label: $localize`:@@accountMappingVersion.breadcrumb.root:Depreciation`, route: '/' },
      { label: $localize`:@@accountMappingVersion.breadcrumb.list:Account mapping`, route: '/account-mapping' },
    ];
    return version === null
      ? crumbs
      : [
          ...crumbs,
          {
            label: $localize`:@@accountMappingVersion.breadcrumb.version:${version.categoryCode}:category: version ${version.version}:version:`,
            route: `/account-mapping/${this.versionId()}`,
          },
        ];
  });
  protected readonly caption = $localize`:@@accountMappingVersion.caption:Account mapping version`;

  /** The summary as pairs of term and value; each account with the date the general ledger confirmed it (DEP-BR-059, DEP-BR-123). */
  protected readonly summary = computed(() => {
    const v = this.version();
    if (v === null) return [];
    const account = (value: string): string => {
      const date = confirmedOn(v, value);
      return date === undefined
        ? $localize`:@@accountMappingVersion.account.cutOver:${value}:account:, cut-over load`
        : $localize`:@@accountMappingVersion.account.confirmed:${value}:account:, confirmed by the general ledger on ${calendarDate(date, this.locale)}:date:`;
    };
    return [
      [$localize`:@@accountMappingVersion.legalEntity:Legal entity`, v.legalEntityId],
      [$localize`:@@accountMappingVersion.category:Category`, v.categoryCode],
      [$localize`:@@accountMappingVersion.version:Version`, String(v.version)],
      [$localize`:@@accountMappingVersion.period:Valid from period`, v.validFromPeriod],
      [$localize`:@@accountMappingVersion.expense:Depreciation expense account`, account(v.depreciationExpenseAccount)],
      [
        $localize`:@@accountMappingVersion.accumulated:Accumulated depreciation account`,
        account(v.accumulatedDepreciationAccount),
      ],
      [$localize`:@@accountMappingVersion.clearing:Disposal clearing account`, account(v.disposalClearingAccount)],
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
        : $localize`:@@accountMappingVersion.localTime:${localTime(value, this.locale, this.zone)}:time: (your local time, ${localOffset(value, this.locale, this.zone)}:offset:)`;
    const rows: (readonly [string, string])[] = [
      [$localize`:@@accountMappingVersion.proposedBy:Proposed by`, proposerOf(v)],
      [$localize`:@@accountMappingVersion.proposedAt:Proposed at`, zone(v.proposedAt)],
      [$localize`:@@accountMappingVersion.proposalReason:Reason for the proposal`, v.reason],
    ];
    if (v.versionState === 'APPROVED') {
      rows.push(
        [$localize`:@@accountMappingVersion.approvedBy:Approved by`, v.decidedBy ?? ''],
        [$localize`:@@accountMappingVersion.approvedAt:Approved at`, localTime(v.decidedAt, this.locale, this.zone)],
      );
    } else if (v.versionState === 'REJECTED') {
      rows.push(
        [$localize`:@@accountMappingVersion.rejectedBy:Rejected by`, v.decidedBy ?? ''],
        [$localize`:@@accountMappingVersion.rejectedAt:Rejected at`, localTime(v.decidedAt, this.locale, this.zone)],
        [$localize`:@@accountMappingVersion.rejectionReason:Reason for the rejection`, v.rejectionReason ?? ''],
      );
    } else {
      rows.push([
        $localize`:@@accountMappingVersion.decision:Decision`,
        $localize`:@@accountMappingVersion.waiting:Waiting for a supervisor other than the proposer.`,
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
    const ref = this.dialogs.open({
      title: $localize`:@@accountMappingVersion.approve.title:Approve account mapping`,
      kind: 'confirmation',
      message: $localize`:@@accountMappingVersion.approve.message:Approve version ${v.version}:version: of ${v.categoryCode}:category: for ${v.legalEntityId}:legalEntity:, valid from period ${v.validFromPeriod}:period:: expense account ${v.depreciationExpenseAccount}:expense:, accumulated depreciation account ${v.accumulatedDepreciationAccount}:accumulated:, disposal clearing account ${v.disposalClearingAccount}:clearing:? An approved version can no longer be changed or deleted, and the approval is published to other systems.`,
      confirmLabel: $localize`:@@accountMappingVersion.approve.confirm:Approve version`,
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
      title: $localize`:@@accountMappingVersion.reject.title:Reject account mapping`,
      kind: 'form',
      message: $localize`:@@accountMappingVersion.reject.message:Reject version ${v.version}:version: of ${v.categoryCode}:category: for ${v.legalEntityId}:legalEntity:? A rejected version never becomes valid.`,
      confirmLabel: $localize`:@@accountMappingVersion.reject.confirm:Reject version`,
      confirmVariant: 'danger',
      content: this.rejectFields(),
    });
    ref.confirmed.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.reject(ref, v));
  }

  private approve(ref: DsDialogRef, v: AccountMappingVersion): void {
    this.status.set(null);
    this.alert.set(null);
    ref.processing.set(true);
    this.client.approveAccountMapping(v.versionId).subscribe({
      next: (approved) => {
        ref.processing.set(false);
        ref.close();
        this.decided.set(approved);
        this.status.set(
          $localize`:@@accountMappingVersion.approved:Version ${approved.version}:version: of the account mapping of ${approved.categoryCode}:category: approved. It is valid from period ${approved.validFromPeriod}:period:.`,
        );
      },
      error: (error: ProblemError) => {
        ref.processing.set(false);
        ref.close();
        this.refused(error, v);
      },
    });
  }

  private reject(ref: DsDialogRef, v: AccountMappingVersion): void {
    this.rejectForm.markAllAsTouched();
    if (this.rejectForm.invalid) return;
    this.status.set(null);
    this.alert.set(null);
    ref.processing.set(true);
    this.client.rejectAccountMapping(v.versionId, this.rejectForm.getRawValue().reason).subscribe({
      next: (rejected) => {
        ref.processing.set(false);
        ref.close();
        this.decided.set(rejected);
        this.status.set(
          $localize`:@@accountMappingVersion.rejected:Version ${rejected.version}:version: of the account mapping of ${rejected.categoryCode}:category: rejected. It never becomes valid.`,
        );
      },
      error: (error: ProblemError) => {
        ref.processing.set(false);
        const onReason = (error.problem.errors ?? []).find((f) => f.field === 'reason');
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
  private refused(error: ProblemError, v: AccountMappingVersion): void {
    const { problem } = error;
    if (problem.type.endsWith('/valid-from-taken')) {
      this.alert.set(
        $localize`:@@accountMappingVersion.refused.taken:Approval refused: an approved version of ${v.categoryCode}:category: already starts in period ${v.validFromPeriod}:period:. Reject this version, or ask for it to be proposed again from another period.`,
      );
    } else if (problem.type.endsWith('/not-proposed')) {
      this.alert.set(
        $localize`:@@accountMappingVersion.refused.notProposed:Decision refused: this version is no longer proposed.`,
      );
      this.client.getAccountMappingVersion(v.versionId).subscribe({
        next: (current) => {
          this.decided.set(current);
          const when = localDateAndTime(current.decidedAt, this.locale, this.zone);
          const state =
            current.versionState === 'REJECTED'
              ? $localize`:@@accountMappingVersion.refused.rejectedBy:rejected`
              : $localize`:@@accountMappingVersion.refused.approvedBy:approved`;
          this.alert.set(
            $localize`:@@accountMappingVersion.refused.decided:Decision refused: this version is no longer proposed. It was ${state}:state: by ${current.decidedBy ?? ''}:user: on ${when.date}:date: at ${when.time}:time:.`,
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
