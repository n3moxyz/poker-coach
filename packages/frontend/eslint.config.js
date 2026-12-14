import hooks from 'eslint-plugin-react-hooks';
import parser from '@typescript-eslint/parser';

export default [
  { ignores: ['dist/**', 'node_modules/**'] },
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { parser },
    plugins: { 'react-hooks': hooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'no-debugger': 'error',
      'no-console': ['error', { allow: ['error', 'warn'] }],
      'no-dupe-keys': 'error',
      'no-duplicate-case': 'error',
      'no-fallthrough': 'error',
      'no-unreachable': 'error',
      'no-unsafe-finally': 'error',
      'no-constant-condition': 'error',
      'no-async-promise-executor': 'error',
      'no-self-assign': 'error',
      'eqeqeq': ['error', 'always', { null: 'ignore' }],
    },
  },
];
