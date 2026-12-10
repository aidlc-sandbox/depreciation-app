import { ChangeDetectionStrategy, Component, booleanAttribute, computed, input, output } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { type FormControl, ReactiveFormsModule, type ValidationErrors } from '@angular/forms';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { map, startWith, switchMap } from 'rxjs';

export type DsFieldType = 'text' | 'number' | 'amount' | 'date' | 'select' | 'textarea';

export interface DsOption {
  value: unknown;
  label: string;
}

let nextId = 0;

/** Design system 3.2: one labelled input with hint and validation messages. Wraps the Material form field. */
@Component({
  selector: 'ds-form-field',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatDatepickerModule],
  providers: [provideNativeDateAdapter()],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './form-field.component.css',
  templateUrl: './form-field.component.html',
})
export class DsFormFieldComponent {
  readonly label = input.required<string>();
  readonly control = input.required<FormControl>();
  readonly type = input<DsFieldType>('text');
  readonly required = input(false, { transform: booleanAttribute });
  readonly hint = input<string | null>(null);
  readonly options = input<readonly DsOption[]>([]);
  readonly currency = input<string | null>(null);
  readonly min = input<number | Date | null>(null);
  readonly max = input<number | Date | null>(null);
  readonly errorMessages = input<Readonly<Record<string, string>>>({});
  readonly readonly = input(false, { transform: booleanAttribute });

  readonly blurred = output<void>();

  protected readonly labelId = `ds-form-field-label-${nextId++}`;
  protected readonly fullLabel = computed(() =>
    this.required() ? $localize`:@@ds.formField.required:${this.label()}:label: (required)` : this.label(),
  );

  private readonly state = toSignal(
    toObservable(this.control).pipe(
      switchMap((control) =>
        control.events.pipe(
          startWith(null),
          map(() => ({ errors: control.errors, value: control.value as unknown })),
        ),
      ),
    ),
    { initialValue: { errors: null, value: null } },
  );

  protected readonly value = computed(() => String(this.state().value ?? ''));
  protected readonly error = computed(() => messageFor(this.state().errors, this.errorMessages(), this.label()));
}

/** The message of the first error: the application's own, or the standard text. */
export function messageFor(
  errors: ValidationErrors | null,
  messages: Readonly<Record<string, string>>,
  label: string,
): string | null {
  const key = errors ? Object.keys(errors)[0] : undefined;
  if (key === undefined || errors === null) return null;
  const own = messages[key];
  if (own !== undefined) return own;
  const detail = errors[key] as Record<string, unknown> | null;
  switch (key) {
    case 'required':
      return $localize`:@@ds.formField.error.required:Enter the ${label.toLowerCase()}:label:.`;
    case 'maxlength':
      return $localize`:@@ds.formField.error.maxlength:Enter at most ${detail?.['requiredLength']}:max: characters.`;
    case 'min':
      return $localize`:@@ds.formField.error.min:Enter ${detail?.['min']}:min: or more.`;
    case 'max':
      return $localize`:@@ds.formField.error.max:Enter ${detail?.['max']}:max: or less.`;
    default:
      return typeof errors[key] === 'string'
        ? (errors[key] as string)
        : $localize`:@@ds.formField.error.other:Check the ${label.toLowerCase()}:label:.`;
  }
}
