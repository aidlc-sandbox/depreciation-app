// @ts-check
// ESLint of depreciation-app (FCO-013), with the design system rules of FDS-004: outside
// src/app/design-system/, no import of Angular Material or the CDK and no `mat-` element or
// attribute in a template (FDS-002). These rules are not disabled, inline or here (FDS-004).
import eslint from '@eslint/js';
import angular from 'angular-eslint';
import tseslint from 'typescript-eslint';

// The application's component prefix (FCO-009), set by the rename script.
const PREFIX = 'depreciation';
const DESIGN_SYSTEM = 'src/app/design-system/**';
const FDS_002 = 'Use the ds- components of the design system, never Angular Material or the CDK (FDS-002).';

export default tseslint.config(
  {
    ignores: [
      'dist/',
      'coverage/',
      '.angular/',
      'node_modules/',
      'design-system/',
      'src/app/**/*.api.ts',
      'rename*.ts',
    ],
  },
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      ...tseslint.configs.recommended,
      ...tseslint.configs.stylistic,
      ...angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-selector': ['error', { type: 'element', prefix: PREFIX, style: 'kebab-case' }],
      '@angular-eslint/directive-selector': ['error', { type: 'attribute', prefix: PREFIX, style: 'camelCase' }],
      '@angular-eslint/component-class-suffix': ['error', { suffixes: ['Component', 'Page'] }],
      '@angular-eslint/prefer-on-push-component-change-detection': 'error',
      '@angular-eslint/component-max-inline-declarations': ['error', { styles: 0 }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@angular/material', '@angular/material/*', '@angular/cdk', '@angular/cdk/*'], message: FDS_002 },
          ],
        },
      ],
    },
  },
  {
    files: [`${DESIGN_SYSTEM}/*.ts`],
    rules: {
      '@angular-eslint/component-selector': ['error', { type: 'element', prefix: 'ds', style: 'kebab-case' }],
      'no-restricted-imports': 'off',
    },
  },
  {
    files: ['**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
    rules: {
      '@angular-eslint/template/prefer-control-flow': 'error',
      'no-restricted-syntax': [
        'error',
        { selector: 'Element[name=/^mat-/]', message: FDS_002 },
        { selector: ':matches(TextAttribute, BoundAttribute, BoundEvent)[name=/^mat[A-Z-]/]', message: FDS_002 },
        {
          selector: 'TextAttribute[name="style"]',
          message: 'Style with the design tokens in the component stylesheet (FDS-003).',
        },
      ],
    },
  },
  {
    files: [`${DESIGN_SYSTEM}/*.html`],
    rules: { 'no-restricted-syntax': 'off' },
  },
);
