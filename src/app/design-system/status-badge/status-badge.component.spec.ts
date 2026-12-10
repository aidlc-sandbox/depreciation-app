import { render, screen } from '@testing-library/angular';
import { axe } from 'jest-axe';

import { DsStatusBadgeComponent } from './status-badge.component';

describe('ds-status-badge', () => {
  it('always shows the state in words, with a shape for the kinds that need attention', async () => {
    const { container } = await render(
      `<ds-status-badge label="Draft" />
       <ds-status-badge kind="in-progress" label="Pending approval" />
       <ds-status-badge kind="success" label="Posted" size="small" />
       <ds-status-badge kind="warning" label="On hold" />
       <ds-status-badge kind="error" label="Rejected" />`,
      { imports: [DsStatusBadgeComponent] },
    );
    for (const label of ['Draft', 'Pending approval', 'Posted', 'On hold', 'Rejected']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(container.querySelectorAll('.ds-badge-icon')).toHaveLength(3);
    expect(container.querySelector('.ds-badge-small')).toBeTruthy();
    expect(container.querySelector('[tabindex="0"]')).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });
});
