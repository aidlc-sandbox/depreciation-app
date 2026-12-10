import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatChipsModule } from '@angular/material/chips';

export type DsStatusKind = 'neutral' | 'in-progress' | 'success' | 'warning' | 'error';

/** The value of a `status` column of `ds-table`, and the inputs of a badge. */
export interface DsStatus {
  kind: DsStatusKind;
  label: string;
}

/** Design system 3.5: the state of a business object, always in words. Wraps the Material chip. */
@Component({
  selector: 'ds-status-badge',
  imports: [MatChipsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './status-badge.component.css',
  templateUrl: './status-badge.component.html',
})
export class DsStatusBadgeComponent {
  readonly kind = input<DsStatusKind>('neutral');
  readonly label = input.required<string>();
  readonly size = input<'default' | 'small'>('default');
}
