/* Automatic checks: does the program of a student do what the solution does?

   Only the result counts: the same calls are run with the solution and with the student's program and what comes out is
   compared. How the student got there does not matter, unless a check says so (kind 'uses').
   Nothing here gives or takes a point. It says what is certainly right, and where the teacher has to look.

   A check: { id, title, crit, rule?, kind, … } · crit / rule = the line of the barème it stands for
     kind 'run'   code: Java calls, see jvCases(); about: 'Rectangle.surface()' = the method it is about ('' = found by itself)
     kind 'has'   cls, what: 'attrs' | 'methods' | name of one: is it there, with the right type and private / public?
     kind 'uses'  where: 'Rectangle.surface()' | '', need: ['while'], not: ['for']: only when the test asked for it */

/* what a result means for the teacher: ok = certainly right, look = has to be read, bad = does something else */
const CK_TONE = {
  pass: 'ok',
  near: 'look', // right, but written or printed differently
  name: 'look', // works, but has another name
  start: 'look', // Scratch: happens, but after another click or key
  always: 'look', // Scratch: happens, but also without the click or key
  follow: 'look', // right on its own, another mistake makes the result wrong
  repair: 'look', // works when a forgotten “;” is added
  random: 'look', // chance is involved
  hand: 'look', // the runner does not know something
  broken: 'look', // does not compile
  fail: 'bad',
  crash: 'bad',
  loop: 'bad',
  call: 'bad', // cannot be called like that
  missing: 'bad',
  sol: 'none', // the solution itself has a problem
};

const CK_ORDER = [
  'pass',
  'near',
  'name',
  'start',
  'always',
  'repair',
  'follow',
  'random',
  'hand',
  'broken',
  'fail',
  'crash',
  'loop',
  'call',
  'missing',
  'sol',
];

/* ---------- the program of one person ---------- */
/* The same class in two folders (two exercises, an old copy) cannot run together: the one from the folder that has the most
   classes of the solution counts. → { files, twice: [{ name, used, left: [paths] }] } */
function ckOneOfEach(files, wanted) {
  const folder = f => f.path.slice(0, Math.max(0, f.path.length - f.name.length)),
    fits = new Map(),
    same = new Map();
  files.forEach(f => {
    const k = f.name.toLowerCase();
    same.set(k, [...(same.get(k) || []), f]);
    if (wanted.has(f.name.replace(/\.java$/i, ''))) fits.set(folder(f), (fits.get(folder(f)) || 0) + 1);
  });
  const twice = [],
    keep = new Set();
  same.forEach(list => {
    const best = list.reduce((a, b) => ((fits.get(folder(b)) || 0) > (fits.get(folder(a)) || 0) ? b : a));
    keep.add(best);
    const left = list.filter(f => f !== best && f.text.trim() !== best.text.trim()).map(f => f.path);
    if (left.length) twice.push({ name: best.name, used: best.path, left });
  });
  return { files: files.filter(f => keep.has(f)), twice };
}

function ckProgram(files, wanted = new Set()) {
  const java = files.filter(f => extOf(f.name) === 'java').map(f => ({ path: f.path, name: f.name, text: f.text }));
  const one = ckOneOfEach(java, wanted);
  return { ...one, p: jvProject(one.files), outline: projectOutline({ files: one.files }), more: new Map() };
}

const ckOnce = (g, key, make) => {
  if (!g.more.has(key)) g.more.set(key, make());
  return g.more.get(key);
};

/* mistakes that stop the real Java; a wrong file name is not a mistake in the code */
const ckErrors = g => g.p.errs.filter(e => !e.soft);

/* names of the solution → names of the student, for misspelled ones */
function ckAlias(stu, sol) {
  const classes = new Map(),
    members = new Map();
  matchOutline(stu.outline, sol.outline).classes.forEach(x => {
    if (!x.stu) return;
    if (x.stu.name !== x.sol.name) classes.set(x.sol.name, x.stu.name);
    [...x.attrs, ...x.methods].forEach(({ sol: a, stu: b }) => {
      if (b && !a.ctor && a.name !== b.name) members.set(`${x.stu.name}.${a.name}${a.params === undefined ? '' : '()'}`, b.name);
    });
  });
  return { classes, members, used: new Set() };
}

/* ---------- what comes out ---------- */
/* → [{ k: 'val' | 'out', v }], printed text line by line; spaces at the end of a line cannot be seen */
function ckLines(out) {
  return out.flatMap(o => {
    if (o.k === 'val') return [{ k: 'val', v: o.v, ty: o.ty }];
    const l = o.v.replace(/\n$/, '').split('\n');
    return l.map(v => ({ k: 'out', v: v.trimEnd() }));
  });
}

const CK_NUM = /-?\d+(?:\.\d+)?(?:E-?\d+)?/g;

const ckClose = (a, b, tol) => a === b || Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));

/* the same text apart from rounding in the last digits: 0.30000000000000004 and 0.3 */
function ckSameText(a, b) {
  if (a === b) return true;
  const x = a.match(CK_NUM) || [],
    y = b.match(CK_NUM) || [];
  if (!x.length || x.length !== y.length || a.replace(CK_NUM, '#') !== b.replace(CK_NUM, '#')) return false;
  return x.every((n, i) => n === y[i] || (/[.E]/.test(n) && /[.E]/.test(y[i]) && ckClose(+n, +y[i], 1e-9)));
}

/* only letters and numbers: “Surface : 12,0 cm” → surface 12 cm */
const ckPlain = s =>
  s
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .toLowerCase()
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g, n => ` ${+n} `)
    .replace(/[^\p{L}\p{N}.\-]+/gu, ' ')
    .replace(/(?<!\d)[.\-](?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/* → null when it is the same, 'near' with the reason, or 'fail' */
function ckCompare(want, got) {
  const a = ckLines(want),
    b = ckLines(got);
  if (a.length === b.length && a.every((x, i) => x.k === b[i].k && ckSameText(x.v, b[i].v))) return null;
  const pa = ckPlain(a.map(x => x.v).join(' ')),
    pb = ckPlain(b.map(x => x.v).join(' '));
  const kinds = l => l.map(x => x.k).filter((k, i, all) => k !== all[i - 1]).join(); // prettier-ignore
  if (pa === pb && pa) {
    if (kinds(a) !== kinds(b)) return { st: 'near', why: a.some(x => x.k === 'val') && !b.some(x => x.k === 'val') ? 'printed' : 'returned' };
    const numbers = a.length === b.length && a.every((x, i) => x.v === b[i].v || (/^-?[\d.E-]+$/.test(x.v) && /^-?[\d.E-]+$/.test(b[i].v)));
    return { st: 'near', why: numbers ? 'type' : 'text' };
  }
  const na = pa.match(/-?\d+(?:\.\d+)?/g) || [],
    nb = pb.match(/-?\d+(?:\.\d+)?/g) || [];
  if (na.length && na.length === nb.length && pa.replace(/-?\d+(?:\.\d+)?/g, '#') === pb.replace(/-?\d+(?:\.\d+)?/g, '#') && na.every((n, i) => Math.abs(n - nb[i]) < 0.0051 && (n === nb[i] || /\./.test(n))))
    return { st: 'near', why: 'digits' };
  return { st: 'fail' };
} // prettier-ignore

/* ---------- one case ---------- */
const ckMissing = new Set(['no-class', 'no-method']),
  ckLost = { 'no-class': 'class', 'no-method': 'method', 'no-ctor': 'method' }; // what may be there and was not understood

/* the mistakes that keep a file from being read as it was meant (a forgotten brace …), not those in what a line does */
const ckUnreadable = f => [f.ast.errs, ...f.ast.classes.flatMap(c => [c.errs, ...[...c.ctors, ...c.methods].map(m => (m.cut || m.errs.length ? m.errs : []))])].flat().filter(e => !e.fix); // prettier-ignore

/* “Missing” is only certain when the files could be read. A class, method or attribute that is named in a file with such
   mistakes is perhaps there and was not understood → { st: 'broken', errs } or null */
function ckPerhaps(stu, name, kind) {
  const n = name.replace(/\$/g, '\\$&'),
    rx = { class: `\\b(?:class|interface|enum)\\s+${n}(?![\\w$])`, method: `(?<![\\w$])${n}\\s*\\(`, attr: `(?<![\\w$])${n}(?![\\w$])` }[
      kind
    ];
  const f = stu.p.files.find(x => ckUnreadable(x).length && (new RegExp(rx).test(x.text) || (kind === 'class' && x.name === name + '.java' && x.text.trim()))); // prettier-ignore
  const errs = f ? stu.p.errs.filter(e => !e.soft && e.file === f.path) : [];
  return errs.length ? { st: 'broken', errs: errs.slice(0, 3) } : null;
}

/* the calls of one case with one program → { r } (the run) or { st, … } (it cannot be called) */
function ckRun(project, list, alias, o) {
  const s = jvSnippet(project, list, alias);
  if (s.run) return { r: s.run(o) };
  if (s.unsup) return { st: 'hand', what: s.unsup.what };
  if (s.depends) return { st: 'broken', errs: ckClassErrs(project, list) };
  const e = s.errs[0];
  if (e.code === 'no-field') return { st: 'hand', err: e }; // he may have given the attribute another name
  return { st: ckMissing.has(e.code) ? 'missing' : 'call', err: e };
}

/* the calls need something that does not compile: the mistakes in the classes that are used */
const ckClassErrs = project => project.errs.filter(e => !e.soft).slice(0, 3);

/* the result of the student's program compared with the one of the solution */
function ckJudge(x, want, project) {
  if (!x.r) return x;
  const { r } = x,
    out = { got: r.out };
  if (r.state === 'unsup') return { st: 'hand', what: r.what, line: r.line, file: r.file };
  if (r.state === 'deep') return { ...out, st: 'loop', deep: true };
  if (r.state === 'loop') return { ...out, st: 'loop', line: r.line };
  if (r.state === 'crash') return { ...out, st: 'crash', type: r.type, msg: r.msg, line: r.line };
  if (r.state === 'broken') {
    const m = r.member,
      cls = m?.cls;
    const errs = project.errs.filter(e => !e.soft && e.cls === cls?.name && e.member === m.n);
    return { ...out, st: 'broken', member: m.n, cls: cls?.name, errs: errs.length ? errs : ckClassErrs(project) };
  }
  if (r.flags.random || want.flags.random) return { ...out, st: 'random' };
  return { ...out, st: 'pass', ...ckCompare(want.out, r.out) };
}

/* ---------- where is the mistake? ---------- */
/* “Rectangle.surface()”, “Rectangle()” (constructor) → { cls, n, ctor } */
function ckMember(text) {
  const m = String(text || '').match(/^(\w+)(?:\.(\w+))?\(\)$/);
  return m ? { cls: m[1], n: m[2] || m[1], ctor: !m[2] } : null;
}

const ckIsGetter = m => m && !m.params.length && m.body?.length === 1 && m.body[0].k === 'return' && m.body[0].e?.k === 'name';

/* what the calls are about: the last method that is not only a getter; several getters after “new” = the constructor */
function ckAbout(check, sol) {
  const own = ckMember(check.about);
  if (own) return own;
  const cases = jvCases(check.code || '');
  if (!Array.isArray(cases)) return null;
  const seen = [];
  ckWalk(cases.map(c => c.list), e => {
    if (e.k === 'new' && sol.p.classes.has(e.type.n)) seen.push({ cls: e.type.n, n: e.type.n, ctor: true });
    if (e.k === 'call')
      for (const c of sol.p.classes.values()) {
        const m = c.ast.methods.find(x => x.n === e.n);
        if (m) return void seen.push({ cls: c.name, n: e.n, ctor: false, getter: ckIsGetter(m) });
      }
  }); // prettier-ignore
  const real = seen.filter(x => !x.ctor && !x.getter);
  if (real.length) return real[real.length - 1];
  const get = seen.filter(x => x.getter);
  if (new Set(get.map(x => x.n)).size === 1) return get[0];
  return seen.find(x => x.ctor) || get[0] || null;
}

/* every node of a tree, children first (the order in which they are calculated) */
function ckWalk(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) return void node.forEach(x => ckWalk(x, fn));
  if (node instanceof Set || node instanceof Map) return;
  Object.entries(node).forEach(([k, x]) => k !== 'type' && ckWalk(x, fn));
  if (node.k) fn(node);
}

const ckNameOf = (alias, cls, n, method) => alias.members.get(`${cls}.${n}${method ? '()' : ''}`) || n;

/* The class of “base” with one method (or the constructors) taken from “from”. Helpers that only “from” has come along.
   → class, or null when there is nothing to take */
function ckMix(base, from, about, names) {
  const n = names(about.n),
    take = about.ctor ? from.ctors : from.methods.filter(m => m.n === n);
  if (!take.length) return null;
  const has = new Set(base.methods.map(m => m.n)),
    fields = new Set(base.fields.map(f => f.n));
  const helpers = from.methods.filter(m => m.n !== n && !has.has(m.n) && !names.used.has(m.n));
  return {
    ...base,
    errs: [],
    lost: [],
    unsup: [],
    ctors: about.ctor ? take.map(m => ({ ...m, n: base.name })) : base.ctors,
    methods: [...(about.ctor ? base.methods : base.methods.filter(m => m.n !== about.n).concat(take.map(m => ({ ...m, n: about.n })))), ...helpers],
    fields: [...base.fields, ...from.fields.filter(f => !fields.has(f.n) && !names.used.has(f.n))],
  };
} // prettier-ignore

/* program g with the class “name” replaced */
function ckWith(g, name, cls) {
  const files = g.p.files.map(f => ({ ...f, ast: { ...f.ast, errs: [], classes: f.ast.classes.map(c => (c.name === name ? cls : c)) } }));
  return jvProject(files);
}

/* the solution, but with this one method of the student: is it right by itself? */
function ckAlone(sol, stu, about, alias) {
  return ckOnce(stu, `alone ${about.cls}.${about.n}.${about.ctor}`, () => {
    const theirs = stu.p.classes.get(alias.classes.get(about.cls) || about.cls),
      ours = sol.p.classes.get(about.cls);
    if (!theirs || !ours) return null;
    const names = n => (about.ctor ? n : ckNameOf(alias, theirs.name, n, true));
    names.used = new Set(alias.members.values());
    const cls = ckMix(ours.ast, theirs.ast, about, names);
    return cls && ckWith(sol, about.cls, cls);
  });
}

/* the student's program, but with this one method of the solution: does it work then? */
function ckHelped(sol, stu, member, alias) {
  return ckOnce(stu, `helped ${member.cls}.${member.n}.${member.ctor}`, () => {
    const theirs = stu.p.classes.get(alias.classes.get(member.cls) || member.cls),
      ours = sol.p.classes.get(member.cls);
    if (!theirs || !ours) return null;
    const names = n => n;
    names.used = new Set(ours.ast.methods.map(m => m.n));
    const cls = ckMix(theirs.ast, ours.ast, member, names);
    return cls && ckWith(stu, theirs.name, { ...cls, errs: theirs.ast.errs, lost: theirs.ast.lost });
  });
}

/* ---------- a whole check ---------- */
/* the solution first: → [{ text, list, want }] or { problem } */
function ckExpected(check, sol) {
  return ckOnce(sol, 'want ' + check.code, () => {
    const cases = jvCases(check.code || '');
    if (!Array.isArray(cases)) return { problem: { ...(cases.errs ? { err: cases.errs[0] } : { what: cases.unsup.what }) } };
    if (!cases.length) return { problem: { empty: true } };
    for (const c of cases) {
      const x = ckRun(sol.p, c.list, null);
      if (!x.r) return { problem: { ...x, text: c.text } };
      if (x.r.state !== 'ok') return { problem: { ...ckJudge(x, x.r, sol.p), text: c.text } };
      if (!x.r.out.length) return { problem: { silent: true, text: c.text } };
      c.want = x.r;
    }
    return cases;
  });
}

function ckRunCheck(check, sol, stu) {
  const cases = ckExpected(check, sol);
  if (!Array.isArray(cases)) return { st: 'sol', cases: [] };
  const alias = ckOnce(stu, 'alias', () => ckAlias(stu, sol)),
    about = ckAbout(check, sol),
    quick = c => ({ limit: Math.max(400000, c.want.steps * 20) });
  let endless = false; // one endless loop is enough to wait for
  const limit = c => (endless ? quick(c) : { limit: Math.max(2000000, c.want.steps * 200) });
  const out = cases.map(c => {
    alias.used.clear();
    let res = ckJudge(ckRun(stu.p, c.list, alias, limit(c)), c.want, stu.p);
    if (ckLost[res.err?.code]) res = ckPerhaps(stu, res.err.args.n ?? res.err.args.c, ckLost[res.err.code]) || res;
    if (res.st === 'loop') endless = true;
    const used = [...alias.used],
      own = !about || used.some(u => u.startsWith(about.ctor ? about.cls + ' ' : about.n + '() ')); // the misspelled name counts once: where it belongs
    if (res.st === 'broken' && res.errs?.some(e => e.fix)) {
      const fixed = ckOnce(stu, 'fixed', () => jvProject(stu.p.files, { repair: true })),
        again = ckJudge(ckRun(fixed, c.list, alias, limit(c)), c.want, fixed);
      if (again.st === 'pass') res = { ...again, st: 'repair', errs: res.errs.filter(e => e.fix) };
    }
    if (res.st === 'pass' && used.length && own) res = { ...res, st: 'name' };
    return { text: c.text, want: c.want.out, ...res, used };
  });
  const worst = list => list.reduce((a, b) => (CK_ORDER.indexOf(b.st) > CK_ORDER.indexOf(a) ? b.st : a), 'pass');
  const res = { st: worst(out), cases: out, about };
  if ((CK_TONE[res.st] !== 'bad' && res.st !== 'broken' && res.st !== 'hand') || !about) return res;
  /* wrong — but is it this method? With the rest of the solution around it, it may be right */
  const all = (project, al) =>
    !!project &&
    cases.every(c => {
      const x = ckRun(project, c.list, al, quick(c));
      return x.r && x.r.state === 'ok' && !ckCompare(c.want.out, x.r.out);
    });
  const alone = all(ckAlone(sol, stu, about, alias), null);
  if (alone) res.st = 'follow';
  const others = [...sol.p.classes.values()].flatMap(c => [
    ...(c.ast.ctors.length ? [{ cls: c.name, n: c.name, ctor: true }] : []),
    ...[...new Set(c.ast.methods.map(m => m.n))].map(n => ({ cls: c.name, n, ctor: false })),
  ]);
  const cause = others.find(m => !(m.cls === about.cls && m.n === about.n && m.ctor === about.ctor) && all(ckHelped(sol, stu, m, alias), alias));
  if (cause) Object.assign(res, { st: 'follow', cause });
  return res;
} // prettier-ignore

/* ---------- is it there? ---------- */
function ckHasCheck(check, sol, stu) {
  const m = ckOnce(stu, 'match', () => matchOutline(stu.outline, sol.outline)).classes.find(x => x.sol.name === check.cls);
  if (!m) return { st: 'sol', cases: [] };
  const gone = (text, name, kind) => ({ text, st: 'missing', ...ckPerhaps(stu, name, kind) });
  if (!m.stu) {
    const x = gone(check.cls, check.cls, 'class');
    return { st: x.st, cases: [x] };
  }
  const list = [
    ...(check.what === 'methods' ? [] : m.attrs.filter(x => check.what === 'attrs' || check.what === x.sol.name)),
    ...(check.what === 'attrs' ? [] : m.methods.filter(x => check.what === 'methods' || check.what === x.sol.name + '()')),
  ];
  if (!list.length) return { st: 'sol', cases: [] };
  const other = m.stu.name !== m.sol.name && { text: m.sol.name, st: 'name', used: [`${m.sol.name} → ${m.stu.name}`], line: m.stu.line, file: m.stu.file };
  const cases = list.map(({ sol: a, stu: b }) => {
    const text = a.ctor === undefined ? umlAttr(a) : umlMethod(a);
    if (!b) return gone(text, a.name, a.ctor === undefined ? 'attr' : 'method');
    const got = b.ctor === undefined ? umlAttr(b) : umlMethod(b),
      issues = b.ctor === undefined ? [attrIssue(a, b)].filter(Boolean) : methodIssues(a, b);
    if (!issues.length) return { text, st: 'pass' };
    const name = a.name !== b.name && !a.ctor;
    return { text, st: name ? 'name' : 'fail', got, used: name ? [`${a.name} → ${b.name}`] : [], issues: issues.map(i => i.text), line: b.line, file: m.stu.file };
  });
  if (other) cases.unshift(other);
  return { st: cases.reduce((a, b) => (CK_ORDER.indexOf(b.st) > CK_ORDER.indexOf(a) ? b.st : a), 'pass'), cases };
} // prettier-ignore

/* ---------- is it used? only when the test asked for it ---------- */
const CK_USES = {
  while: e => e.k === 'while',
  for: e => e.k === 'for' || e.k === 'each',
  do: e => e.k === 'do',
  loop: e => ['while', 'for', 'each', 'do'].includes(e.k),
  if: e => e.k === 'if',
  switch: e => e.k === 'switch',
  array: e => e.k === 'newarr' || e.k === 'arrinit' || e.k === 'idx',
  '%': e => (e.k === 'bin' && e.op === '%') || (e.k === 'asg' && e.op === '%='),
  Math: e => e.k === 'call' && e.o?.k === 'name' && e.o.n === 'Math',
};

/* all statements of a method and of the own methods it calls */
function ckInside(project, cls, n, ctor) {
  const c = project.classes.get(cls);
  if (!c) return null;
  const seen = new Set(),
    out = { nodes: [], self: false, bad: false };
  const go = m => {
    if (seen.has(m)) return;
    seen.add(m);
    if (m.errs.some(e => !e.fix) || m.unsup) out.bad = true;
    ckWalk(m.body, e => {
      out.nodes.push(e);
      if (e.k === 'call' && (!e.o || e.o.k === 'this')) {
        if (e.n === m.n) out.self = true;
        c.ast.methods.filter(x => x.n === e.n).forEach(go);
      }
    });
  };
  const start = n ? (ctor ? c.ast.ctors : c.ast.methods.filter(m => m.n === n)) : [...c.ast.ctors, ...c.ast.methods];
  if (!start.length) return null;
  start.forEach(go);
  return out;
}

function ckUsesCheck(check, sol, stu) {
  const alias = ckOnce(stu, 'alias', () => ckAlias(stu, sol)),
    where = ckMember(check.where);
  const classes = where ? [where.cls] : [...sol.p.classes.keys()];
  const parts = classes.map(cls => {
    const theirs = alias.classes.get(cls) || cls;
    return ckInside(stu.p, theirs, where && (where.ctor ? where.n : ckNameOf(alias, theirs, where.n, true)), where?.ctor);
  }).filter(Boolean); // prettier-ignore
  if (!parts.length) {
    const x = { text: check.where, st: 'missing', ...(where && (ckPerhaps(stu, where.cls, 'class') || ckPerhaps(stu, where.n, 'method'))) };
    return { st: x.st, cases: [x] };
  }
  const nodes = parts.flatMap(p => p.nodes),
    has = k => (k === 'recursion' ? parts.some(p => p.self) : nodes.some(e => CK_USES[k](e))),
    at = k => nodes.find(e => CK_USES[k]?.(e))?.l;
  const cases = [
    ...(check.need || []).map(k => ({ text: k, st: has(k) ? 'pass' : 'fail', need: k })),
    ...(check.not || []).map(k => ({ text: k, st: has(k) ? 'fail' : 'pass', not: k, line: at(k) })),
  ];
  if (!cases.length) return { st: 'sol', cases: [] };
  const wrong = cases.some(c => c.st === 'fail');
  if (parts.some(p => p.bad)) return { st: 'hand', cases: cases.map(c => ({ ...c, st: 'hand' })), unread: true };
  return { st: wrong ? 'fail' : 'pass', cases };
}

/* ---------- everything ---------- */
function ckCheck(check, sol, stu) {
  if (check.kind === 'has') return ckHasCheck(check, sol, stu);
  if (check.kind === 'uses') return ckUsesCheck(check, sol, stu);
  return ckRunCheck(check, sol, stu);
}

/* ---------- the barème ---------- */
/* What the checks propose for one line of the barème: → null (no check belongs to it) or
   { state (for setCritState), clear, right, all, points }
   clear = everything that belongs to it is certainly right. Only then points are proposed for the whole line; lines that
   give points (“+2 …”) are proposed one by one. Never takes points away. */
function ckPropose(b, checks, results) {
  const mine = checks.filter(c => c.crit === b.id && results[c.id] && results[c.id].st !== 'sol');
  if (!mine.length) return null;
  const ok = c => results[c.id].st === 'pass',
    right = mine.filter(ok).length,
    gives = (b.rules || []).filter(r => r.pts > 0);
  const rules = gives.filter(r => mine.some(c => c.rule === r.id) && mine.filter(c => c.rule === r.id).every(ok)),
    whole = mine.filter(c => !c.rule || !gives.some(r => r.id === c.rule));
  const base = { clear: right === mine.length, right, all: mine.length };
  let state = null;
  if (whole.length) state = base.clear ? fullPoints(b) : null;
  else if (rules.length) state = rules.length === gives.length ? fullPoints(b) : { on: rules.map(r => r.id) };
  if (!whole.length && rules.length < gives.length) base.clear = false; // for the rest of the line there is no check, or it is not right
  return { ...base, state, points: state ? rulePoints(b, state) : null };
}
