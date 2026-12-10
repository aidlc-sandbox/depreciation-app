import { InjectionToken } from '@angular/core';

/**
 * The time zone times are shown in (DEP-BR-123): `undefined` is the user's local time, as the
 * browser knows it. A value such as `+0200` fixes it, which tests use to be independent of the runner.
 */
export const LOCAL_TIME_ZONE = new InjectionToken<string | undefined>('LOCAL_TIME_ZONE', {
  factory: () => undefined,
});
