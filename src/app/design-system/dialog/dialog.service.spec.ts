import { ApplicationRef, ChangeDetectionStrategy, Component, type TemplateRef, inject, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { screen, waitFor } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { DsDialogService } from './dialog.service';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-template #fields><label>Comment <textarea></textarea></label></ng-template>',
})
class HostComponent {
  readonly dialogs = inject(DsDialogService);
  readonly fields = viewChild.required<TemplateRef<unknown>>('fields');
}

function setUp(): HostComponent {
  TestBed.configureTestingModule({ providers: [provideNoopAnimations()] });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  return fixture.componentInstance;
}

describe('DsDialogService', () => {
  afterEach(() => document.body.querySelectorAll('.cdk-overlay-container').forEach((e) => e.remove()));

  it('confirms an irreversible action, with Cancel focused first and progress until the answer', async () => {
    const host = setUp();
    const ref = host.dialogs.open({
      title: 'Release run',
      message: 'Release version 2 of the run of LE01 for 2026-P04: 1,284 profiles, total 42,214.58 EUR?',
      confirmLabel: 'Release run',
      confirmVariant: 'danger',
    });
    const confirmed = jest.fn();
    ref.confirmed.subscribe(confirmed);
    const dialog = await screen.findByRole('dialog', { name: 'Release run' });
    await waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe('Cancel'));
    expect(dialog.getAttribute('aria-describedby')).toBe('ds-dialog-message');
    expect(await axe(dialog)).toHaveNoViolations();

    await userEvent.click(screen.getByRole('button', { name: 'Release run' }));
    expect(confirmed).toHaveBeenCalledTimes(1);
    ref.processing.set(true);
    TestBed.inject(ApplicationRef).tick();
    await userEvent.click(screen.getByRole('button', { name: /Release run/ }));
    await userEvent.keyboard('{Escape}');
    expect(confirmed).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog')).toBeTruthy();

    ref.close();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('cancels a form dialog with Cancel or Escape', async () => {
    const host = setUp();
    const first = host.dialogs.open({
      title: 'Return run',
      kind: 'form',
      confirmLabel: 'Return run',
      content: host.fields(),
    });
    const cancelled = jest.fn();
    first.cancelled.subscribe(cancelled);
    expect(await screen.findByRole('textbox', { name: 'Comment' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const second = host.dialogs.open({ title: 'Return run', kind: 'form', confirmLabel: 'Return run' });
    second.cancelled.subscribe(cancelled);
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(cancelled).toHaveBeenCalledTimes(2);
  });
});
