import { provideRouter } from '@angular/router';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { DS_APPLICATION, DsPageLayoutComponent } from './page-layout.component';

const APPLICATION = {
  provide: DS_APPLICATION,
  useValue: { title: 'Fixed Assets', navigation: [{ label: 'Runs', route: '/runs' }] },
};

describe('ds-page-layout', () => {
  it('frames a page with landmarks, one h1, its slots and the document title', async () => {
    const { container } = await render(
      `<ds-page-layout pageTitle="Run LE01 2026-P04" [breadcrumbs]="[{ label: 'Runs', route: '/runs' }]" backLink="/runs">
         <div slot="actions"><button type="button">Return to accountant</button></div>
         <div slot="filters"><p>Filters</p></div>
         <div slot="message"><p role="status">Run released.</p></div>
         <div slot="content"><section><h2>Summary</h2></section></div>
       </ds-page-layout>`,
      { imports: [DsPageLayoutComponent], providers: [provideRouter([]), APPLICATION] },
    );
    const heading = screen.getByRole('heading', { level: 1, name: 'Run LE01 2026-P04' });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('banner').textContent).toContain('Fixed Assets');
    expect(screen.getByRole('navigation', { name: 'Application' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Breadcrumbs' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe('/runs');
    expect(screen.getByRole('main').querySelector('.ds-page-actions')?.textContent).toContain('Return to accountant');
    expect(screen.getByRole('status').textContent).toBe('Run released.');
    expect(document.activeElement).toBe(heading);
    expect(document.title).toBe('Run LE01 2026-P04 – Fixed Assets');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('skips to the content', async () => {
    await render(`<ds-page-layout pageTitle="Runs"><div slot="content"><p>None</p></div></ds-page-layout>`, {
      imports: [DsPageLayoutComponent],
      providers: [provideRouter([]), APPLICATION],
    });
    expect(screen.queryByRole('navigation', { name: 'Breadcrumbs' })).toBeNull();
    await userEvent.click(screen.getByRole('link', { name: 'Skip to content' }));
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });
});
