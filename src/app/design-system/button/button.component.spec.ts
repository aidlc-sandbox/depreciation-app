import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { DsButtonComponent } from './button.component';

describe('ds-button', () => {
  it('emits clicked on activation, and is accessible in each variant', async () => {
    const clicked = jest.fn();
    const { container } = await render(
      `<ds-button variant="primary" (clicked)="clicked()">Post entries</ds-button>
       <ds-button>Cancel</ds-button>
       <ds-button variant="danger">Reverse journal</ds-button>`,
      { imports: [DsButtonComponent], componentProperties: { clicked } },
    );
    await userEvent.click(screen.getByRole('button', { name: 'Post entries' }));
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Reverse journal' }).className).toContain('ds-button-danger');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('stays focusable but emits nothing while disabled or loading', async () => {
    const clicked = jest.fn();
    const { container } = await render(
      `<ds-button disabled (clicked)="clicked()">Approve invoice</ds-button>
       <ds-button variant="primary" loading (clicked)="clicked()">Post entries</ds-button>`,
      { imports: [DsButtonComponent], componentProperties: { clicked } },
    );
    const disabled = screen.getByRole('button', { name: 'Approve invoice' });
    expect(disabled.getAttribute('aria-disabled')).toBe('true');
    disabled.focus();
    expect(document.activeElement).toBe(disabled);
    await userEvent.click(disabled);
    await userEvent.click(screen.getByRole('button', { name: /Post entries/ }));
    expect(clicked).not.toHaveBeenCalled();
    expect(screen.getByText('in progress')).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('names an icon-only button by ariaLabel', async () => {
    const { container } = await render(`<ds-button icon="delete" ariaLabel="Delete draft" />`, {
      imports: [DsButtonComponent],
    });
    expect(screen.getByRole('button', { name: 'Delete draft' })).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('fails in development when an icon-only button has no ariaLabel', async () => {
    await expect(render(`<ds-button icon="delete" />`, { imports: [DsButtonComponent] })).rejects.toThrow(
      'ds-button: an icon-only button needs ariaLabel',
    );
  });
});
