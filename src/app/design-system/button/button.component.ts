import { NgTemplateOutlet } from '@angular/common';
import {
  type AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  booleanAttribute,
  computed,
  input,
  isDevMode,
  output,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

export type DsButtonVariant = 'primary' | 'secondary' | 'danger';

/** Design system 3.1: triggers an action. Wraps the Material button. */
@Component({
  selector: 'ds-button',
  imports: [NgTemplateOutlet, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './button.component.css',
  templateUrl: './button.component.html',
})
export class DsButtonComponent implements AfterViewInit {
  readonly variant = input<DsButtonVariant>('secondary');
  readonly type = input<'button' | 'submit'>('button');
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });
  readonly icon = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);

  readonly clicked = output<void>();

  protected readonly blocked = computed(() => this.disabled() || this.loading());
  private readonly label = viewChild<ElementRef<HTMLElement>>('label');

  ngAfterViewInit(): void {
    const text = this.label()?.nativeElement.textContent?.trim() ?? '';
    if (isDevMode() && this.icon() && !this.ariaLabel() && text === '') {
      throw new Error('ds-button: an icon-only button needs ariaLabel');
    }
  }

  protected activate(): void {
    if (!this.blocked()) this.clicked.emit();
  }
}
