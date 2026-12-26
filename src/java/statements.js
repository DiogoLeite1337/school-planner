/* Java runner, step 7: statements → functions.

   JVS has an entry for every kind of statement. It gives back { run, ok }: run(f) returns 0 (go on), 1 (break), 2 (continue)
   or 3 (return, the value is in JVM.ret); ok = false when nothing behind it can ever be reached. */
const jvLoopStep = line => {
  if (++JVM.steps > JVM.limit) throw new JvStop('loop', { line });
};

const jvNothing = { run: () => 0, ok: true };

/* notes that this statement was reached: to find values that try every way through a method */
const jvTraced = (run, where) => f => {
  JVM.hit?.add(where);
  return run(f);
};

/* a list of statements; what stands behind a return is a mistake in Java */
function jvList(list, cx) {
  const runs = [];
  let ok = true,
    said = false;
  list.forEach(s => {
    if (!ok && !said) {
      cx.err('unreach', {}, s.l);
      said = true;
    }
    const n = JVS[s.k](s, cx);
    runs.push(cx.p.trace && s.k !== 'block' ? jvTraced(n.run, `${cx.cls?.name}:${s.l}:${s.k}`) : n.run);
    ok = said ? n.ok : ok && n.ok;
  });
  const [a, b] = runs;
  const run =
    runs.length === 0
      ? () => 0
      : runs.length === 1
        ? a
        : runs.length === 2
          ? f => a(f) || b(f)
          : f => {
              for (let i = 0; i < runs.length; i++) {
                const c = runs[i](f);
                if (c) return c;
              }
              return 0;
            };
  return { run, ok };
}

function jvScope(cx, fn) {
  cx.scopes.push(new Map());
  try {
    return fn();
  } finally {
    cx.scopes.pop();
  }
}

/* the body of a loop: collects what break and continue leave behind */
function jvLoopBody(body, cx, more = {}) {
  const loop = { brk: [], cont: [], ...more };
  cx.loops.push(loop);
  const n = jvScope(cx, () => JVS[body.k](body, cx));
  cx.loops.pop();
  return { ...n, ...loop };
}

const jvMeet = (set, list) => list.reduce((a, b) => a & b, set);

const JVS = {
  empty: () => jvNothing,

  block: (s, cx) => jvScope(cx, () => jvList(s.a, cx)),

  var: (s, cx) => {
    const runs = [];
    s.vars.forEach(x => {
      let ty,
        n = null;
      if (s.type.n === 'var' && !s.type.args && !s.type.dims) {
        if (!x.init || x.init.k === 'arrinit' || x.dims) return void cx.err('var-init', { n: x.n }, x.l);
        n = cx.val(x.init);
        if (n.ty === JV_T.null) n = cx.err('var-init', { n: x.n }, x.l);
        ty = n.ty;
      } else ty = cx.type({ ...s.type, dims: s.type.dims + x.dims });
      if (ty.void) ty = cx.err('bad-start', { y: 'void' }, x.l).ty;
      /* the variable is known in its own first value, but has none yet */
      const v = cx.declare(x.n, ty, x.l, { final: s.final, init: !!x.init });
      if (!x.init) return;
      let run;
      if (n) run = n.run;
      else if (ty.err) {
        if (x.init.k !== 'arrinit') cx.val(x.init);
        run = () => null;
      } else if (x.init.k === 'arrinit') run = cx.fit(x.init, ty);
      else {
        const value = cx.want(x.init, ty);
        run = cx.fits(value, ty, x.init.l);
        if (s.final && value.c && (ty.prim || jvIsText(ty)) && !cx.broken) v.c = { v: ty.prim ? run() : value.c.v };
      }
      cx.set |= v.bit;
      const at = v.at;
      runs.push(f => {
        f[at] = run(f);
      });
    });
    const a = runs[0];
    if (!runs.length) return jvNothing;
    return { run: runs.length === 1 ? f => (a(f), 0) : f => (runs.forEach(r => r(f)), 0), ok: true };
  },

  expr: (s, cx) => {
    if (s.e.k === 'call' || !cx.see) {
      const n = cx.expr(s.e);
      if (cx.see && !n.ty.void && !n.ty.err && !n.quiet && !n.type) return cx.see(n, s);
      if (n.type) cx.err('no-var', { n: s.e.n }, s.l);
      return { run: f => (n.run(f), 0), ok: true };
    }
    const n = cx.val(s.e);
    if (n.ty.err || ['asg', 'inc', 'new'].includes(s.e.k)) return { run: f => (n.run(f), 0), ok: true };
    return cx.see(n, s);
  },

  if: (s, cx) => {
    const c = cx.bool(s.c);
    cx.set = c.yes;
    const part = (x, n) => (cx.p.trace ? { ...n, run: jvTraced(n.run, `${cx.cls?.name}:${s.l}:${x}`) } : n);
    const a = part(
        'then',
        jvScope(cx, () => JVS[s.a.k](s.a, cx)),
      ),
      after = cx.set;
    cx.set = c.no;
    const b = part('else', s.b ? jvScope(cx, () => JVS[s.b.k](s.b, cx)) : jvNothing);
    cx.set &= after;
    const x = c.run,
      p = a.run,
      q = b.run;
    return { run: s.b || cx.p.trace ? f => (x(f) ? p(f) : q(f)) : f => (x(f) ? p(f) : 0), ok: a.ok || b.ok };
  },

  while: (s, cx) => {
    const c = cx.bool(s.c),
      line = s.l;
    if (c.c?.v === false) cx.err('unreach', {}, s.body.l);
    cx.set = c.yes;
    const b = jvLoopBody(s.body, cx);
    cx.set = jvMeet(c.no, b.brk);
    const x = c.run,
      run = b.run;
    return {
      run: f => {
        while (x(f)) {
          jvLoopStep(line);
          const k = run(f);
          if (k === 1) break;
          if (k === 3) return 3;
        }
        return 0;
      },
      ok: c.c?.v !== true || b.brk.length > 0,
    };
  },

  do: (s, cx) => {
    const b = jvLoopBody(s.body, cx),
      reach = b.ok || b.cont.length > 0;
    cx.set = jvMeet(cx.set, b.cont);
    const c = cx.bool(s.c),
      line = s.l;
    cx.set = jvMeet(c.no, b.brk);
    const x = c.run,
      run = b.run;
    return {
      run: f => {
        do {
          jvLoopStep(line);
          const k = run(f);
          if (k === 1) break;
          if (k === 3) return 3;
        } while (x(f));
        return 0;
      },
      ok: (reach && c.c?.v !== true) || b.brk.length > 0,
    };
  },

  for: (s, cx) =>
    jvScope(cx, () => {
      const init = jvList(s.init, cx).run,
        c = s.c ? cx.bool(s.c) : { run: () => true, c: { v: true }, yes: cx.set, no: -1n },
        line = s.l;
      if (c.c?.v === false) cx.err('unreach', {}, s.body.l);
      cx.set = c.yes;
      const b = jvLoopBody(s.body, cx);
      cx.set = jvMeet(cx.set, b.cont);
      const step = jvList(s.step, cx).run;
      cx.set = jvMeet(c.no, b.brk);
      const x = c.run,
        run = b.run;
      return {
        run: f => {
          for (init(f); x(f); step(f)) {
            jvLoopStep(line);
            const k = run(f);
            if (k === 1) break;
            if (k === 3) return 3;
          }
          return 0;
        },
        ok: c.c?.v !== true || b.brk.length > 0,
      };
    }),

  each: (s, cx) =>
    jvScope(cx, () => {
      const list = cx.val(s.e),
        line = s.l,
        x = s.v.vars[0];
      const el = list.ty.el || (list.ty.lib && /^(ArrayList|List)$/.test(list.ty.name) ? list.ty.args[0] : null);
      if (!list.ty.err && !el) cx.err('each', { t: list.ty.id }, line);
      const ty = s.v.type.n === 'var' && !s.v.type.dims ? el || JV_T.err : cx.type({ ...s.v.type, dims: s.v.type.dims + x.dims });
      let now = null;
      const conv = el && !ty.err ? cx.fits({ ty: el, run: () => now }, ty, line, 'loose') : () => null;
      const v = cx.declare(x.n, ty, x.l, { final: s.v.final, init: true });
      const before = cx.set;
      cx.set |= v.bit;
      const b = jvLoopBody(s.body, cx);
      cx.set = jvMeet(before, b.brk);
      const at = v.at,
        run = b.run,
        src = list.run;
      return {
        run: f => {
          const o = src(f);
          if (o === null) jvNpe(line);
          const mod = o.mod;
          for (let i = 0; o.mod === undefined ? i < o.a.length : i !== o.a.length; i++) {
            if (o.mod !== mod) jvThrow('ConcurrentModificationException', '', line);
            jvLoopStep(line);
            now = o.a[i];
            f[at] = conv(f);
            const k = run(f);
            if (k === 1) break;
            if (k === 3) return 3;
          }
          return 0;
        },
        ok: true,
      };
    }),

  switch: (s, cx) =>
    jvScope(cx, () => {
      const e = cx.val(s.e),
        prim = jvUnbox(e.ty) || e.ty,
        text = jvIsText(e.ty),
        line = s.l;
      const good = e.ty.err || text || (prim.num > 0) & (prim.num <= 3);
      if (!good) cx.err('switch', { t: e.ty.id }, line);
      const start = cx.set,
        at = new Map();
      let def = -1,
        fall = -1n,
        ok = true;
      const loop = { brk: [], cont: null, isSwitch: true };
      cx.loops.push(loop);
      const runs = s.groups.map((g, i) => {
        cx.set = start;
        g.labels.forEach(l => {
          if (l.def) {
            if (def >= 0) cx.err('dup-case', { x: 'default' }, l.l);
            def = i;
            return;
          }
          const n = cx.val(l.e);
          if (n.ty.err || !good || e.ty.err) return;
          if (!n.c) return void cx.err('case-const', {}, l.l);
          const run = cx.fits(n, text ? e.ty : prim, l.l),
            v = text ? n.c.v : run();
          if (at.has(v)) cx.err('dup-case', { x: text ? `"${v}"` : prim === JV_T.char ? `'${String.fromCharCode(v)}'` : v }, l.l);
          at.set(v, i);
        });
        cx.set = i ? start & fall : start;
        const n = jvList(g.a, cx);
        fall = cx.set;
        ok = n.ok;
        return n.run;
      });
      cx.loops.pop();
      cx.set = jvMeet(s.groups.length ? fall : start, loop.brk);
      if (def < 0) cx.set &= start;
      const run = e.run,
        boxed = !e.ty.prim && !text;
      return {
        run: f => {
          const v = run(f);
          if (v === null) jvNpe(line);
          const from = at.get(text || boxed ? v.v : v) ?? def;
          if (from < 0) return 0;
          for (let i = from; i < runs.length; i++) {
            const k = runs[i](f);
            if (k === 1) return 0;
            if (k) return k;
          }
          return 0;
        },
        ok: ok || def < 0 || loop.brk.length > 0,
      };
    }),

  break: (s, cx) => {
    const l = cx.loops[cx.loops.length - 1];
    if (!l) cx.err('break-out', { x: 'break' }, s.l);
    else l.brk.push(cx.set);
    cx.set = -1n;
    return { run: () => 1, ok: false };
  },

  continue: (s, cx) => {
    const l = cx.loops.findLast(x => !x.isSwitch);
    if (!l) cx.err('break-out', { x: 'continue' }, s.l);
    else l.cont.push(cx.set);
    cx.set = -1n;
    return { run: () => 2, ok: false };
  },

  return: (s, cx) => {
    let run = null;
    if (s.e) {
      if (!cx.ret) {
        cx.val(s.e);
        cx.err('ret-void', {}, s.l);
      } else if (cx.ret.err) cx.val(s.e);
      else run = cx.fit(s.e, cx.ret);
    } else if (cx.ret && !cx.ret.err) cx.err('ret-missing', { t: cx.ret.id }, s.l);
    if (cx.ctor && cx.blank) cx.returns.push(cx.set);
    cx.set = -1n;
    return {
      run: run
        ? f => {
            JVM.ret = run(f);
            return 3;
          }
        : () => 3,
      ok: false,
    };
  },
};
