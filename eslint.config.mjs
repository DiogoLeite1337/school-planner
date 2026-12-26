/* The source files share one scope (see src/files.txt), so ESLint gets the names of all top-level declarations as known names. */
import fs from 'node:fs';
import js from '@eslint/js';
import globals from 'globals';
import * as espree from 'espree';

const files = fs
  .readFileSync('src/files.txt', 'utf8')
  .split('\n')
  .filter(l => l.endsWith('.js') && !l.startsWith('#'));

/* every name declared at the top level of a file, also from { a, b } = … */
const namesIn = p =>
  !p
    ? []
    : p.type === 'Identifier'
      ? [p.name]
      : p.type === 'ObjectPattern'
        ? p.properties.flatMap(x => namesIn(x.value || x.argument))
        : p.type === 'ArrayPattern'
          ? p.elements.flatMap(namesIn)
          : namesIn(p.left || p.argument);

const shared = {};
for (const file of files) {
  for (const node of espree.parse(fs.readFileSync('src/' + file, 'utf8'), { ecmaVersion: 2024 }).body) {
    const names = node.type === 'VariableDeclaration' ? node.declarations.flatMap(d => namesIn(d.id)) : node.id ? [node.id.name] : [];
    for (const n of names) {
      if (shared[n]) throw new Error(`${n} is declared twice (${file})`);
      shared[n] = node.kind === 'const' ? 'readonly' : 'writable'; // changing a const of another file is an error
    }
  }
}

export default [
  { ignores: ['dist/', 'vendor/', 'node_modules/', 'src-tauri/', 'tests/'] },
  js.configs.recommended,
  { files: ['scripts/**'], languageOptions: { globals: globals.node } },
  {
    files: ['src/**/*.js'],
    languageOptions: { sourceType: 'script', ecmaVersion: 2024, globals: { ...globals.browser, ...shared } },
    rules: {
      'no-unused-vars': ['error', { vars: 'local', args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-redeclare': 'off', // the shared names are declared in one of the files
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-useless-assignment': 'off', // let title = ''; is a clear start value
      'no-useless-escape': 'off', // <\\/script> is needed: the code sits in a <script> itself
      'no-control-regex': 'off',
      'no-misleading-character-class': 'off',
      'no-var': 'error',
      // no prefer-const: a let at the top of a file is often changed in another file, which ESLint cannot see
      eqeqeq: ['error', 'always', { null: 'ignore' }],
    },
  },
];
