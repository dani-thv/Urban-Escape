import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default [
  { ignores: ['dist/**', '.netlify/**'] },
  { ...js.configs.recommended, files: ['**/*.{js,cjs}'] },
  {
    files: ['src/**/*.js'],
    languageOptions: { globals: globals.browser }
  },
  {
    files: ['netlify/**/*.{js,cjs}', '*.js'],
    languageOptions: { globals: globals.node }
  },
  ...tseslint.configs.recommended.map(config => ({
    ...config,
    files: ['**/*.ts']
  }))
];
