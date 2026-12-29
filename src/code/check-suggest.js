/* Finds checks for a solution by itself: calls with values that try every way through the methods.

   The values are taken from the numbers in the program (age >= 18 → 17, 18, 19) and some ordinary ones. They are run with the
   solution; those that reach new lines or give new results are kept. The teacher looks at them and changes what he wants. */
const CK_WORDS = ['"Lea"', '"Tom"', '"Zoé"'];
/* Ordinary values only: what a solution does with a negative age or 25 o'clock was not asked in the test, and a student who
   does something else with it is not wrong. Such values come only from an “if” of the solution (see ckNumbers). */
const CK_POOL = {
  int: ['3', '7', '12', '1', '0'],
  long: ['3', '7', '12', '1', '0'],
  short: ['(short) 3', '(short) 7', '(short) 0'],
  byte: ['(byte) 3', '(byte) 7', '(byte) 0'],
  double: ['3', '4.5', '10', '1', '2.25', '0'],
  float: ['3f', '4.5f', '0f'],
  boolean: ['true', 'false'],
  char: ["'a'", "'Z'", "'5'"],
  String: [...CK_WORDS, '"anna"', '""'],
};
/* bigger ones only for methods, not for “new …” */
const CK_BIG = { int: ['25', '100'], long: ['25', '100'], double: ['25', '120.75'] };

/* The numbers of a class that matter → { make, call }: values for “new …” and for methods.
   if (age >= 18) → 17, 18, 19 · while (n < 1000) → the same without negative ones · x % 24 → 23, for methods also 24 */
function ckNumbers(cls) {
  const make = new Set(),
    call = new Set();
  const number = x => {
    const n = x.k === 'un' && x.op === '-' ? { ...x.e, v: -Number(x.e.v) } : x;
    return n.k === 'lit' && ['int', 'long', 'double'].includes(n.ty) && Math.abs(Number(n.v)) < 100000 ? Number(n.v) : null;
  };
  const both = v => [make, call].forEach(s => s.add(String(v)));
  const bodies = [...cls.ast.methods, ...cls.ast.ctors].map(m => m.body),
    loops = new Set(),
    mods = [];
  ckWalk(bodies, e => {
    if (['while', 'for', 'do'].includes(e.k)) ckWalk(e.c, x => loops.add(x));
  });
  ckWalk(bodies, e => {
    const by = (e.k === 'bin' && e.op === '%' && number(e.b)) || (e.k === 'asg' && e.op === '%=' && number(e.right));
    if (by > 1) {
      mods.push(by);
      [by - 1, by].forEach(x => call.add(String(x)));
    }
    if (e.k !== 'bin' || !['<', '>', '<=', '>=', '==', '!='].includes(e.op)) return;
    if ([e.a, e.b].some(x => x.k === 'bin' && x.op === '%')) return; // n % 2 == 0: the 0 says nothing about n
    [e.a, e.b].map(number).forEach(v => v != null && [v, v - 1, v + 1].forEach(x => (x >= 0 || !loops.has(e)) && both(x)));
  });
  if (mods.length) make.add(String(Math.min(...mods) - 1)); // 24 hours, 60 minutes: 23 fits for both
  return { make: [...make], call: [...call] };
} // prettier-ignore

/* values for one parameter, the ordinary ones first; use = 'make' | 'call'; nr = which parameter, so that two never get the same value */
function ckValues(ty, nr, sol, all, use, deep = 0) {
  const turn = a => a.slice(nr % a.length).concat(a.slice(0, nr % a.length));
  const own = CK_POOL[ty.n];
  if (ty.dims === 1 && !ty.args) {
    const a = { int: ['{4, 9, 2, 7}', '{5}', '{-3, 8, 8}'], double: ['{4.5, 9, 2.25}', '{5.5}'], String: ['{"Lea", "Tom"}', '{"Zoé"}'] }[ty.n];
    return a ? a.map(x => `new ${ty.n}[]${x}`) : null;
  }
  if (ty.dims || ty.args) return null;
  if (own) {
    const numbers = all[use],
      big = use === 'call' ? CK_BIG[ty.n] || [] : [];
    const more = ['int', 'long'].includes(ty.n) ? numbers.filter(n => /^-?\d+$/.test(n)) : ty.n === 'double' ? numbers : [];
    return [...turn(own.slice(0, 3)), ...more, ...own.slice(3), ...big];
  }
  const c = sol.p.classes.get(ty.n);
  if (!c || deep > 1 || c.abstract) return null;
  const made = ckMakes(c, sol, deep + 1);
  return made.length ? made.slice(0, 3) : null;
} // prettier-ignore

/* ways to write “new X(…)” */
function ckMakes(cls, sol, deep = 0) {
  const numbers = ckNumbers(cls),
    list = cls.ast.ctors.length ? cls.ast.ctors.filter(m => !m.mods.has('private')) : [{ params: [] }];
  return [...list]
    .sort((a, b) => b.params.length - a.params.length)
    .flatMap(m => ckTuples(m.params.map((p, i) => ckValues(p.type, i, sol, numbers, 'make', deep)), deep ? 14 : 70).map(v => `new ${cls.name}(${v.join(', ')})`)); // prettier-ignore
}

/* combinations: first the n-th value everywhere, then one parameter after the other */
function ckTuples(pools, max) {
  if (pools.some(p => !p)) return [];
  if (!pools.length) return [[]];
  const out = [],
    seen = new Set();
  const add = v => {
    const k = v.join();
    if (!seen.has(k) && out.length < max) {
      seen.add(k);
      out.push(v);
    }
  };
  for (let i = 0; i < 2; i++) add(pools.map(p => p[i % p.length]));
  const longest = Math.max(...pools.map(p => p.length));
  const with_ = (i, k, other) => add(pools.map((q, j) => (j === k ? pools[k][i] : q.includes(other) ? other : q[0])));
  for (let i = 0; i < longest; i++)
    pools.forEach((p, k) => {
      if (i >= p.length) return;
      with_(i, k, '');
      if (pools.length > 1 && /^-?\d/.test(p[i])) ['1', '0'].forEach(x => with_(i, k, x)); // 50 · 1 reaches a limit of 50
    });
  return out;
}

const ckVar = name => name[0].toLowerCase() + name.slice(1, 1) || 'x';

/* what can be seen of an object: by its getters, otherwise the attribute itself */
function ckLooks(cls, v) {
  const getters = cls.ast.methods.filter(m => ckIsGetter(m) && !m.mods.has('static') && !m.mods.has('private'));
  const plain = ty =>
    !ty.dims && (Object.hasOwn(CK_POOL, ty.n) || (ty.args?.length === 1 && ['String', ...Object.values(JV_WRAP)].includes(ty.args[0].n)));
  return cls.ast.fields.filter(f => !f.mods.has('static') && plain(f.type)).map(f => {
    const g = getters.find(m => m.body[0].e.n === f.n);
    return { n: f.n, code: `${v}.${g ? g.n + '()' : f.n};` };
  }); // prettier-ignore
}

/* runs the calls with the solution → what was reached and what came out, or null when they are no use */
function ckTry(project, code) {
  const cases = jvCases(code);
  if (!Array.isArray(cases) || cases.length !== 1) return null;
  const s = jvSnippet(project, cases[0].list);
  if (!s.run) return null;
  const hit = new Set(),
    r = s.run({ limit: 300000, hit });
  if (r.state !== 'ok' || !r.out.length || r.flags.hash) return null;
  return {
    hit,
    list: cases[0].list,
    out: r.out,
    steps: r.steps,
    random: r.flags.random,
    key: JSON.stringify(ckLines(r.out).map(x => x.v)),
  };
}

/* the lines of the methods that have their own check: they do not count for this one */
function ckOtherLines(project, about) {
  const out = new Set(),
    own = new Set();
  for (const c of project.classes.values())
    [...c.ast.ctors, ...c.ast.methods].forEach(m => {
      const mine = c.name === about.cls && m.n === about.n;
      if (mine || !m.mods.has('private')) ckWalk(m.body, e => e.l && (mine ? own : out).add(`${c.name}:${e.l}`));
    });
  own.forEach(l => out.delete(l));
  return out;
}

/* The best few of many possible calls: they reach every way through the method and notice the most mistakes.
   At least two with different results: otherwise “return 13.5;” would pass. */
function ckBest(project, about, codes, mutants, max = 6) {
  const others = ckOtherLines(project, about);
  const tried = codes.slice(0, 200).map(code => ({ code, ...ckTry(project, code) })).filter(x => x.hit); // prettier-ignore
  tried.forEach(
    x => (x.hit = new Set([...x.hit].filter(h => !h.startsWith('undefined:') && !others.has(h.split(':').slice(0, 2).join(':'))))),
  );
  tried.forEach(x => (x.finds = new Set(mutants.filter(m => ckNotices(x.list, x.out, m.project, x.steps)))));
  const out = [],
    hit = new Set(),
    found = new Set(),
    keys = new Set();
  const gain = x => [...x.hit].filter(h => !hit.has(h)).length + [...x.finds].filter(m => !found.has(m)).length;
  while (out.length < max) {
    const rest = tried.filter(x => !out.includes(x));
    if (!rest.length) break;
    let best = rest.reduce((a, b) => (gain(b) > gain(a) ? b : a));
    if (!gain(best)) best = out.length < 2 ? rest.find(x => !keys.has(x.key)) : null;
    if (!best) break;
    out.push(best);
    best.hit.forEach(h => hit.add(h));
    best.finds.forEach(m => found.add(m));
    keys.add(best.key);
  }
  return out.sort((a, b) => codes.indexOf(a.code) - codes.indexOf(b.code));
}

/* → [{ kind, title, … }] for a solution, linked with the lines of the barème where the words fit.
   A generator: it stops after every method, so that the page can go on drawing. */
function* ckSuggestSteps(sol, bareme = []) {
  const traced = jvProject(sol.p.files, { trace: true }),
    out = [];
  const add = c => out.push({ id: uid(), crit: '', rule: '', ...c });
  const run = (title, about, codes) => {
    const best = ckBest(traced, ckMember(about), codes, ckMutants(sol, ckMember(about)));
    if (!best.length || (/\.main\(\)$/.test(about) && best.some(x => x.random))) return; // a different output every time
    add({ kind: 'run', title, about, code: best.map(x => x.code).join(best.some(x => x.code.includes('\n')) ? '\n\n' : '\n') });
  }; // prettier-ignore
  for (const cls of sol.p.classes.values()) {
    if (cls.kind !== 'class') continue;
    const main = cls.ast.methods.some(m => m.n === 'main' && m.mods.has('static')),
      objects = cls.ast.fields.some(f => !f.mods.has('static')) || cls.ast.ctors.length > 0;
    if (main && !objects) continue;
    const v = ckVar(cls.name),
      numbers = ckNumbers(cls),
      makes = cls.abstract ? [] : ckMakes(cls, sol),
      looks = ckLooks(cls, v);
    /* attributes only when the barème has a line for them: otherwise everybody may choose his own */
    const attrs = { kind: 'has', cls: cls.name, what: 'attrs', title: t('Attributes of {c}', { c: cls.name }) };
    if (cls.ast.fields.length && ckFindLine(attrs, bareme, [...sol.p.classes.keys()]).crit) add(attrs);
    if (cls.ast.ctors.length && looks.length)
      run(`${cls.name}()`, `${cls.name}()`, makes.map(m => [`${cls.name} ${v} = ${m};`, ...looks.map(l => l.code)].join('\n'))); // prettier-ignore
    yield out.length;
    /* calls that put something into the object first: e.ajouter(12); e.ajouter(4.5); */
    const fills = not =>
      cls.ast.methods
        .filter(
          m =>
            m.n !== not &&
            m.params.length &&
            m.ret?.n === 'void' &&
            !m.mods.has('static') &&
            !m.mods.has('private') &&
            ckChanged(m, cls).size,
        )
        .slice(0, 3)
        .flatMap(m => {
          const some = ckTuples(m.params.map((p, i) => ckValues(p.type, i + 1, sol, numbers, 'call')), 6).map(a => `${v}.${m.n}(${a.join(', ')});`); // prettier-ignore
          return some.length > 1 ? [some.slice(0, 2), some.slice(0, 3).reverse()] : [];
        });
    const names = [...new Set(cls.ast.methods.map(m => m.n))];
    for (const n of names) {
      const all = cls.ast.methods.filter(m => m.n === n && !m.mods.has('private') && !m.mods.has('abstract'));
      if (!all.length || n === 'main') continue;
      const codes = all.flatMap(m => {
        const args = ckTuples(m.params.map((p, i) => ckValues(p.type, i + 1, sol, numbers, 'call')), 70), // prettier-ignore
          back = m.ret && m.ret.n !== 'void';
        if (m.mods.has('static')) return args.map(a => `${cls.name}.${n}(${a.join(', ')})`);
        const changed = ckChanged(m, cls),
          prints = ckPrints(m);
        let see = looks.filter(l => l.code !== `${v}.${n}();` && (changed.has(l.n) || (!changed.size && !back && !prints)));
        /* an array or a list was changed: another method shows it */
        if (changed.size && !see.length && !back && !prints)
          see = cls.ast.methods
            .filter(x => x.n !== n && !x.params.length && x.ret && x.ret.n !== 'void' && !x.mods.has('static') && !x.mods.has('private'))
            .slice(0, 2)
            .map(x => ({ code: `${v}.${x.n}();` }));
        const quiet = !see.length;
        const one = (make, a, first = []) => {
          const call = `${v}.${n}(${a.join(', ')});`;
          if (quiet && !first.length) return `${make}.${n}(${a.join(', ')})`;
          return [`${cls.name} ${v} = ${make};`, ...first, call, ...see.map(l => l.code)].join('\n');
        };
        /* all values with the first object, all objects with the first values, and objects that were already filled */
        return [
          ...args.slice(0, 1).flatMap(a => makes.map(k => one(k, a))),
          ...fills(n).flatMap(f => makes.slice(0, 6).flatMap(k => args.slice(0, 5).map(a => one(k, a, f)))),
          ...makes.slice(0, 3).flatMap(k => args.map(a => one(k, a))),
        ];
      });
      run(`${n}()`, `${cls.name}.${n}()`, [...new Set(codes)]);
      yield out.length;
    }
  }
  for (const cls of sol.p.classes.values())
    if (cls.ast.methods.some(m => m.n === 'main' && m.mods.has('static') && m.params.length === 1))
      run(t('Output of {c}', { c: cls.name + '.main' }), `${cls.name}.main()`, [`${cls.name}.main(new String[0])`]);
  out.forEach(c => Object.assign(c, ckFindLine(c, bareme, [...sol.p.classes.keys()])));
  return out;
}

function ckSuggest(sol, bareme) {
  const g = ckSuggestSteps(sol, bareme);
  let x;
  do x = g.next();
  while (!x.done);
  return x.value;
}

/* the attributes a method changes, by itself or with the own methods it calls */
function ckChanged(m, cls, seen = new Set()) {
  const out = new Set();
  if (seen.has(m)) return out;
  seen.add(m);
  const local = ckLocals(m),
    fields = new Map(cls.ast.fields.map(f => [f.n, f.type]));
  const field = x => {
    if (x?.k === 'idx') return field(x.o);
    const n = x?.k === 'name' ? !local.has(x.n) && x.n : x?.k === 'field' && x.o.k === 'this' && x.n;
    return n && fields.has(n) ? n : '';
  };
  ckWalk(m.body, e => {
    if (e.k === 'asg' || e.k === 'inc') out.add(field(e.k === 'asg' ? e.left : e.e));
    if (e.k !== 'call') return;
    if (!e.o || e.o.k === 'this') cls.ast.methods.filter(x => x.n === e.n).forEach(x => ckChanged(x, cls, seen).forEach(n => out.add(n)));
    else if (fields.get(field(e.o))?.n !== 'String') out.add(field(e.o)); // noms.add(…)
  });
  out.delete('');
  return out;
} // prettier-ignore

function ckPrints(m) {
  let yes = false;
  ckWalk(m.body, e => e.k === 'call' && /^print(ln|f)?$/.test(e.n) && (yes = true));
  return yes;
}

const ckLocals = m => {
  const s = new Set(m.params.map(p => p.n));
  ckWalk(m.body, e => e.k === 'var' && e.vars.forEach(v => s.add(v.n)));
  return s;
};

/* the line of the barème that speaks about this check: “2b calculerSurface()”, “Constructeur”, “Attributs” */
function ckFindLine(c, bareme, classes = (CR?.sol || []).map(x => x.name)) {
  const words = {
    ctor: /construct|konstruktor/i,
    attrs: /attribut/i,
    main: /\bmain\b|programme principal|hauptprogramm/i,
  };
  const about = ckMember(c.about),
    has = c.kind === 'has',
    rx = has
      ? words.attrs
      : about?.ctor
        ? words.ctor
        : about?.n === 'main'
          ? words.main
          : about
            ? new RegExp(`(^|[^\\p{L}\\p{N}_])${about.n.replace(/\$/g, '\\$')}([^\\p{L}\\p{N}_]|$)`, 'iu')
            : null;
  if (!rx) return {};
  const cls = has ? c.cls : about.cls;
  const names = (text, n) => new RegExp(`\\b${n}\\b`).test(text);
  /* “Attributs de Compte” is not the line for the attributes of Nombre */
  const score = text => {
    if (!rx.test(text || '')) return 0;
    if (names(text, cls)) return 3;
    return classes.some(n => n !== cls && names(text, n)) ? 0 : 2;
  };
  let best = { n: 0 };
  bareme.forEach(b => {
    const own = score(b.label);
    if (own > best.n) best = { n: own, crit: b.id, rule: '' };
    (b.rules || []).filter(r => r.pts > 0).forEach(r => {
      if (score(r.text) > best.n) best = { n: score(r.text), crit: b.id, rule: r.id };
    });
    if (score(b.answer) - 1 > best.n) best = { n: score(b.answer) - 1, crit: b.id, rule: '' };
  }); // prettier-ignore
  return best.n ? { crit: best.crit, rule: best.rule } : {};
}

/* tests written as text: “## name” and the calls below it */
function ckFromText(text) {
  const parts = String(text).replace(/\r\n?/g, '\n').split(/^##[ \t]*/m), // prettier-ignore
    out = [];
  parts.forEach((p, i) => {
    const [first, ...rest] = i ? p.split('\n') : ['', p];
    const code = (i ? rest.join('\n') : p).split('\n').filter(l => !/^\s*#/.test(l)).join('\n').trim(); // prettier-ignore
    if (code) out.push({ id: uid(), kind: 'run', title: first.trim(), about: '', code, crit: '', rule: '' });
  });
  return out;
}
