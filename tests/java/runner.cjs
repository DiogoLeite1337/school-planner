/* The Java runner of the planner as a module for the tests */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = path.join(__dirname, '../../src');
const names = fs.readFileSync(path.join(src, 'files.txt'), 'utf8').split('\n').filter(l => l.startsWith('java/') && l !== 'java/messages.js');
module.exports = vm.runInThisContext(
  names.map(f => fs.readFileSync(path.join(src, f), 'utf8')).join('\n') + '\n;({ jvProject, jvSnippet, jvParser, jvParseFile, JVM })', { filename: 'runner.js' });
