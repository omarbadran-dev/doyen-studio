import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['fixtures/**', 'tasks/*/solution/**', 'results/**', 'node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Plain Node scripts: no type information, so the runtime globals are declared here.
    files: ['scripts/**/*.mjs', 'plugin/scripts/**/*.mjs', 'plugin/test/**/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly', URL: 'readonly' } },
  },
);
