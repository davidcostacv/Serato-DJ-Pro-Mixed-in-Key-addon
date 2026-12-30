import js from '@eslint/js';
import globals from 'globals';
export default [
  { ignores: ['dist', 'mockups', 'probe', 'node_modules'] },
  js.configs.recommended,
  { files: ['src/**', 'test/**'], languageOptions: { globals: globals.node } },
  { files: ['ui/**'], languageOptions: { globals: globals.browser } },
];
