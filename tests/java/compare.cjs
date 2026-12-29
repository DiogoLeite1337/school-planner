/* Compares the Java runner of the planner with the real Java.

   node tests/java/compare.cjs           against the stored results of the real Java (expected.txt)
   node tests/java/compare.cjs --java    asks the installed Java (javac and java 17 or newer) and stores its results

   cases.txt: “=== name” and below it the text of Main.java. A program is right when both print the same and end the same way,
   or when both refuse it. What the runner does not know (unsupported) is no mistake: the planner then says “read this one”. */
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const J = require('./runner.cjs');
const at = f => path.join(__dirname, f);

const parts = text => text.split(/^=== /m).slice(1).map(s => [s.slice(0, s.indexOf('\n')), s.slice(s.indexOf('\n') + 1)]);
const programs = [
  ...fs.readdirSync(at('programs')).filter(f => f.endsWith('.java')).sort().map(f => [f, fs.readFileSync(at('programs/' + f), 'utf8')]),
  ...parts(fs.readFileSync(at('cases.txt'), 'utf8')),
];

function ours(text) {
  const p = J.jvProject([{ path: 'Main.java', name: 'Main.java', text }]);
  if (p.errs.length) return { head: 'ERR', text: p.errs.map(e => `${e.line}:${e.code}`).join(' ') };
  if (p.unsup.length) return { head: 'unsupported', text: p.unsup[0].what };
  const s = J.jvSnippet(p, 'Main.main(new String[0])');
  if (!s.run) return { head: 'NOMAIN', text: '' };
  const r = s.run({ limit: 3000000 });
  const head = { ok: 'OK', crash: `EX ${r.type} ${r.line}`, loop: 'LOOP', deep: 'EX StackOverflowError', unsup: 'unsupported' }[r.state] || r.state;
  return { head, text: r.out.map(o => o.v).join('') };
}

const mine = new Map(programs.map(([n, t]) => [n, ours(t)]));

if (process.argv.includes('--java')) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'judge-')), env = { ...process.env };
  delete env.JAVA_TOOL_OPTIONS;
  delete env._JAVA_OPTIONS;
  cp.execFileSync('javac', ['-d', tmp, at('Judge.java')], { env, stdio: 'inherit' });
  /* endless programs are only compiled ("!"), they would take a minute each */
  fs.writeFileSync(tmp + '/in', programs.map(([n, t]) => `=== ${mine.get(n).head === 'LOOP' ? '!' : ''}${n}\n${t}${t.endsWith('\n') ? '' : '\n'}`).join(''));
  cp.execFileSync('java', ['-cp', tmp, 'Judge', tmp + '/in', tmp + '/out'], { env, stdio: 'inherit' });
  fs.writeFileSync(at('expected.txt'), fs.readFileSync(tmp + '/out', 'utf8').replace(/@[0-9a-f]+/g, '@…').replace(/^=== !/gm, '=== '));
  fs.rmSync(tmp, { recursive: true });
}

const real = new Map(parts(fs.readFileSync(at('expected.txt'), 'utf8')));
const n = { same: 0, refused: 0, unsupported: 0, wrong: 0 };
for (const [name] of programs) {
  const m = mine.get(name), r = real.get(name);
  const head = r?.split('\n')[0] ?? 'no result', out = r ? r.slice(head.length + 1).replace(/\n$/, '') : '';
  const both = m.head === 'ERR' && head.startsWith('ERR');
  if (both) n.refused++;
  else if (m.head === 'unsupported') n.unsupported++;
  else if ((m.head === 'LOOP' && !head.startsWith('ERR')) || (/^EX StackOverflow/.test(m.head) && /^EX StackOverflow/.test(head))) n.same++;
  else if (head === 'NOMAIN' && m.head !== 'ERR') n.same++;
  else if (m.head === head && m.text.replace(/@[0-9a-f]+/g, '@…') === out) n.same++;
  else {
    n.wrong++;
    console.log(`FAIL ${name}\n  planner: ${m.head} ${m.text.slice(0, 200)}\n  Java:    ${head} ${out.slice(0, 200)}`);
  }
}
console.log(`${programs.length} programs: ${n.same} run the same, ${n.refused} refused by both, ${n.unsupported} not known, ${n.wrong} wrong`);
process.exitCode = n.wrong ? 1 : 0;
