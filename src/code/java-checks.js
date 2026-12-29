/* Java: outline, comparison with the solution, similar projects */
/* splits at the commas that are not inside <…>, (…) or […] */
function splitArgs(text) {
  const out = [''];
  let d = 0;
  for (const ch of String(text || '')) {
    if ('([{<'.includes(ch)) d++;
    else if (')]}>'.includes(ch)) d--;
    if (ch === ',' && d <= 0) out.push('');
    else out[out.length - 1] += ch;
  }
  return out.map(x => x.trim()).filter(Boolean);
}

/* parameters → [{ type, name }]; “final”, “int a[]” and “String... a” included */
const javaParams = text =>
  splitArgs(text).map(x => {
    const s = x
      .replace(/@\w+(\([^)]*\))?\s*|\bfinal\s+/g, '')
      .replace(/\s*\.\.\.\s*/, '... ')
      .replace(/\s*([<>,[\]])\s*/g, '$1');
    const m = s.match(/^(.*[^\w$])([A-Za-z_$][\w$]*)((?:\[\])*)$/);
    return m ? { type: (m[1] + m[3]).trim(), name: m[2] } : { type: s.trim(), name: '' };
  });

/* class X extends A implements B, C → { ext: ['A'], impl: ['B', 'C'] }; a record has its attributes here */
function javaHead(text, abstract) {
  let s = text;
  while (/<[^<>]*>/.test(s)) s = s.replace(/<[^<>]*>/g, '');
  const names = rx =>
    (s.match(rx)?.[1] || '')
      .split(',')
      .map(x => x.trim().split('.').pop())
      .filter(Boolean);
  const o = { abstract, ext: names(/\bextends\s+([\w.,\s]+?)(?=\bimplements\b|$)/), impl: names(/\bimplements\s+([\w.,\s]+)/) };
  const rec = text.match(/^record\s+\w+[^(]*\(([\s\S]*)\)/);
  if (rec) o.attrs = javaParams(rec[1]).map(x => ({ vis: 'private', static: false, ...x, line: 1 }));
  return o;
}

const enumValues = text =>
  splitArgs(text)
    .map(x => x.match(/^(?:@\w+\s+)*([A-Za-z_$][\w$]*)/)?.[1])
    .filter(Boolean);

/* classes with their attributes and methods, whatever the layout of the code (brace on the next line, one-line methods, several attributes in one line) */
function javaOutline(text) {
  const src = stripComments(String(text).replace(/\r\n?/g, '\n'), 'all', 'java', true);
  const out = [];
  let cur = null,
    depth = 0,
    buf = '',
    start = -1,
    line = 1,
    par = 0;
  const MODS = /^(?:(?:public|private|protected|static|final|abstract|synchronized|native|transient|volatile|default|strictfp)\s+)*/;
  const member = (raw, ln, body) => {
    const s = raw
      .replace(/@\w+(?:\.\w+)*(?:\s*\([^)]*\))?/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!s) return;
    const mods = s.match(MODS)[0],
      vis = (mods.match(/public|private|protected/) || [''])[0],
      rest = s.slice(mods.length).replace(/^<[^>]+>\s*/, '');
    const m = rest.match(/^(?:([\w.<>[\],? ]+?)\s+)?([A-Za-z_$][\w$]*)\s*\(([^)]*)\)/);
    if (m && !/=/.test(rest.slice(0, m[0].indexOf('(')))) {
      if (m[1] || m[2] === cur.name || body)
        cur.methods.push({
          vis,
          static: /\bstatic\b/.test(mods),
          abstract: /\babstract\b/.test(mods),
          type: (m[1] || '').replace(/\s*([<>,[\]])\s*/g, '$1'),
          name: m[2],
          params: m[3].replace(/\s+/g, ' ').trim(),
          ctor: !m[1],
          line: ln,
        });
      return;
    }
    if (body) return; // a static block or an inner class
    const a = rest.match(/^([\w.]+(?:\s*<[^=]*?>)?(?:\s*\[\s*\])*)\s+([\s\S]+)$/);
    if (!a) return;
    const type = a[1].replace(/\s+/g, '');
    let d = 0,
      part = '';
    const parts = [];
    for (const ch of a[2]) {
      if ('([{<'.includes(ch)) d++;
      else if (')]}>'.includes(ch)) d--;
      if (ch === ',' && d <= 0) {
        parts.push(part);
        part = '';
      } else part += ch;
    }
    parts.push(part);
    parts.forEach(x => {
      const v = x.match(/^\s*([A-Za-z_$][\w$]*)\s*((?:\[\s*\])*)/);
      if (v) cur.attrs.push({ vis, static: /\bstatic\b/.test(mods), type: type + v[2].replace(/\s/g, ''), name: v[1], line: ln });
    });
  };
  for (const ch of src) {
    if (ch === '\n') line++;
    if (ch === '(') par++;
    else if (ch === ')') par = Math.max(0, par - 1);
    if (ch === '{') {
      if (depth === 0) {
        const c = buf.match(/\b(class|interface|enum|record)\s+([A-Za-z_$][\w$]*)/);
        cur = c
          ? {
              kind: c[1],
              name: c[2],
              line: start < 0 ? line : start + (buf.slice(0, c.index).match(/\n/g) || []).length,
              attrs: [],
              methods: [],
              ...javaHead(buf.slice(c.index), /\babstract\b/.test(buf.slice(0, c.index))),
            }
          : null;
        if (cur) out.push(cur);
        buf = '';
        start = -1;
      } else if (depth === 1 && cur) {
        if (/=\s*(?:new [\w<>[\]\s]+)?$/.test(buf)) buf += ' ';
        else {
          member(buf, start, true);
          buf = '';
          start = -1;
        }
      }
      depth++;
      par = 0;
      continue;
    }
    if (ch === '}') {
      depth = Math.max(0, depth - 1);
      if (depth === 0) {
        if (cur?.kind === 'enum' && !cur.values) cur.values = enumValues(buf);
        buf = '';
        start = -1;
        cur = null;
      }
      par = 0;
      continue;
    }
    if (depth > 1) continue;
    if (ch === ';' && !par) {
      if (depth === 1 && cur?.kind === 'enum' && !cur.values) cur.values = enumValues(buf);
      else if (depth === 1 && cur) member(buf, start, false);
      buf = '';
      start = -1;
      continue;
    }
    if (start < 0 && /\S/.test(ch)) start = line;
    if (start >= 0) buf += ch;
  }
  return out;
}

function projectOutline(p) {
  return p.files.filter(f => extOf(f.name) === 'java').flatMap(f => javaOutline(f.text).map(c => ({ ...c, file: f.path })));
}

const sig = m =>
  `${m.name}(${javaParams(m.params)
    .map(x => x.type)
    .join(', ')})`;

/* Which class, attribute and method of the student belongs to which one of the solution. First the same names, then a
   likely misspelling; nothing is used twice, so a second constructor that is missing is found too.
   → { classes: [{ sol, stu, attrs: [{ sol, stu }], methods: […], extra: Set of members only the student has }], extra: [classes] } */
function matchOutline(stu, sol) {
  const pairUp = (wanted, have, passes) => {
    const used = new Set(),
      got = new Map();
    passes.forEach(fits =>
      wanted.forEach(w => {
        const x = !got.has(w) && have.find(h => !used.has(h) && fits(w, h));
        if (x) {
          got.set(w, x);
          used.add(x);
        }
      }),
    );
    return { list: wanted.map(w => ({ sol: w, stu: got.get(w) || null })), rest: have.filter(h => !used.has(h)) };
  };
  const near = known => (w, h) => !known.has(h.name) && lev(h.name.toLowerCase(), w.name.toLowerCase()) <= 2; // known names are right, not a misspelling of another
  const same = (w, h) => h.name === w.name;
  const cls = pairUp(sol, stu, [same, (w, h) => h.name.toLowerCase() === w.name.toLowerCase(), near(new Set(sol.map(c => c.name)))]);
  return {
    classes: cls.list.map(({ sol: sc, stu: c }) => {
      if (!c) return { sol: sc, stu: null, attrs: [], methods: [], extra: new Set() };
      const known = new Set([...sc.attrs, ...sc.methods].map(x => x.name)),
        isNear = near(known);
      const attrs = pairUp(sc.attrs, c.attrs, [same, isNear]),
        methods = pairUp(sc.methods, c.methods, [
          (w, h) => (same(w, h) || (w.ctor && h.ctor)) && sig(h) === sig(w).replace(/^[^(]*/, h.name),
          (w, h) => same(w, h) || (w.ctor && h.ctor),
          isNear,
        ]);
      return { sol: sc, stu: c, attrs: attrs.list, methods: methods.list, extra: new Set([...attrs.rest, ...methods.rest]) };
    }),
    extra: cls.rest,
  };
}

/* what is different, in words, for one attribute or method: { lvl, text } or null */
function attrIssue(a, x) {
  if (x.name !== a.name) return { lvl: 'warn', text: t('Attribute {a} — expected {b}', { a: x.name, b: a.name }) };
  if (x.type !== a.type) return { lvl: 'warn', text: t('Attribute {a}: type {x}, expected {y}', { a: a.name, x: x.type, y: a.type }) };
  if (a.vis && x.vis !== a.vis)
    return { lvl: 'info', text: t('Attribute {a} is {x}, expected {y}', { a: a.name, x: x.vis || t('package'), y: a.vis }) };
  return null;
}

function methodIssues(m, x) {
  if (x.name !== m.name && !m.ctor) return [{ lvl: 'warn', text: t('Method {a} — expected {b}', { a: sig(x), b: sig(m) }) }];
  const out = [],
    args = o => sig(o).replace(/^[^(]*/, '');
  if (args(x) !== args(m))
    out.push({ lvl: 'warn', text: t('{m}: parameters ({a}), expected ({b})', { m: x.name, a: sig(x), b: x.name + args(m) }) });
  if (!m.ctor && x.type !== m.type)
    out.push({ lvl: 'warn', text: t('{m} returns {a}, expected {b}', { m: m.name, a: x.type || '—', b: m.type }) });
  if (m.vis && x.vis !== m.vis)
    out.push({ lvl: 'info', text: t('Method {a} is {x}, expected {y}', { a: m.name, x: x.vis || t('package'), y: m.vis }) });
  return out;
}

const parentsOf = c => [...(c.ext || []), ...(c.impl || [])].join(', ');

function compareOutline(stu, sol) {
  const issues = [];
  matchOutline(stu, sol).classes.forEach(({ sol: sc, stu: c, attrs, methods }) => {
    if (!c) return void issues.push({ lvl: 'bad', text: t('Class {c} is missing', { c: sc.name }) });
    if (c.name !== sc.name)
      issues.push({ lvl: 'warn', text: t('Class name {a} — expected {b}', { a: c.name, b: sc.name }), line: c.line, file: c.file });
    if (parentsOf(c) !== parentsOf(sc))
      issues.push({
        lvl: 'warn',
        text: t('{c} inherits from {a}, expected {b}', { c: c.name, a: parentsOf(c) || '—', b: parentsOf(sc) || '—' }),
        line: c.line,
        file: c.file,
      });
    attrs.forEach(({ sol: a, stu: x }) => {
      if (!x) return void issues.push({ lvl: 'bad', text: t('Attribute {a} is missing in {c}', { a: `${a.type} ${a.name}`, c: c.name }) });
      const i = attrIssue(a, x);
      if (i) issues.push({ ...i, line: x.line, file: c.file });
    });
    methods.forEach(({ sol: m, stu: x }) => {
      if (!x)
        return void issues.push({
          lvl: 'bad',
          text: t('{k} {m} is missing in {c}', { k: m.ctor ? t('Constructor') : t('Method'), m: sig(m), c: c.name }),
        });
      methodIssues(m, x).forEach(i => issues.push({ ...i, line: x.line, file: c.file }));
    });
  });
  return issues;
}

/* hints from the class programme (3GIG): things not taught yet or to avoid */
function courseHints(p, classId) {
  if (!isLevel(classOf(classId), '3GIG-INFOR')) return [];
  const out = [];
  const add = (rx, text) => {
    p.files.forEach(f => {
      if (extOf(f.name) !== 'java') return;
      stripComments(f.text, 'all', 'java', true)
        .split('\n')
        .forEach((l, i) => {
          if (rx.test(l)) out.push({ lvl: 'info', text, line: i + 1, file: f.path });
        });
    });
  };
  add(/\bthis\s*\./, t('“this” is used — the programme says to avoid it.'));
  add(/\.(length|charAt|substring|equals|indexOf|toUpperCase|toLowerCase)\s*\(/, t('String methods are only taught in 12e.'));
  const seen = new Map();
  out.forEach(h => seen.set(h.text, (seen.get(h.text) || []).concat(h)));
  return [...seen.values()].map(list => ({ ...list[0], count: list.length }));
}

/* java = the Java files were already checked by the runner and have mistakes: no counting on top */
function braceCheck(p, java) {
  const out = [];
  p.files.forEach(f => {
    if (!['java', 'js', 'php', 'c', 'cpp', 'cs'].includes(extOf(f.name))) return;
    const c = stripComments(f.text, 'all', langOf(f.name), true);
    const o = (c.match(/\{/g) || []).length,
      z = (c.match(/\}/g) || []).length,
      po = (c.match(/\(/g) || []).length,
      pz = (c.match(/\)/g) || []).length;
    if (o !== z && !(java && extOf(f.name) === 'java'))
      out.push({ lvl: 'bad', text: t('{f}: {a} opening and {b} closing braces', { f: f.name, a: o, b: z }) });
    if (po !== pz && !(java && extOf(f.name) === 'java'))
      out.push({ lvl: 'bad', text: t('{f}: {a} “(” and {b} “)”', { f: f.name, a: po, b: pz }) });
    const pub = c.match(/public\s+class\s+(\w+)/);
    if (pub && extOf(f.name) === 'java' && pub[1] + '.java' !== f.name)
      out.push({ lvl: 'warn', text: t('public class {c} is in the file {f}', { c: pub[1], f: f.name }) });
  });
  return out;
}

function shingles(p) {
  const toks =
    p.files
      .map(f => stripComments(f.text, 'all', langOf(f.name)))
      .join('\n')
      .replace(/"(?:\\.|[^"\\\n])*"/g, 'S')
      .match(/[A-Za-z_]\w*|\d+|[{}()[\];=<>+\-*/%!&|.,]/g) || [];
  const set = new Set();
  for (let i = 0; i + 6 <= toks.length; i++) set.add(toks.slice(i, i + 6).join(' '));
  return set;
}

/* closest other project; "flag" only when a pair is much closer than the class usually is
   (when everybody writes the same short solution, high similarity alone means nothing) */
function similarity(projects, base) {
  const sh = projects.map(p => {
    const s = shingles(p);
    if (base) base.forEach(x => s.delete(x));
    return s;
  });
  const norm = projects.map(p =>
    p.files
      .map(f => stripComments(f.text, 'all', langOf(f.name)).replace(/\s+/g, ''))
      .sort()
      .join('|'),
  );
  const best = projects.map(() => ({ j: -1, v: 0, flag: false }));
  const all = [];
  for (let i = 0; i < sh.length; i++)
    for (let j = i + 1; j < sh.length; j++) {
      const a = sh[i],
        b = sh[j];
      if (a.size < 10 || b.size < 10) continue;
      let inter = 0;
      const [s, l] = a.size < b.size ? [a, b] : [b, a];
      s.forEach(x => l.has(x) && inter++);
      const v = inter / (a.size + b.size - inter);
      all.push(v);
      if (v > best[i].v) best[i] = { j, v };
      if (v > best[j].v) best[j] = { j: i, v };
    }
  const med = all.length ? all.slice().sort((x, y) => x - y)[Math.floor(all.length / 2)] : 0;
  best.forEach((b, i) => {
    b.same = b.j >= 0 && norm[i] === norm[b.j] && norm[i].length > 40;
    b.flag = b.same || (b.v >= 0.8 && b.v - med >= 0.12);
    b.median = med;
  });
  return best;
}
