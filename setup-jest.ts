import '@angular/localize/init';
import { setupZoneTestEnv } from 'jest-preset-angular/setup-env/zone';
import { toHaveNoViolations } from 'jest-axe';

setupZoneTestEnv();
expect.extend(toHaveNoViolations);

// jsdom cannot parse some modern CSS of Angular Material; the styles do not matter to the tests.
const consoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  if ((args[0] as { message?: unknown } | null)?.message === 'Could not parse CSS stylesheet') return;
  consoleError(...args);
};
