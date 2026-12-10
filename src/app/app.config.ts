import { provideHttpClient } from '@angular/common/http';
import { type ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';
import { DS_APPLICATION } from './design-system';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(),
    provideAnimationsAsync(),
    {
      provide: DS_APPLICATION,
      useValue: {
        title: $localize`:@@app.title:Depreciation app`,
        navigation: [
          { label: $localize`:@@app.navigation.fiscalPeriods:Fiscal periods`, route: '/fiscal-periods' },
          {
            label: $localize`:@@app.navigation.categoryParameters:Category parameters`,
            route: '/category-parameters',
          },
          { label: $localize`:@@app.navigation.accountMapping:Account mapping`, route: '/account-mapping' },
          { label: $localize`:@@app.navigation.auditTrail:Audit trail`, route: '/audit-trail' },
        ],
      },
    },
  ],
};
