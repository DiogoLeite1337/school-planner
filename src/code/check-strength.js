/* How good is a check? Small mistakes are put into the solution on purpose, one at a time (< instead of <=, + instead of −,
   the wrong attribute …). A check is good when it notices them. This also finds the best values for a check. */
const CK_SWAP = {
  '<': '<=', '<=': '<', '>': '>=', '>=': '>', '==': '!=', '!=': '==', '&&': '||', '||': '&&',
  '+': '-', '-': '+', '*': '/', '/': '*', '%': '/', '+=': '-=', '-=': '+=', '*=': '/=', '/=': '*=', '++': '--', '--': '++',
}; // prettier-ignore

/* what can be changed at one node → [{ make(node), from, to }]; names = attribute or parameter → another one of the same type */
function ckChangesAt(e, names) {
  const out = [];
  const op = () => out.push({ from: e.op, to: CK_SWAP[e.op], make: x => (x.op = CK_SWAP[e.op]) });
  if ((e.k === 'bin' || e.k === 'inc' || e.k === 'asg') && CK_SWAP[e.op]) op();
  /* a limit that is one too small: n < 1 instead of n < 2 */
  if (e.k === 'bin' && ['<', '<=', '>', '>=', '==', '!='].includes(e.op))
    ['a', 'b'].forEach(k => {
      const n = e[k].k === 'lit' && ['int', 'double'].includes(e[k].ty) && e[k].v > 0 ? e[k].v : 0;
      if (n) out.push({ from: String(n), to: String(n - 1), make: x => (x[k].v = n - 1) });
    });
  if (e.k === 'lit') {
    if (e.ty === 'boolean') out.push({ from: String(e.v), to: String(!e.v), make: x => (x.v = !e.v) });
    else if (e.ty === 'int' || e.ty === 'double') out.push({ from: String(e.v), to: String(e.v + 1), make: x => (x.v = e.v + 1) });
    else if (e.ty === 'String' && e.v) out.push({ from: `"${e.v}"`, to: `"${e.v}?"`, make: x => (x.v = e.v + '?') });
  }
  if (e.k === 'name' && names.has(e.n)) out.push({ from: e.n, to: names.get(e.n), make: x => (x.n = names.get(e.n)) });
  if (e.k === 'field' && e.o.k === 'this' && names.has(e.n)) out.push({ from: e.n, to: names.get(e.n), make: x => (x.n = names.get(e.n)) });
  return out;
}

/* all lists of statements in a method: a line can be missing */
function ckBlocks(m) {
  const out = [m.body];
  ckWalk(m.body, e => e.k === 'block' && out.push(e.a));
  return out;
}

/* → [{ project, line, from, to }]: the solution with one mistake in the method “about” */
function ckMutants(sol, about, max = 60) {
  if (!about) return [];
  return ckOnce(sol, `mutants ${about.cls}.${about.n}.${about.ctor}`, () => {
    const cls = sol.p.classes.get(about.cls);
    if (!cls) return [];
    const key = about.ctor ? 'ctors' : 'methods',
      out = [];
    const build = (i, edit, info) => {
      if (out.length >= max) return;
      const list = cls.ast[key].slice(),
        m = structuredClone({ ...list[i], unsup: null });
      edit(m);
      list[i] = m;
      const project = ckWith(sol, cls.name, { ...cls.ast, [key]: list });
      if (!project.errs.some(e => !e.soft) && !project.unsup.length) out.push({ project, ...info });
    };
    cls.ast[key].forEach((m, i) => {
      if ((!about.ctor && m.n !== about.n) || !m.body) return;
      const same = new Map();
      const things = [...m.params.map(p => [p.n, p.type]), ...cls.ast.fields.map(f => [f.n, f.type])];
      things.forEach(([n, ty]) => {
        const like = things.filter(([x, t2]) => x !== n && t2.n === ty.n && t2.dims === ty.dims).map(([x]) => x);
        const params = m.params.map(p => p.n),
          near = like.filter(x => params.includes(x) === params.includes(n));
        if (near[0] || like[0]) same.set(n, near[0] || like[0]);
      });
      const nodes = [];
      ckWalk(m.body, e => nodes.push(e));
      nodes.forEach((e, k) =>
        ckChangesAt(e, same).forEach(c =>
          build(i, copy => {
            let n = 0;
            ckWalk(copy.body, x => {
              if (n++ === k) c.make(x);
            });
          }, { line: e.l, from: c.from, to: c.to }),
        ),
      );
      ckBlocks(m).forEach((b, k) =>
        b.forEach((s, j) => {
          if (s.k === 'expr' && s.e.k !== 'ctor') build(i, copy => ckBlocks(copy)[k].splice(j, 1), { line: s.l, from: '', to: '' });
        }),
      );
    });
    return out;
  });
} // prettier-ignore

/* do these calls give something else with the mistake? */
function ckNotices(list, want, project, steps) {
  const s = jvSnippet(project, list);
  if (!s.run) return true;
  const r = s.run({ limit: Math.max(20000, steps * 20) });
  return r.state !== 'ok' || !!ckCompare(want, r.out);
}

/* → { found, all, missed: [{ line, from, to }] } for a check of the kind 'run' */
function ckStrength(check, sol) {
  const cases = ckExpected(check, sol),
    about = ckAbout(check, sol);
  if (!Array.isArray(cases) || !about) return null;
  return ckOnce(sol, `strength ${check.code} ${about.cls}.${about.n}.${about.ctor}`, () => {
    const all = ckMutants(sol, about);
    const missed = all.filter(m => !cases.some(c => ckNotices(c.list, c.want.out, m.project, c.want.steps)));
    return { found: all.length - missed.length, all: all.length, missed: missed.map(({ line, from, to }) => ({ line, from, to })) };
  });
}
