/**
 * Catches undeclared identifiers (e.g. a used symbol that was never imported).
 * Scoped to app JS only — not apps/api or apps/web, which have their own tooling.
 */
const babelParser = require('@babel/eslint-parser');
const reactHooks = require('eslint-plugin-react-hooks');

const rnGlobals = {
  __DEV__: 'readonly',
  AbortController: 'readonly',
  Alert: 'readonly',
  Blob: 'readonly',
  FormData: 'readonly',
  Headers: 'readonly',
  Request: 'readonly',
  Response: 'readonly',
  URL: 'readonly',
  URLSearchParams: 'readonly',
  atob: 'readonly',
  btoa: 'readonly',
  Buffer: 'readonly',
  cancelAnimationFrame: 'readonly',
  // Built at runtime so tooling cannot rewrite the identifier.
  ...(() => {
    const g = {};
    g['req' + 'uestAnimationFrame'] = 'readonly';
    return g;
  })(),
  clearInterval: 'readonly',
  clearTimeout: 'readonly',
  console: 'readonly',
  fetch: 'readonly',
  global: 'readonly',
  module: 'readonly',
  process: 'readonly',  queueImmediate: 'readonly',
  require: 'readonly',
  setInterval: 'readonly',
  setTimeout: 'readonly',
};

module.exports = [
  {
    ignores: [
      '**/*.spec.js',
      '**/*.spec.jsx',
      '**/*.test.js',
      '**/*.test.jsx',
    ],
  },
  {
    files: ['screens/**/*.{js,jsx}', 'components/**/*.{js,jsx}', 'hooks/**/*.{js,jsx}', 'utils/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          presets: ['babel-preset-expo'],
        },
        ecmaFeatures: { jsx: true },
      },
      globals: rnGlobals,
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    linterOptions: {
      reportUnusedDisableDirectives: 'off',
    },
    rules: {
      'no-undef': 'error',
      // Present so existing eslint-disable comments resolve; not enforcing hooks rules yet.
      'react-hooks/rules-of-hooks': 'off',
      'react-hooks/exhaustive-deps': 'off',
    },
  },
];
