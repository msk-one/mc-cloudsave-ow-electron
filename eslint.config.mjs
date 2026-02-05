import tseslint from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import importPlugin from 'eslint-plugin-import';

const rootDir = process.cwd();

export default [
  {
    files: ['**/*.ts', '**/*.tsx'],
    ignores: ['**/dist/**', '**/build/**', '**/node_modules/**'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        tsconfigRootDir: rootDir
      }
    },
    plugins: {
      '@typescript-eslint': tseslint,
      import: importPlugin
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off'
    }
  }
];
