/* Java runner, step 6: expressions → functions.

   Every kind of expression has its entry in JVX: it checks the types like the compiler of Java and gives back
   { ty, run, c?, yes?, no? }: the type, the function that calculates it (f = the variables of the method, f[0] = this),
   c = { v } when the value is known before the program runs, yes / no = which variables have a value when it is true / false. */

/* what is known while one method is being read */
class JvCx {
  constructor(project, o = {}) {
    Object.assign(this, {
      p: project,
      types: project.types,
      cls: null, // the class it stands in
      stat: false, // static: there is no “this”
      ret: null, // type of the result
      ctor: false,
      free: false, // test calls may use private things
      see: null, // test calls: what to do with a value that stands alone
      scopes: [new Map()],
      slots: 1,
      set: 0n, // the variables that have a value here, one bit each; -1n behind a return
      bits: 0n,
      blank: null, // final attributes that the constructor has to set: name → bit
      loops: [],
      errs: [],
      broken: false,
      ...o,
    });
  }
  bit() {
    return 1n << this.bits++;
  }
  err(code, args, line) {
    this.errs.push({ code, args: args || {}, line });
    return this.bad();
  }
  /* cannot run, and the reason was said somewhere else */
  bad() {
    this.broken = true;
    return { ty: JV_T.err, run: () => null };
  }
  find(name) {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const v = this.scopes[i].get(name);
      if (v) return v;
    }
    return null;
  }
  declare(name, ty, line, more) {
    if (this.find(name)) this.err('dup-var', { n: name }, line);
    const v = { n: name, ty, at: this.slots++, bit: this.bit(), loop: this.loops.length, ...more };
    this.scopes[this.scopes.length - 1].set(name, v);
    return v;
  }
  type(ast) {
    return this.p.type(ast, this);
  }
  expr(e) {
    return JVX[e.k](e, this);
  }
  /* an expression that must have a value */
  val(e) {
    const n = this.expr(e);
    if (n.ty.void) return this.err('void-val', { n: e.n || '' }, e.l);
    if (n.type) return this.err('no-var', { n: e.n }, e.l);
    return n;
  }
  /* a value for a variable, an argument … of this type */
  fit(e, to, mode = 'assign') {
    const n = e.k === 'arrinit' ? jvArrayInit(e, to, this) : this.want(e, to);
    return this.fits(n, to, e.l, mode);
  }
  fits(n, to, line, mode = 'assign') {
    const run = jvConvert(n, to, mode, this.types, line);
    if (run) return run;
    this.err(n.ty.num > 0 && to.num > 0 ? 'lossy' : 'types', { from: n.ty.id, to: to.id }, line);
    return () => null;
  }
  /* new ArrayList<>() learns from the left side what is in it */
  want(e, to) {
    let x = e;
    while (x.k === 'par') x = x.e;
    if (x.k === 'new' && x.type.diamond) return JVX.new(x, this, to);
    return this.val(e);
  }
  bool(e) {
    const n = this.val(e);
    const run = jvConvert(n, JV_T.boolean, 'assign', this.types, e.l);
    if (!run) return { ...this.err('types', { from: n.ty.id, to: 'boolean' }, e.l), ...this.ways({}) };
    return { ...n, run, ...this.ways(n) };
  }
  ways(n) {
    if (n.c?.v === true) return { yes: this.set, no: -1n };
    if (n.c?.v === false) return { yes: -1n, no: this.set };
    return { yes: n.yes ?? this.set, no: n.no ?? this.set };
  }
}

const jvLit = (ty, v) => {
  if (ty.name === 'String') {
    const s = jvConst(v);
    return { ty, run: () => s, c: { v } };
  }
  return { ty, run: () => v, c: { v } };
};

/* ---------- calculating ---------- */
const jvDiv0 = line => jvThrow('ArithmeticException', '/ by zero', line);

const JV_CALC = {
  int: {
    '+': (a, b) => (a + b) | 0,
    '-': (a, b) => (a - b) | 0,
    '*': Math.imul,
    '/': (a, b, l) => (b === 0 ? jvDiv0(l) : (a / b) | 0),
    '%': (a, b, l) => (b === 0 ? jvDiv0(l) : (a % b) | 0),
    '&': (a, b) => a & b,
    '|': (a, b) => a | b,
    '^': (a, b) => a ^ b,
  },
  long: {
    '+': (a, b) => jvL(a + b),
    '-': (a, b) => jvL(a - b),
    '*': (a, b) => jvL(a * b),
    '/': (a, b, l) => (b === 0n ? jvDiv0(l) : jvL(a / b)),
    '%': (a, b, l) => (b === 0n ? jvDiv0(l) : a % b),
    '&': (a, b) => a & b,
    '|': (a, b) => a | b,
    '^': (a, b) => a ^ b,
  },
  float: {
    '+': (a, b) => Math.fround(a + b),
    '-': (a, b) => Math.fround(a - b),
    '*': (a, b) => Math.fround(a * b),
    '/': (a, b) => Math.fround(a / b),
    '%': (a, b) => Math.fround(a % b),
  },
  double: { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b },
  boolean: { '&': (a, b) => a && b, '|': (a, b) => a || b, '^': (a, b) => a !== b },
};

const JV_COMPARE = {
  '<': (a, b) => a < b,
  '>': (a, b) => a > b,
  '<=': (a, b) => a <= b,
  '>=': (a, b) => a >= b,
  '==': (a, b) => a === b,
  '!=': (a, b) => a !== b,
};

const JV_SHIFT = {
  int: { '<<': (a, b) => a << b, '>>': (a, b) => a >> b, '>>>': (a, b) => (a >>> b) | 0 },
  long: {
    '<<': (a, b) => jvL(a << BigInt(b & 63)),
    '>>': (a, b) => a >> BigInt(b & 63),
    '>>>': (a, b) => jvL(BigInt.asUintN(64, a) >> BigInt(b & 63)),
  },
};

/* the value of a number type as a function of the raw value: unboxing and widening */
function jvRaw(from, to, line) {
  const p = jvUnbox(from),
    c = jvNumConv((p || from).id, to.id);
  if (!p) return c;
  return v => {
    if (v === null) jvNpe(line);
    return c ? c(v.v) : v.v;
  };
}

/* a op b for two types → { ty, fn(a, b) } or null when Java does not allow it */
function jvArith(op, ta, tb, line) {
  const a = jvUnbox(ta) || ta,
    b = jvUnbox(tb) || tb;
  const make = (ty, t, fn, tb2 = t) => {
    const x = jvRaw(ta, t, line),
      y = jvRaw(tb, tb2, line);
    if (!x && !y) return { ty, fn: fn.length > 2 ? (p, q) => fn(p, q, line) : fn };
    return { ty, fn: (p, q) => fn(x ? x(p) : p, y ? y(q) : q, line) };
  };
  if (a === JV_T.boolean && b === JV_T.boolean) {
    if (JV_CALC.boolean[op]) return make(JV_T.boolean, a, JV_CALC.boolean[op]);
    return (op === '==' || op === '!=') && (ta.prim || tb.prim) ? make(JV_T.boolean, a, JV_COMPARE[op]) : null;
  }
  if (!(a.num > 0) || !(b.num > 0)) return null;
  if (op === '<<' || op === '>>' || op === '>>>') {
    const l = jvBig(a),
      r = jvBig(b);
    if (l.num > 4 || r.num > 4) return null;
    const fn = JV_SHIFT[l.id][op];
    return make(l, l, r === JV_T.long ? (x, y) => fn(x, Number(BigInt.asIntN(32, y))) : fn, r);
  }
  const t = jvBig(a.num > b.num ? a : b);
  if (Object.hasOwn(JV_COMPARE, op)) return (op === '==' || op === '!=') && !ta.prim && !tb.prim ? null : make(JV_T.boolean, t, JV_COMPARE[op]);
  return JV_CALC[t.id][op] ? make(t, t, JV_CALC[t.id][op]) : null;
} // prettier-ignore

/* value → text for + */
const jvToText = ty => (ty.prim ? (ty.id === 'int' ? String : v => jvPrimText(ty.id, v)) : jvRefText);

function jvJoin(a, b, types) {
  const x = jvToText(a.ty),
    y = jvToText(b.ty),
    ra = a.run,
    rb = b.run,
    ty = types.lib('String');
  if (a.c && b.c) return jvLit(ty, x(a.run()) + y(b.run()));
  return {
    ty,
    run: f => {
      const p = ra(f),
        q = rb(f);
      return jvText(x(p) + y(q));
    },
  };
}

const jvIsText = t => t.name === 'String' && !!t.lib;

/* ---------- names ---------- */
/* an attribute, also from the classes above */
function jvField(cls, name) {
  for (const c of jvParents(cls)) if (c.fields.has(name)) return c.fields.get(name);
  return null;
}

const jvLost = (cls, name) => jvParents(cls).some(c => c.lost.has(name) || c.badHead);

function jvUseField(x, o, line, cx) {
  if (x.vis === 'private' && x.cls !== cx.cls && !cx.free) return cx.err('private', { n: x.n, c: x.cls.name }, line);
  if (!x.ty || x.ty.err) return cx.bad();
  if (x.stat) {
    const c = x.constant();
    if (c) return jvLit(x.ty, c.v);
    const cls = x.cls,
      at = x.at;
    return { ty: x.ty, run: () => jvReady(cls)[at] };
  }
  const at = x.at,
    c = x.constant();
  if (c) return { ...jvLit(x.ty, c.v), c: o ? undefined : c };
  if (!o)
    return {
      ty: x.ty,
      run: f => f[0].f[at],
    };
  return {
    ty: x.ty,
    run: f => {
      const v = o(f);
      return v === null ? jvNpe(line) : v.f[at];
    },
  };
}

/* a name alone: variable, attribute or class */
function jvName(e, cx) {
  const v = cx.find(e.n);
  if (v) {
    if (v.ty.err) return cx.bad();
    if (!(cx.set & v.bit) && cx.set !== -1n) return cx.err('uninit', { n: e.n }, e.l);
    if (v.c) return jvLit(v.ty, v.c.v);
    const at = v.at;
    return { ty: v.ty, run: f => f[at] };
  }
  const x = cx.cls && jvField(cx.cls, e.n);
  if (x) {
    if (cx.stat && !x.stat) return cx.err('static', { n: e.n }, e.l);
    if (cx.first && x.cls === cx.cls && x.stat === cx.first.stat && x.order >= cx.first.order) return cx.err('forward', { n: e.n }, e.l);
    if (cx.blank?.has(e.n) && !(cx.set & cx.blank.get(e.n)) && cx.set !== -1n) return cx.err('uninit', { n: e.n }, e.l);
    return jvUseField(x, null, e.l, cx);
  }
  if (e.n === 'java' || e.n === 'javax') return jvNo(e.n + '.…', e.l);
  const ty = cx.p.typeNamed(e.n, cx, e.l, true);
  if (ty) return { type: ty, ty: JV_T.err, run: () => null };
  if (cx.cls && jvLost(cx.cls, e.n)) return cx.bad();
  return cx.err('no-var', { n: e.n }, e.l);
}

/* the thing in front of a dot: an object or a class */
function jvBefore(e, cx) {
  const n = e.k === 'name' ? jvName(e, cx) : cx.expr(e);
  if (n.ty.void) return cx.err('void-val', { n: e.n || '' }, e.l);
  return n;
}

/* ---------- places where a value can be stored ---------- */
/* → { ty, prep(f) → r, get(r, f), put(r, v, f), local? } */
function jvPlace(e, cx, write) {
  if (e.k === 'par') return jvPlace(e.e, cx, write);
  if (e.k === 'name') {
    const v = cx.find(e.n);
    if (v) {
      if (v.ty.err) return { ...cx.bad(), prep: () => 0 };
      if (v.final && write) {
        if (v.init) return cx.err('final', { n: e.n }, e.l);
        if (v.done || v.loop !== cx.loops.length) return jvNo('final', e.l);
        v.done = true;
      }
      const at = v.at;
      return { ty: v.ty, local: v, prep: () => 0, get: (r, f) => f[at], put: (r, x, f) => (f[at] = x) };
    }
  }
  if (e.k === 'idx') {
    const o = cx.val(e.o),
      i = jvIndex(e.i, cx),
      line = e.l;
    if (o.ty.err || i.ty.err) return cx.bad();
    if (!o.ty.el) return cx.err('not-array', { t: o.ty.id }, line);
    const check = r => {
      if (r[0] === null) jvNpe(line);
      if (r[1] < 0 || r[1] >= r[0].a.length)
        jvThrow('ArrayIndexOutOfBoundsException', `Index ${r[1]} out of bounds for length ${r[0].a.length}`, line);
      return r[0].a;
    };
    return { ty: o.ty.el, prep: f => [o.run(f), i.run(f)], get: r => check(r)[r[1]], put: (r, x) => (check(r)[r[1]] = x) };
  }
  if (e.k === 'name' || e.k === 'field') {
    let x,
      o = null,
      own = e.k === 'name' || e.o.k === 'this';
    if (e.k === 'name') {
      x = cx.cls && jvField(cx.cls, e.n);
      if (!x) {
        const n = jvName(e, cx);
        return n.type ? cx.err('no-var', { n: e.n }, e.l) : n.ty.err ? n : cx.err('not-var', {}, e.l);
      }
      if (cx.stat && !x.stat) return cx.err('static', { n: e.n }, e.l);
    } else {
      const n = jvBefore(e.o, cx);
      if (!n.type && n.ty.err) return n;
      const t = n.type || n.ty;
      if (t.el && e.n === 'length') return cx.err('final', { n: 'length' }, e.l);
      if (!t.cls) return JVX.field(e, cx).ty.err ? cx.bad() : cx.err('final', { n: e.n }, e.l);
      x = cx.p.field(t.cls, e.n, cx);
      if (!x) return jvNoField(t, e, cx);
      if (n.type && !x.stat) return cx.err('static', { n: e.n }, e.l);
      if (!n.type && !own) o = n.run;
    }
    if (x.vis === 'private' && x.cls !== cx.cls && !cx.free) return cx.err('private', { n: x.n, c: x.cls.name }, e.l);
    if (!x.ty || x.ty.err) return cx.bad();
    if (x.final && write && !cx.free) {
      const bit = own && cx.blank?.get(x.n);
      if (!bit) return cx.err('final', { n: x.n }, e.l);
      if (cx.set & bit || cx.loops.length) jvNo('final', e.l);
      return { ...jvFieldPlace(x, o, e.l), blank: bit };
    }
    return jvFieldPlace(x, o, e.l);
  }
  cx.expr(e);
  return cx.err('not-var', {}, e.l);
}

const jvNo = (what, line) => {
  throw new JvUnsup(what, line);
};

function jvFieldPlace(x, o, line) {
  const at = x.at,
    cls = x.cls,
    ty = x.ty;
  if (x.stat) return { ty, prep: () => 0, get: () => jvReady(cls)[at], put: (r, v) => (jvReady(cls)[at] = v) };
  if (!o) return { ty, prep: () => 0, get: (r, f) => f[0].f[at], put: (r, v, f) => (f[0].f[at] = v) };
  const ok = r => (r === null ? jvNpe(line) : r.f);
  return { ty, prep: o, get: r => ok(r)[at], put: (r, v) => (ok(r)[at] = v) };
}

function jvNoField(t, e, cx) {
  if (t.cls && jvLost(t.cls, e.n)) return cx.bad();
  if (t.prim) return cx.err('deref', { t: t.id }, e.l);
  return cx.err('no-field', { n: e.n, c: t.id }, e.l);
}

function jvIndex(e, cx) {
  const n = cx.val(e);
  if (n.ty.err) return n;
  const p = jvUnbox(n.ty) || n.ty;
  if (!(p.num > 0)) return cx.err('types', { from: n.ty.id, to: 'int' }, e.l);
  if (p.num > 3) return cx.err('lossy', { from: n.ty.id, to: 'int' }, e.l);
  return { ty: JV_T.int, run: jvConvert(n, JV_T.int, 'loose', cx.types, e.l) };
}

/* ---------- methods ---------- */
/* the methods of the library as objects like those of a class */
const JV_LIB_CACHE = new Map();

function jvLibMethods(name) {
  if (!JV_LIB_CACHE.has(name)) {
    const map = new Map();
    Object.entries(JV_LIB[name].methods || {}).forEach(([k, run]) => {
      const m = k.match(/^(static )?(\w+)\((.*)\) (.+)$/);
      if (!map.has(m[2])) map.set(m[2], []);
      map.get(m[2]).push({ n: m[2], lib: run, stat: !!m[1], specs: m[3] ? m[3].split(/,(?![^<]*>)/) : [], back: m[4] });
    });
    JV_LIB_CACHE.set(name, map);
  }
  return JV_LIB_CACHE.get(name);
}

/* of these methods all versions are known: when no one fits it is a mistake, otherwise nobody can say */
const JV_COMPLETE = {
  String: 'length isEmpty charAt equals equalsIgnoreCase concat endsWith substring trim repeat toCharArray compareTo',
  Math: 'abs max min pow round random sqrt floor ceil sin cos tan asin acos atan cbrt exp log log10 hypot toRadians toDegrees atan2 rint',
  ArrayList: 'size isEmpty get set add clear contains indexOf remove',
  List: 'size isEmpty get set add clear contains indexOf remove',
  PrintStream: 'print println',
};

const jvSig = ps => ps.map(p => p.id).join(', ');

function jvLibPick(t, name, stat) {
  return (jvLibMethods(t.name).get(name) || []).map(m => ({
    ...m,
    ps: m.specs.map(s => (s === 'Object...' ? s : null)),
    owner: t,
    many: m.specs.at(-1) === 'Object...',
  })).filter(m => !stat || m.stat); // prettier-ignore
}

/* which of the methods fits the arguments? → { m, runs } | { none } | { err } */
function jvChoose(list, args, cx) {
  if (args.some(a => a.ty.err)) return { err: true };
  const at = a => a.line;
  for (const mode of ['strict', 'loose']) {
    const ok = [];
    list.forEach(m => {
      if (m.many || m.ps.length !== args.length || m.ps.some(p => !p || p.err)) return;
      const runs = args.map((a, i) => jvConvert(a, m.ps[i], mode, cx.types, at(a)));
      if (runs.every(Boolean)) ok.push({ m, runs });
    });
    if (ok.length === 1) return ok[0];
    if (ok.length) {
      const below = (p, q) => p.m.ps.every((x, i) => (x.prim && q.m.ps[i].prim ? jvWidens(x, q.m.ps[i]) || x === q.m.ps[i] : jvSub_(x, q.m.ps[i])));
      const best = ok.filter(p => ok.every(q => p === q || below(p, q)));
      if (!best.length) return { many: true };
      return best.find(p => !p.m.abstract) || best[0];
    }
  }
  for (const m of list.filter(x => x.many)) {
    const n = m.ps.length - 1;
    if (args.length < n) continue;
    const runs = args.map((a, i) => jvConvert(a, i < n ? m.ps[i] : cx.types.lib('Object'), 'loose', cx.types, at(a)));
    if (runs.every(Boolean)) {
      if (args.length === n + 1 && (args[n].ty.el || args[n].ty === JV_T.null)) return { many: true };
      return { m, runs };
    }
  }
  return { none: true };
} // prettier-ignore

const jvArgs = (list, cx) =>
  list.map(a => {
    if (a.k === 'new' && a.type.diamond) jvNo('f(new ArrayList<>())', a.l);
    return { ...cx.val(a), line: a.l };
  });

/* a method that is not there, or does not fit */
function jvNoMethod(t, name, list, args, line, cx, unique) {
  if (args.some(a => a.ty.err)) return cx.bad();
  if (t.cls) {
    if (jvLost(t.cls, name)) return cx.bad();
    if (!list.length) return cx.err('no-method', { n: name, c: t.cls.name, got: jvSig(args.map(a => a.ty)) }, line);
    if (list.some(m => m.ps.some(p => p.err))) return cx.bad();
    return cx.err('bad-args', { n: name, c: t.cls.name, got: jvSig(args.map(a => a.ty)), need: list.map(m => jvSig(m.ps)) }, line);
  }
  const known = JV_KNOWN[t.name] || JV_KNOWN[{ Long: 'Integer', Short: 'Integer', Byte: 'Integer', Float: 'Double', List: 'ArrayList' }[t.name]];
  if (!list.length && known && !known.has(name) && !JV_KNOWN.Object.has(name) && !/^(Long|Short|Byte|Float)$/.test(t.name))
    return cx.err('no-method', { n: name, c: t.id, got: jvSig(args.map(a => a.ty)) }, line);
  if (list.length && !unique && JV_COMPLETE[t.name]?.split(' ').includes(name))
    return cx.err('bad-args', { n: name, c: t.id, got: jvSig(args.map(a => a.ty)), need: [...new Set(list.map(m => m.specs.join(', ')))] }, line);
  return jvNo(`${t.name}.${name}(${jvSig(args.map(a => a.ty))})`, line);
} // prettier-ignore

/* System.out.println(…) and print(…) */
function jvPrintCall(e, cx) {
  const args = jvArgs(e.a, cx),
    nl = e.n === 'println' ? '\n' : '';
  if (args.some(a => a.ty.err)) return cx.bad();
  if (e.n === 'printf' || e.n === 'format') {
    const list = jvLibPick(cx.types.lib('String'), 'format', true).map(m => ({ ...m, ps: [cx.types.lib('String'), 'Object...'] })),
      got = jvChoose(list, args, cx);
    if (!got.m) return jvNo('printf', e.l);
    return { ty: cx.types.lib('PrintStream'), quiet: true, run: f => {
      const [text, ...rest] = got.runs.map(r => r(f)),
        part = { v: '' };
      try {
        jvPrint(jvFormat(text, rest, e.l, part));
      } catch (x) {
        if (part.v) jvPrint(part.v);
        throw x;
      }
      return null;
    } };
  }
  if (e.n !== 'println' && e.n !== 'print') return jvNoMethod(cx.types.lib('PrintStream'), e.n, [], args, e.l, cx);
  if (args.length > 1 || (!args.length && e.n === 'print'))
    return cx.err('bad-args', { n: e.n, c: 'PrintStream', got: jvSig(args.map(a => a.ty)), need: e.n === 'print' ? ['Object'] : ['', 'Object'] }, e.l);
  if (!args.length) return { ty: JV_T.void, run: () => jvPrint('\n') };
  const a = args[0];
  if (a.ty === JV_T.null || a.ty.el === JV_T.char) return jvNo(`${e.n}(${a.ty.id})`, e.l);
  const text = jvToText(a.ty),
    run = a.run;
  return { ty: JV_T.void, run: f => jvPrint(text(run(f)) + nl) };
} // prettier-ignore

/* ---------- the kinds of expressions ---------- */
const JVX = {
  lit: (e, cx) => (e.ty === 'null' ? { ty: JV_T.null, run: () => null } : jvLit(e.ty === 'String' ? cx.types.lib('String') : JV_T[e.ty], e.v)),

  par: (e, cx) => cx.val(e.e),

  this: (e, cx) => {
    if (cx.stat || !cx.cls) return cx.err('static', { n: 'this' }, e.l);
    return { ty: cx.types.user(cx.cls), run: f => f[0] };
  },

  super: (e, cx) => {
    if (cx.stat || !cx.cls) return cx.err('static', { n: 'super' }, e.l);
    return { ty: cx.cls.sup ? cx.types.user(cx.cls.sup) : cx.types.lib('Object'), run: f => f[0], above: true };
  },

  ctor: (e, cx) => cx.err('first-call', { n: e.n }, e.l),

  arrinit: (e, cx) => cx.err('bad-start', { y: '{' }, e.l),

  name: jvName,

  field: (e, cx) => {
    const n = jvBefore(e.o, cx);
    if (!n.type && n.ty.err) return n;
    const t = n.type || n.ty;
    if (t.cls) {
      const x = cx.p.field(t.cls, e.n, cx);
      if (!x) return jvNoField(t, e, cx);
      if (n.type && !x.stat) return cx.err('static', { n: e.n }, e.l);
      return jvUseField(x, e.o.k === 'this' || e.o.k === 'super' ? null : n.run, e.l, cx);
    }
    if (n.type) {
      const c = Object.hasOwn(t.lib.fields || {}, e.n) && t.lib.fields[e.n];
      if (c && t.name === 'System') return { ty: cx.types.lib('PrintStream'), run: () => JV_OUT, stream: true };
      if (c) return jvLit(JV_T[c[0]], c[1]);
      const known = JV_KNOWN[t.name];
      if (known && !known.has(e.n)) return cx.err('no-field', { n: e.n, c: t.id }, e.l);
      return jvNo(`${t.name}.${e.n}`, e.l);
    }
    if (t.el && e.n === 'length') return { ty: JV_T.int, run: f => (n.run(f) ?? jvNpe(e.l)).a.length };
    return jvNoField(t, e, cx);
  },

  idx: (e, cx) => {
    const p = jvPlace(e, cx);
    return p.ty.err ? p : { ty: p.ty, run: f => p.get(p.prep(f)) };
  },

  call: (e, cx) => {
    let t,
      self = null,
      direct = false,
      onType = false;
    if (!e.o) {
      if (!cx.cls) return cx.err('no-method', { n: e.n, c: '', got: '' }, e.l);
      t = cx.types.user(cx.cls);
    } else {
      const n = jvBefore(e.o, cx);
      if (!n.type && n.ty.err) return n;
      if (n.stream || (n.ty.name === 'PrintStream' && n.ty.lib)) return jvPrintCall(e, cx);
      t = n.type || n.ty;
      onType = !!n.type;
      self = n.type ? null : n.run;
      direct = !!n.above;
    }
    if (t.prim) return cx.err('deref', { t: t.id }, e.l);
    if (t === JV_T.null) return jvNo('null.' + e.n, e.l);
    const args = jvArgs(e.a, cx),
      line = e.l;
    let list = t.cls ? cx.p.methods(t.cls, e.n, cx) : [];
    /* what every object has: toString, equals */
    const lib = t.cls ? (list.length ? null : cx.types.lib('Object')) : t.el ? cx.types.lib('Object') : t;
    if (lib) {
      const own = jvLibPick(lib, e.n).concat(lib.name !== 'Object' ? jvLibPick(cx.types.lib('Object'), e.n).filter(m => !jvLibMethods(lib.name).has(m.n)) : []);
      if (t.cls && !own.length && JV_KNOWN.Object.has(e.n)) return jvNo(e.n + '()', line);
      if (t.el && !own.length && !JV_KNOWN.Object.has(e.n)) return cx.err('no-method', { n: e.n, c: t.id, got: '' }, line);
      if (!t.cls || own.length) list = own.map(m => ({ ...m, ps: m.specs.map(s => (s === 'Object...' ? s : cx.types.spec(s, t.args))) }));
      if (t.cls && own.length) t = lib;
    }
    if (!e.o && t.name === 'Object' && cx.stat && list.length) return cx.err('static', { n: e.n }, line);
    const got = jvChoose(list, args, cx);
    if (got.many) return jvNo(`${e.n}(${jvSig(args.map(a => a.ty))})`, line);
    if (!got.m) return jvNoMethod(t, e.n, list, args, line, cx);
    const m = got.m,
      runs = got.runs;
    if (m.lib) {
      if (onType && !m.stat) return cx.err('static', { n: e.n }, line);
      const fn = m.lib,
        ty = cx.types.spec(m.back, t.args);
      if (m.stat) return { ty, run: f => fn(null, runs.map(r => r(f)), line) };
      const me = self || (f => f[0]);
      const deep = t.name === 'Object' && direct;
      if (deep) return jvNo('super.' + e.n + '()', line);
      return { ty, run: f => {
        const o = me(f);
        const a = runs.map(r => r(f));
        return o === null ? jvNpe(line) : fn(o, a, line);
      } };
    }
    if (m.vis === 'private' && m.cls !== cx.cls && !cx.free) return cx.err('private', { n: e.n + '()', c: m.cls.name }, line);
    if (!m.stat && (onType || (!self && cx.stat))) return cx.err('static', { n: e.n + '()' }, line);
    if (!m.ret || m.ret.err) return cx.bad();
    if (m.stat) {
      const c = m.cls;
      return { ty: m.ret, run: f => {
        const a = runs.map(r => r(f));
        jvReady(c);
        return jvInvoke(m, null, a, line);
      } };
    }
    if (direct && m.abstract) return cx.err('abstract-call', { n: e.n + '()' }, line);
    const me = self || (f => f[0]),
      sig = m.sig,
      fixed = direct || m.vis === 'private';
    return { ty: m.ret, run: f => {
      const o = me(f);
      const a = runs.map(r => r(f));
      if (o === null) jvNpe(line);
      return jvInvoke(fixed ? m : o.c.table.get(sig), o, a, line);
    } };
  },

  new: (e, cx, want) => {
    let t = cx.type(e.type.diamond ? { ...e.type, args: null, diamond: false, any: true } : e.type);
    if (t.err) return cx.bad();
    const line = e.l;
    if (e.type.diamond) {
      if (!t.lib?.args) return jvNo('<>', line);
      t = cx.types.lib(t.name, want?.args?.length ? want.args : [cx.types.lib('Object')]);
    }
    const args = jvArgs(e.a, cx);
    if (t.cls) {
      const c = t.cls;
      if (c.kind === 'interface' || c.abstract) return cx.err('abstract-new', { c: c.name }, line);
      if (c.lost.has(c.name) || c.badHead) return cx.bad();
      const got = jvChoose(c.ctors, args, cx);
      if (got.many) return jvNo(`new ${c.name}(…)`, line);
      if (!got.m) {
        if (got.err || c.ctors.some(m => m.ps.some(p => p.err))) return cx.bad();
        return cx.err('no-ctor', { c: c.name, got: jvSig(args.map(a => a.ty)), need: c.ctors.map(m => jvSig(m.ps)), void: c.methods.has(c.name) ? 1 : 0 }, line);
      }
      if (got.m.vis === 'private' && c !== cx.cls && !cx.free) return cx.err('private', { n: c.name + '()', c: c.name }, line);
      const { m, runs } = got;
      return { ty: t, run: f => {
        jvReady(c);
        const a = runs.map(r => r(f)),
          o = new JvObj(c, c.zero.slice());
        jvInvoke(m, o, a, line);
        return o;
      } };
    }
    if (t.prim) return cx.err('expected', { x: '[', y: '(' }, line);
    if (!t.lib) return cx.err('bad-start', {}, line);
    if (t.lib.iface) return cx.err('abstract-new', { c: t.name }, line);
    if (!t.lib.ctors) return jvNo('new ' + t.name, line);
    const list = Object.entries(t.lib.ctors).map(([k, make]) => ({ make, ps: k === '()' ? [] : [cx.types.spec(k.slice(1, -1), t.args)] })),
      got = jvChoose(list, args, cx);
    if (got.err) return cx.bad();
    if (!got.m) return jvNo(`new ${t.name}(${jvSig(args.map(a => a.ty))})`, line);
    return { ty: t, run: f => got.m.make(got.runs.map(r => r(f)), line) };
  },

  newarr: (e, cx) => {
    const base = cx.type(e.type);
    if (base.err) return cx.bad();
    if (base.void) return cx.err('bad-start', { y: 'void' }, e.l);
    let t = base;
    for (let i = 0; i < e.dims.length + e.extra; i++) t = cx.types.array(t);
    if (e.init) return jvArrayInit(e.init, t, cx);
    const sizes = e.dims.map(d => jvIndex(d, cx)),
      line = e.l;
    const make = (ty, n, k) => {
      const len = n[k];
      if (len < 0) jvThrow('NegativeArraySizeException', String(len), line);
      if ((JVM.steps += len >> 6) > JVM.limit || (JVM.cells += len) > JV_MAX_CELLS) throw new JvStop('loop', { line });
      const a = new Array(len);
      for (let i = 0; i < len; i++) a[i] = k + 1 < n.length ? make(ty.el, n, k + 1) : jvZero(ty.el);
      return new JvArr(ty.el, a);
    };
    return { ty: t, run: f => {
      const n = sizes.map(s => s.run(f));
      n.forEach(x => x < 0 && jvThrow('NegativeArraySizeException', String(x), line));
      return make(t, n, 0);
    } };
  },

  un: (e, cx) => {
    if (e.op === '!') {
      const n = cx.val(e.e);
      if (n.ty.err) return n;
      const run = (jvUnbox(n.ty) || n.ty) === JV_T.boolean && jvConvert(n, JV_T.boolean, 'loose', cx.types, e.l);
      if (!run) return cx.err('bad-op1', { op: '!', a: n.ty.id }, e.l);
      if (n.c) return jvLit(JV_T.boolean, !n.c.v);
      const w = cx.ways(n);
      return { ty: JV_T.boolean, run: f => !run(f), yes: w.no, no: w.yes };
    }
    const n = cx.val(e.e);
    if (n.ty.err) return n;
    const p = jvUnbox(n.ty) || n.ty;
    if (!(p.num > 0) || (e.op === '~' && p.num > 4)) return cx.err('bad-op1', { op: e.op, a: n.ty.id }, e.l);
    const ty = jvBig(p),
      raw = jvRaw(n.ty, ty, e.l),
      long = ty === JV_T.long,
      whole = ty === JV_T.int;
    const fn = e.op === '+' ? v => v : e.op === '~' ? v => ~v : long ? v => jvL(-v) : whole ? v => -v | 0 : v => -v;
    if (n.c) return jvLit(ty, fn(raw ? raw(n.c.v) : n.c.v));
    const run = n.run;
    return { ty, run: raw ? f => fn(raw(run(f))) : f => fn(run(f)) };
  },

  bin: (e, cx) => {
    if (e.op === '&&' || e.op === '||') {
      const and = e.op === '&&',
        a = cx.val(e.a),
        isB = n => (jvUnbox(n.ty) || n.ty) === JV_T.boolean;
      const wa = cx.ways(a);
      cx.set = and ? wa.yes : wa.no;
      const b = cx.val(e.b);
      if (a.ty.err || b.ty.err) return cx.bad();
      if (!isB(a) || !isB(b)) return cx.err('bad-ops', { op: e.op, a: a.ty.id, b: b.ty.id }, e.l);
      const wb = cx.ways(b),
        yes = and ? wb.yes : wa.yes & wb.yes,
        no = and ? wa.no & wb.no : wb.no;
      cx.set = yes & no;
      if (a.c && b.c) return jvLit(JV_T.boolean, and ? a.c.v && b.c.v : a.c.v || b.c.v);
      const x = jvConvert(a, JV_T.boolean, 'loose', cx.types, e.l),
        y = jvConvert(b, JV_T.boolean, 'loose', cx.types, e.l);
      return { ty: JV_T.boolean, run: and ? f => x(f) && y(f) : f => x(f) || y(f), yes, no };
    }
    const a = cx.val(e.a),
      b = cx.val(e.b);
    if (a.ty.err || b.ty.err) return cx.bad();
    if (e.op === '+' && (jvIsText(a.ty) || jvIsText(b.ty))) return jvJoin(a, b, cx.types);
    const op = jvArith(e.op, a.ty, b.ty, e.l);
    if (!op) {
      const same = e.op === '==' || e.op === '!=';
      if (same && !a.ty.prim && !b.ty.prim) {
        if (!jvMayCast(a.ty, b.ty)) return cx.err('bad-ops', { op: e.op, a: a.ty.id, b: b.ty.id }, e.l);
        const x = a.run,
          y = b.run,
          not = e.op === '!=';
        if (a.c && b.c) return jvLit(JV_T.boolean, (a.c.v === b.c.v) !== not);
        return { ty: JV_T.boolean, run: f => (x(f) === y(f)) !== not };
      }
      if (same && ((a.ty.prim && b.ty.name === 'Object') || (b.ty.prim && a.ty.name === 'Object'))) return jvNo('Object == int', e.l);
      return cx.err('bad-ops', { op: e.op, a: a.ty.id, b: b.ty.id }, e.l);
    }
    /* an empty Integer on the left ends the program before the right side is looked at */
    const x = a.ty.prim ? a.run : f => a.run(f) ?? jvNpe(e.l),
      y = b.run,
      fn = op.fn;
    if (a.c && b.c && !((e.op === '/' || e.op === '%') && op.ty.num <= 4 && Number(b.c.v) === 0)) return jvLit(op.ty, fn(a.c.v, b.c.v));
    return { ty: op.ty, run: f => {
      const p = x(f);
      return fn(p, y(f));
    } };
  },

  inst: (e, cx) => {
    const n = cx.val(e.e),
      t = cx.type(e.type);
    if (n.ty.err || t.err) return cx.bad();
    if (n.ty.prim) return cx.err('bad-ops', { op: 'instanceof', a: n.ty.id, b: t.id }, e.l);
    if (t.args?.length) return jvNo('instanceof', e.l);
    if (!jvMayCast(n.ty, t)) return cx.err('cast', { from: n.ty.id, to: t.id }, e.l);
    return { ty: JV_T.boolean, run: f => {
      const v = n.run(f);
      return v !== null && jvIsA(v, t);
    } };
  },

  cond: (e, cx) => {
    const c = cx.bool(e.c);
    cx.set = c.yes;
    const a = cx.val(e.a),
      wa = cx.ways(a);
    const sa = cx.set;
    cx.set = c.no;
    const b = cx.val(e.b),
      wb = cx.ways(b);
    cx.set &= sa;
    if (c.ty.err || a.ty.err || b.ty.err) return cx.bad();
    const ty = jvCondType(a, b, cx.types);
    if (!ty) return jvNo('? :', e.l);
    const x = jvConvert(a, ty, 'assign', cx.types, e.l),
      y = jvConvert(b, ty, 'assign', cx.types, e.l);
    if (!x || !y) return jvNo('? :', e.l);
    const r = c.run,
      two = ty === JV_T.boolean ? { yes: wa.yes & wb.yes, no: wa.no & wb.no } : {};
    if (c.c && a.c && b.c) {
      const n = c.c.v ? a : b,
        k = jvNumConv(n.ty.id, ty.id);
      return jvLit(ty, ty.prim && k ? k(n.c.v) : n.c.v);
    }
    return { ty, run: f => (r(f) ? x(f) : y(f)), ...two };
  },

  cast: (e, cx) => {
    const t = cx.type(e.type),
      n = cx.val(e.e);
    if (t.err || n.ty.err) return cx.bad();
    const from = n.ty,
      line = e.l;
    if (t.num > 0 && from.num > 0) {
      const c = jvNumConv(from.id, t.id);
      if (n.c) return jvLit(t, c ? c(n.c.v) : n.c.v);
      return { ty: t, run: jvChain(n.run, c) };
    }
    const up = jvConvert(n, t, 'loose', cx.types, line);
    if (up) return { ty: t, run: up, c: n.c && (jvIsText(t) || t.prim) && from === t ? n.c : undefined };
    if (t.prim) {
      if (from.name === 'Object' && from.lib)
        return { ty: t, run: f => {
          const v = n.run(f);
          if (v === null) jvNpe(line);
          if (!(v instanceof JvBox) || v.t !== t.id) jvThrow('ClassCastException', '', line);
          return v.v;
        } };
      return cx.err('cast', { from: from.id, to: t.id }, line);
    }
    if (from.prim || !jvMayCast(from, t)) return cx.err('cast', { from: from.id, to: t.id }, line);
    if (t.args?.length) return jvNo('(List<…>)', line);
    return { ty: t, run: f => {
      const v = n.run(f);
      if (v !== null && !jvIsA(v, t)) jvThrow('ClassCastException', '', line);
      return v;
    } };
  },

  inc: (e, cx) => {
    const target = e.e.k === 'par' ? e.e.e : e.e;
    if (target.k === 'name') cx.val(target); // must have a value
    const p = jvPlace(e.e, cx, true);
    if (p.ty.err) return p;
    const prim = jvUnbox(p.ty) || p.ty;
    if (!(prim.num > 0)) return cx.err('bad-op1', { op: e.op, a: p.ty.id }, e.l);
    const one = prim === JV_T.long ? 1n : 1,
      calc = JV_CALC[jvBig(prim).id][e.op === '++' ? '+' : '-'],
      back = jvNumConv(jvBig(prim).id, prim.id),
      boxed = !p.ty.prim,
      { prep, get, put } = p,
      pre = e.pre,
      line = e.l;
    return { ty: p.ty, run: f => {
      const r = prep(f),
        was = get(r, f);
      if (boxed && was === null) jvNpe(line);
      let v = calc(boxed ? was.v : was, one);
      if (back) v = back(v);
      const now = boxed ? jvBox(prim.id, v) : v;
      put(r, now, f);
      return pre ? now : was;
    } };
  },

  asg: (e, cx) => {
    const line = e.l;
    if (e.op !== '=') {
      const target = e.left.k === 'par' ? e.left.e : e.left;
      if (target.k === 'name') cx.val(target);
    }
    const p = jvPlace(e.left, cx, true);
    if (e.op === '=') {
      const run = p.ty.err ? (e.right.k === 'arrinit' ? 0 : cx.val(e.right).run) : e.right.k === 'arrinit' ? cx.err('bad-start', { y: '{' }, line).run : cx.fit(e.right, p.ty);
      if (p.local) cx.set |= p.local.bit;
      if (p.blank) cx.set |= p.blank;
      if (p.ty.err) return p;
      const { prep, put } = p;
      if (p.local) {
        const at = p.local.at;
        return { ty: p.ty, run: f => (f[at] = run(f)) };
      }
      return { ty: p.ty, run: f => {
        const r = prep(f),
          v = run(f);
        put(r, v, f);
        return v;
      } };
    }
    const op = e.op.slice(0, -1),
      n = cx.val(e.right);
    if (p.ty.err || n.ty.err) return cx.bad();
    const { prep, get, put } = p,
      run = n.run;
    if (op === '+' && jvIsText(p.ty)) {
      const text = jvToText(n.ty);
      return { ty: p.ty, run: f => {
        const r = prep(f),
          was = get(r, f),
          v = jvText(jvRefText(was) + text(run(f)));
        put(r, v, f);
        return v;
      } };
    }
    const calc = jvArith(op, p.ty, n.ty, line);
    if (!calc) return cx.err('bad-ops', { op: e.op, a: p.ty.id, b: n.ty.id }, line);
    const prim = jvUnbox(p.ty) || p.ty;
    if (!p.ty.prim && calc.ty !== prim) return prim.num > 0 ? cx.err('types', { from: calc.ty.id, to: p.ty.id }, line) : jvNo(e.op, line);
    const back = jvNumConv(calc.ty.id, prim.id),
      fn = calc.fn,
      boxed = !p.ty.prim;
    return { ty: p.ty, run: f => {
      const r = prep(f),
        was = get(r, f);
      let v = fn(was, run(f));
      if (back) v = back(v);
      if (boxed) v = jvBox(prim.id, v);
      put(r, v, f);
      return v;
    } };
  },
}; // prettier-ignore

const JV_OUT = {}; // System.out

const jvZero = t => (t.prim ? (t === JV_T.boolean ? false : t === JV_T.long ? 0n : 0) : null);

/* the type of c ? a : b */
function jvCondType(a, b, types) {
  const p = jvUnbox(a.ty) || a.ty,
    q = jvUnbox(b.ty) || b.ty;
  if (a.ty === b.ty) return a.ty;
  if (p === JV_T.boolean && q === JV_T.boolean) return JV_T.boolean;
  if (p.num > 0 && q.num > 0) {
    if (p === q) return p;
    const fits = (n, t) => n.c && n.ty === JV_T.int && t.num < 3 && (jvNumConv('int', t.id)?.(n.c.v) ?? n.c.v) === n.c.v;
    if (fits(a, q)) return q;
    if (fits(b, p)) return p;
    if ((p === JV_T.byte && q === JV_T.short) || (q === JV_T.byte && p === JV_T.short)) return JV_T.short;
    return jvBig(p.num > q.num ? p : q);
  }
  const box = t => (t.prim ? types.wrap(t) : t),
    x = box(a.ty),
    y = box(b.ty);
  if (jvSub_(x, y)) return y;
  if (jvSub_(y, x)) return x;
  return null;
}

/* { 1, 2, 3 } for a type */
function jvArrayInit(e, to, cx) {
  if (to.err) return cx.bad();
  if (!to.el) return cx.err('not-array-init', { t: to.id }, e.l);
  const runs = e.a.map(x => cx.fit(x, to.el)),
    el = to.el;
  return { ty: to, run: f => new JvArr(el, runs.map(r => r(f))) }; // prettier-ignore
}
