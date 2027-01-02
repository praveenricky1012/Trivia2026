import react from 'eslint-plugin-react';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
export default [
  { files: ['src/**/*.{js,jsx}'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser, __PREVIEW__: 'readonly', __PUBLIC_URL__: 'readonly', __VERSION__: 'readonly' } },
    plugins: { react, 'react-hooks': hooks }, settings: { react: { version: '18' } },
    rules: { 'no-undef': 'error', 'no-unused-vars': ['warn', { args: 'none' }], 'react/jsx-uses-vars': 'error', 'react/jsx-uses-react': 'error', 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'warn', 'no-dupe-keys': 'error', 'no-unreachable': 'error' } },
  { files: ['server/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.serviceworker, WebSocketPair: 'readonly', WebSocketRequestResponsePair: 'readonly' } },
    rules: { 'no-undef': 'error', 'no-unused-vars': ['warn', { args: 'none' }], 'no-dupe-keys': 'error', 'no-unreachable': 'error', 'no-eval': 'error', 'no-new-func': 'error', 'no-implied-eval': 'error' } },
  { files: ['scripts/**/*.mjs', 'build.mjs', 'test/**/*.mjs'], languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: globals.node }, rules: { 'no-undef': 'error', 'no-unused-vars': 'warn' } },
];
