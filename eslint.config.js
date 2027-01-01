const js = require('@eslint/js');
const tseslint = require('@typescript-eslint/eslint-plugin');
const tsParser = require('@typescript-eslint/parser');
const react = require('eslint-plugin-react');
const prettier = require('eslint-plugin-prettier/recommended');
const globals = require('globals');

module.exports = [
  react.configs.flat.recommended,
  react.configs.flat['jsx-runtime'],
  ...tseslint.configs['flat/recommended'],
  prettier,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      parser: tsParser,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
    },
    settings: { react: { version: '19.0' } },
    rules: {
      ...js.configs.recommended.rules,
      // TypeScript already reports these.
      'no-undef': 'off',
      'no-unused-vars': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-namespace': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  },
];
