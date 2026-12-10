import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

import { DsButtonComponent } from '../button/button.component';
import type { DsDialogData } from './dialog.service';

/** Design system 3.6: the body of a dialog opened by `DsDialogService`. */
@Component({
  selector: 'ds-dialog',
  imports: [NgTemplateOutlet, MatDialogModule, DsButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './dialog.component.css',
  templateUrl: './dialog.component.html',
})
export class DsDialogComponent {
  protected readonly data = inject<DsDialogData>(MAT_DIALOG_DATA);
}
