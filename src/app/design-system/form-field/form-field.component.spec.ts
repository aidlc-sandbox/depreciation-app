import { FormControl, Validators } from '@angular/forms';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { DsFormFieldComponent, messageFor } from './form-field.component';

describe('ds-form-field', () => {
  it('labels the control, marks it required and shows the error only once touched', async () => {
    const control = new FormControl('', { validators: Validators.required });
    const blurred = jest.fn();
    const { container, fixture } = await render(
      `<ds-form-field label="Acquisition date" hint="The day the asset was bought." required [control]="control" (blurred)="blurred()" />`,
      { imports: [DsFormFieldComponent], componentProperties: { control, blurred } },
    );
    const input = screen.getByLabelText('Acquisition date (required)');
    expect(screen.queryByText('Enter the acquisition date.')).toBeNull();
    expect(screen.getByText('The day the asset was bought.')).toBeTruthy();
    await userEvent.click(input);
    await userEvent.tab();
    fixture.detectChanges();
    expect(blurred).toHaveBeenCalled();
    expect(await screen.findByText('Enter the acquisition date.')).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows the application message for a validator, and an error set by the backend', async () => {
    const control = new FormControl('x'.repeat(5), { validators: Validators.maxLength(3) });
    control.markAsTouched();
    const { fixture } = await render(
      `<ds-form-field label="Name" [control]="control" [errorMessages]="{ maxlength: 'Keep the name short.' }" />`,
      { imports: [DsFormFieldComponent], componentProperties: { control } },
    );
    expect(await screen.findByText('Keep the name short.')).toBeTruthy();
    control.setValue('ab');
    control.setErrors({ server: 'The name is taken.' });
    fixture.detectChanges();
    expect(await screen.findByText('The name is taken.')).toBeTruthy();
  });

  it('offers the options of a select, an amount with its currency, a date and a text area', async () => {
    const { container } = await render(
      `<ds-form-field label="Category" type="select" [options]="options" [control]="category" />
       <ds-form-field label="Cost" type="amount" currency="EUR" [control]="cost" />
       <ds-form-field label="Count" type="number" [min]="1" [max]="9" [control]="count" />
       <ds-form-field label="In service from" type="date" [control]="date" />
       <ds-form-field label="Comment" type="textarea" [control]="comment" />`,
      {
        imports: [DsFormFieldComponent],
        componentProperties: {
          options: [
            { value: 'BLDG', label: 'Buildings' },
            { value: 'VEHL', label: 'Vehicles' },
          ],
          category: new FormControl('BLDG'),
          cost: new FormControl('1200.00'),
          count: new FormControl(2),
          date: new FormControl(null),
          comment: new FormControl(''),
        },
      },
    );
    expect(screen.getByText('EUR')).toBeTruthy();
    expect(screen.getByLabelText('Cost').getAttribute('inputmode')).toBe('decimal');
    expect(screen.getByLabelText('Count').getAttribute('max')).toBe('9');
    expect(screen.getByLabelText('Comment').tagName).toBe('TEXTAREA');
    expect(screen.getByRole('combobox', { name: 'Category' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open calendar' })).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows a read-only value as focusable text', async () => {
    const { container } = await render(`<ds-form-field label="Legal entity" readonly [control]="control" />`, {
      imports: [DsFormFieldComponent],
      componentProperties: { control: new FormControl('LE01') },
    });
    const value = screen.getByText('LE01');
    expect(value.getAttribute('tabindex')).toBe('0');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('messageFor', () => {
  it('gives the standard texts', () => {
    expect(messageFor(null, {}, 'Name')).toBeNull();
    expect(messageFor({ min: { min: 1 } }, {}, 'Count')).toBe('Enter 1 or more.');
    expect(messageFor({ max: { max: 9 } }, {}, 'Count')).toBe('Enter 9 or less.');
    expect(messageFor({ maxlength: { requiredLength: 100 } }, {}, 'Name')).toBe('Enter at most 100 characters.');
    expect(messageFor({ pattern: { requiredPattern: 'x' } }, {}, 'Code')).toBe('Check the code.');
  });
});
