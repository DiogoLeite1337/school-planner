/* Makes the original Scratch 3 files of the planner: vendor/scratch-blocks.min.js, scratch-original.json, scratch-fonts.json.
   Only needed to take a newer version of Scratch; the results are in the repository.

     mkdir /tmp/scratch && cd /tmp/scratch && npm init -y
     npm install --ignore-scripts scratch-blocks@2.2.27 scratch-render-fonts@1.0.262 scratch-vm@4.8.115 scratch-l10n@4.0.46 esbuild
     pip install fonttools brotli
     node …/scripts/scratch/build.mjs /tmp/scratch

   The versions are chosen for their licences (vendor/LICENSES-scratch.txt): scratch-vm and scratch-l10n are BSD up to these
   versions and AGPL after them. The Scratch cat, the name and the logo are trademarks: they are not in these files. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const FROM = path.resolve(process.argv[2] || '.'),
  HERE = path.dirname(new URL(import.meta.url).pathname),
  VENDOR = path.join(HERE, '../../vendor'),
  need = createRequire(path.join(FROM, 'package.json'));
const pkg = (name, f) => path.join(FROM, 'node_modules', name, f);
const svg = text => 'data:image/svg+xml;base64,' + Buffer.from(text).toString('base64');

/* ---------- the blocks: the library of Scratch, without the toolbox languages and code generators ---------- */
const { build } = need('esbuild');
const texts = need('scratch-l10n/locales/blocks-msgs.js');
await build({
  stdin: {
    contents: `export { inject, Xml, utils, defineBlocksWithJsonArray, renderManagement, ScratchMsgs, Blocks, Events, Theme } from ${JSON.stringify(pkg('scratch-blocks', 'src/index.ts'))};`,
    resolveDir: FROM,
  },
  bundle: true,
  minify: true,
  format: 'iife',
  globalName: 'ScratchBlocks',
  target: 'es2020',
  legalComments: 'none',
  outfile: path.join(VENDOR, 'scratch-blocks.min.js'),
  plugins: [
    {
      name: 'less',
      setup(b) {
        b.onResolve({ filter: /^scratch-l10n/ }, () => ({ path: 'texts', namespace: 'less' }));
        b.onResolve({ filter: /^blockly\/(javascript|python|php|lua|dart)$|(javascript|python|php|lua|dart)_compressed/ }, () => ({ path: 'empty', namespace: 'less' }));
        b.onLoad({ filter: /.*/, namespace: 'less' }, a => ({
          contents: `module.exports = ${a.path === 'texts' ? JSON.stringify({ de: (texts.default || texts).de }) : '{}'}`,
        }));
      },
    },
  ],
});

/* ---------- pictures inside the blocks, and the blocks of the extensions (pen, music …) with their German texts ---------- */
const media = Object.fromEntries(
  ['green-flag.svg', 'repeat.svg', 'rotate-left.svg', 'rotate-right.svg', 'dropdown-arrow.svg'].map(f => [
    f,
    svg(fs.readFileSync(pkg('scratch-blocks', 'media/' + f), 'utf8')),
  ]),
);
const extensions = JSON.parse(execFileSync(process.execPath, [path.join(HERE, 'extensions.cjs'), FROM], { maxBuffer: 1e8 }).toString());
fs.writeFileSync(path.join(VENDOR, 'scratch-original.json'), JSON.stringify({ media, ...extensions }));

/* ---------- the fonts of the costume editor, in a smaller file format ---------- */
execFileSync('python3', [path.join(HERE, 'fonts.py'), pkg('scratch-render-fonts', 'src'), path.join(VENDOR, 'scratch-fonts.json')], { stdio: 'inherit' });
