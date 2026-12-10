import { InjectionToken } from '@angular/core';

/** Where the depreciation-service API is served from: a reverse proxy path, or a full URL. */
export const DEPRECIATION_SERVICE_URL = new InjectionToken<string>('DEPRECIATION_SERVICE_URL', {
  factory: () => '/api/depreciation-service',
});
