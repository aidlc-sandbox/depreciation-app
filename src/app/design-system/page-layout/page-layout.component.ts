import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  InjectionToken,
  ViewEncapsulation,
  afterNextRender,
  effect,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { MatToolbarModule } from '@angular/material/toolbar';

export interface DsLink {
  label: string;
  route: string;
}

/** The application's name and navigation, shown by every page layout. */
export interface DsApplication {
  title: string;
  navigation: readonly DsLink[];
}

export const DS_APPLICATION = new InjectionToken<DsApplication>('DS_APPLICATION');

/**
 * Design system 3.4: the frame of every routed page. Wraps the Material toolbar. Slots are the
 * children marked `slot="actions"`, `slot="filters"`, `slot="message"` and `slot="content"`.
 */
@Component({
  selector: 'ds-page-layout',
  imports: [RouterLink, MatToolbarModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  styleUrl: './page-layout.component.css',
  templateUrl: './page-layout.component.html',
})
export class DsPageLayoutComponent {
  protected readonly application = inject(DS_APPLICATION);
  private readonly titleService = inject(Title);

  readonly pageTitle = input.required<string>();
  readonly breadcrumbs = input<readonly DsLink[]>([]);
  readonly backLink = input<string | null>(null);

  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  constructor() {
    effect(() => this.titleService.setTitle(`${this.pageTitle()} – ${this.application.title}`));
    afterNextRender(() => this.title().nativeElement.focus());
  }

  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
