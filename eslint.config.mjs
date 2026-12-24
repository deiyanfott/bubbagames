// ESLint flat config. Rules follow the Google TypeScript Style Guide (see
// .claude/rules/code-style.md). typescript-eslint's strict configs can change in minor
// releases, so review lint failures after upgrading it.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export const config = tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: globals.browser,
    },
    rules: {
      // Google style: === everywhere, but `== null` may match null and undefined together.
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'prefer-const': 'error',
      // Log through src/log.ts instead (ADR 0010).
      'no-console': 'error',
      // Google style: named exports only, no namespaces.
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ExportDefaultDeclaration',
          message: 'Use named exports (Google TS style).',
        },
      ],
      '@typescript-eslint/no-namespace': 'error',
      '@typescript-eslint/naming-convention': [
        'error',
        { selector: 'typeLike', format: ['PascalCase'] },
        { selector: 'enumMember', format: ['UPPER_CASE'] },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      // Parameters a subclass must accept but doesn't use start with an underscore.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // Numbers in template strings (`${score}`) are safe and common in game text.
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    // Plain JS/ESM config and hook scripts are not part of a TS project.
    files: ['**/*.mjs', '**/*.js', '**/*.cjs'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
  {
    // The log module is the one place that mirrors entries to the console (dev builds only).
    files: ['src/log.ts'],
    rules: { 'no-console': 'off' },
  },
  {
    // Tool config files (Vite, Vitest, Playwright) must use a default export.
    files: ['*.config.ts'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    // Playwright's own `test` ignores E2E_FRAME_MS. The production build has nothing to slow down.
    files: ['tests/e2e/**/*.spec.ts'],
    ignores: ['tests/e2e/production.spec.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          name: '@playwright/test',
          importNames: ['test'],
          message: 'Import test from ./fixtures, so E2E_FRAME_MS works.',
        },
      ],
    },
  },
  prettier,
);

// ESLint loads the default export. This config file is the one place that needs it.
// eslint-disable-next-line no-restricted-syntax
export default config;
