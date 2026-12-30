/* The Scratch runner and the Scratch checks of the planner as a module for the tests */
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const src = path.join(__dirname, '../../src');
const read = f => fs.readFileSync(path.join(src, f), 'utf8');
/* one function or constant out of a file */
const pick = (f, name) => {
  const text = read(f),
    at = text.search(new RegExp(`^(?:const|function) ${name}\\b`, 'm')),
    rest = text.slice(at);
  const end = rest.search(/\n(?=\S)(?![\])}])/);
  return end < 0 ? rest : rest.slice(0, end);
};
module.exports = vm.runInThisContext(
  [
    'let nr = 0; const uid = () => "id" + ++nr; const sum = a => a.reduce((x, y) => x + y, 0);',
    pick('scratch/render.js', 'sbPayload'),
    pick('scratch/render.js', 'sbList'),
    pick('scratch/labels.js', 'SB_MENU_OPS'),
    pick('import/names.js', 'normName'),
    pick('import/names.js', 'lev'),
    ...['values', 'shapes', 'player', 'blocks'].map(f => read(`scratch/play/${f}.js`)),
    ...['film', 'facts', 'check', 'suggest'].map(f => read(`scratch/checks/${f}.js`)),
    ';({ SrPlayer, srBounds, srBoxShape, srTouching, srPicture, srCompare, srShapeOf, skReady, skCheck, skSuggest, skSolutionDoes, skFigure })',
  ].join('\n'),
  { filename: 'scratch-runner.js' },
);
