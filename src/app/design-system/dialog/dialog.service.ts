import { Injectable, type TemplateRef, inject, signal } from '@angular/core';
import { MatDialog, type MatDialogRef } from '@angular/material/dialog';
import { Subject } from 'rxjs';

import { DsDialogComponent } from './dialog.component';

/** The inputs of a dialog (design system 3.6). */
export interface DsDialogOptions {
  title: string;
  kind?: 'form' | 'confirmation';
  message?: string;
  confirmLabel: string;
  confirmVariant?: 'primary' | 'danger';
  cancelLabel?: string;
  /** The fields of a form dialog. */
  content?: TemplateRef<unknown>;
}

/** An open dialog: its outcome, and `processing` to show progress until the backend answers. */
export class DsDialogRef {
  readonly processing = signal(false);
  private readonly confirmedSubject = new Subject<void>();
  private readonly cancelledSubject = new Subject<void>();
  readonly confirmed = this.confirmedSubject.asObservable();
  readonly cancelled = this.cancelledSubject.asObservable();

  constructor(private readonly material: MatDialogRef<DsDialogComponent>) {}

  /** Closes the dialog: the caller does so once the backend has answered. */
  close(): void {
    this.material.close();
  }

  confirm(): void {
    if (!this.processing()) this.confirmedSubject.next();
  }

  cancel(): void {
    if (this.processing()) return;
    this.cancelledSubject.next();
    this.material.close();
  }
}

export interface DsDialogData {
  options: Required<Omit<DsDialogOptions, 'content' | 'message'>> & Pick<DsDialogOptions, 'content' | 'message'>;
  ref: DsDialogRef;
}

/** Opens dialogs of the design system. Wraps the Material dialog. */
@Injectable({ providedIn: 'root' })
export class DsDialogService {
  private readonly dialog = inject(MatDialog);

  open(options: DsDialogOptions): DsDialogRef {
    const data: DsDialogData = {
      options: {
        kind: 'confirmation',
        confirmVariant: 'primary',
        cancelLabel: $localize`:@@ds.dialog.cancel:Cancel`,
        ...options,
      },
      ref: undefined as unknown as DsDialogRef,
    };
    const confirmation = data.options.kind === 'confirmation';
    const material = this.dialog.open(DsDialogComponent, {
      data,
      disableClose: true,
      autoFocus: confirmation ? '.ds-dialog-cancel button' : 'first-tabbable',
      restoreFocus: true,
      ariaDescribedBy: options.message ? 'ds-dialog-message' : null,
      width: '520px',
    });
    data.ref = new DsDialogRef(material);
    material.keydownEvents().subscribe((event) => {
      if (event.key === 'Escape') data.ref.cancel();
    });
    return data.ref;
  }
}
