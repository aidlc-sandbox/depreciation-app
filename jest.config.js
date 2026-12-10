// Jest with jest-preset-angular (FCO-012). The run fails below 80 % line coverage of the whole
// application (DEL-007 is cut in the sandbox: see README.md).
/** @type {import('jest').Config} */
export default {
  preset: 'jest-preset-angular',
  setupFilesAfterEnv: ['<rootDir>/setup-jest.ts'],
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/src'],
  collectCoverageFrom: [
    'src/app/**/*.ts',
    '!src/app/**/*.spec.ts',
    '!src/app/**/*.api.ts',
    '!src/app/**/*.routes.ts',
    '!src/app/app.config.ts',
  ],
  coverageReporters: ['text-summary', 'lcov', 'json-summary'],
  coverageThreshold: {
    global: { lines: 80 },
  },
};
