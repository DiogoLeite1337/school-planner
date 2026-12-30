/* Java runner, step 8: a whole program: classes, attributes, methods, and what is wrong with them.

   jvProject(files) reads and checks everything. Every method is checked on its own: one that does not compile is “broken” and
   only stops a run that needs it. p.errs = mistakes that Java would report, p.unsup = what the runner does not know. */

/* attributes of the program start again for every run */
function jvReady(cls) {
  if (cls.run === JVM.id) return cls.sv;
  cls.run = JVM.id;
  cls.sv = cls.svZero.slice();
  if (cls.sup) jvReady(cls.sup);
  for (const x of cls.statics) {
    if (x.broken) throw new JvStop('broken', { member: x });
    if (x.unsup) throw new JvStop('unsup', { what: x.unsup.what, line: x.unsup.line, file: cls.file });
    if (x.start) {
      const f = new Array(4);
      cls.sv[x.at] = x.start(f);
    }
  }
  return cls.sv;
}

const jvVis = mods => ['public', 'private', 'protected'].find(v => mods.has(v)) || '';

class JvProject {
  constructor(files, { repair = false, trace = false } = {}) {
    this.types = new JvTypes();
    this.classes = new Map();
    this.errs = [];
    this.unsup = [];
    this.repair = repair; // read forgotten “;” as if they were there
    this.trace = trace;
    this.files = files.map(f => ({ ...f, ast: f.ast || jvParseFile(f.text) }));
    this.hidden = new Set(this.files.flatMap(f => [...f.ast.hidden]));
    this.collect();
  }

  say(e, file, where) {
    this.errs.push({ code: e.code, args: e.args, line: e.line, fix: !!e.fix, file: file.path, ...where });
  }
  no(u, file, where) {
    this.unsup.push({ what: u.what, line: u.line, file: file.path, ...where });
  }

  collect() {
    const pkgs = new Set(this.files.filter(f => f.ast.classes.length).map(f => f.ast.pkg));
    const own = [];
    this.files.forEach(f => {
      f.ast.errs.forEach(e => this.say(e, f));
      f.ast.unsup.forEach(u => this.no(u, f));
      if (pkgs.size > 1) this.no({ what: 'package', line: 1 }, f);
      f.ast.imports.forEach(({ p, l }) => this.checkImport(p, l, f));
      f.ast.classes.forEach(a => {
        const c = {
          ast: a,
          name: a.name,
          kind: a.kind,
          file: f.path,
          src: f,
          abstract: a.mods.has('abstract') || a.kind === 'interface',
          final: a.mods.has('final'),
          sup: null,
          ifs: [],
          fields: new Map(),
          methods: new Map(),
          ctors: [],
          table: new Map(),
          statics: [],
          zero: [],
          svZero: [],
          lost: new Set(a.lost),
          badHead: false,
        };
        a.errs.forEach(e => this.say(e, f, { cls: a.name }));
        a.unsup.forEach(u => this.no(u, f, { cls: a.name }));
        if (this.classes.has(a.name)) return this.say({ code: 'dup-class', args: { c: a.name }, line: a.l }, f);
        const file = (f.name || f.path || '').split('/').pop();
        if (a.mods.has('public') && /\.java$/i.test(file) && file !== a.name + '.java')
          this.say({ code: 'file-name', args: { c: a.name, f: file }, line: a.l }, f, { soft: true });
        if (a.mods.has('private') || a.mods.has('static') || a.mods.has('protected')) this.say({ code: 'mod-here', args: { x: [...a.mods].join(' ') }, line: a.l }, f);
        this.classes.set(a.name, c);
        own.push(c);
      });
    }); // prettier-ignore
    own.forEach(c => this.heads(c));
    own.forEach(c => {
      if (c.sup && jvParents(c.sup).includes(c)) {
        this.say({ code: 'cycle', args: { c: c.name }, line: c.ast.l }, c.src);
        c.badHead = true;
        c.sup = null;
      }
    });
    own.forEach(c => this.members(c));
    const done = new Set();
    const lay = c => {
      if (done.has(c)) return;
      done.add(c);
      if (c.sup) lay(c.sup);
      this.layout(c);
    };
    own.forEach(lay);
    own.forEach(c => this.inherit(c));
    own.forEach(c => this.bodies(c));
    this.errs.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  }

  checkImport(p, l, f) {
    const [, pkg, n] = p.match(/^(.*)\.([^.]+)$/) || [0, '', p];
    if (pkg === 'java.util' && n !== '*' && !JV_UTIL.has(n)) this.say({ code: 'no-class', args: { n: p }, line: l }, f);
    else if (!/^javax?\./.test(p)) this.no({ what: 'import ' + p, line: l }, f);
  }

  /* is a class of java.util known in this file? */
  imported(name, file) {
    return file.ast.imports.some(({ p }) => p === 'java.util.*' || p === 'java.util.' + name);
  }

  /* a type by its name → type, or null */
  typeNamed(name, cx, line, quiet) {
    let c = this.classes.get(name);
    if (!c && cx.alias?.classes.has(name)) {
      c = this.classes.get(cx.alias.classes.get(name));
      cx.alias.used.add(`${name} → ${c.name}`);
    }
    if (c) return this.types.user(c);
    const src = cx.cls?.src || cx.src;
    if (Object.hasOwn(JV_LIB, name) && name !== 'PrintStream' && (!/^(ArrayList|List)$/.test(name) || !src || this.imported(name, src))) return this.types.lib(name);
    if (JV_OTHER.has(name)) return jvNo(name, line);
    if (src) {
      if (JV_UTIL.has(name) && this.imported(name, src)) return jvNo(name, line);
      if (src.ast.imports.some(({ p }) => !p.startsWith('java.util.') && !p.startsWith('java.lang.') && (p.endsWith('.*') || p.endsWith('.' + name)))) return jvNo(name, line);
    } else if (JV_UTIL.has(name)) return jvNo(name, line);
    if (this.hidden.has(name)) return jvNo(name, line);
    if (!quiet) cx.err('no-class', { n: name }, line);
    return null;
  } // prettier-ignore

  /* a type with its package in front: java.util.ArrayList */
  typeFrom({ from, n, l }) {
    const known = Object.hasOwn(JV_LIB, n) && n !== 'PrintStream';
    if (known && from === (n === 'ArrayList' || n === 'List' ? 'java.util' : 'java.lang')) return this.types.lib(n);
    return jvNo(`${from}.${n}`, l);
  }

  /* the type that is written in the program */
  type(a, cx) {
    let t;
    if (Object.hasOwn(JV_T, a.n) && a.n !== 'null' && a.n !== 'err') t = JV_T[a.n];
    else if (a.from) t = this.typeFrom(a);
    else t = this.typeNamed(a.n, cx, a.l) || JV_T.err;
    if (t.err) cx.broken = true;
    if (t.void && a.dims) t = cx.err('bad-start', { y: 'void' }, a.l).ty;
    if (a.args) {
      const args = a.args.map(x => {
        const y = this.type(x, cx);
        return y.prim ? cx.err('prim-arg', { t: y.id, w: JV_WRAP[y.id] }, x.l).ty : y;
      });
      if (t.err || args.some(x => x.err)) t = JV_T.err;
      else if (!t.lib?.args) t = t.cls || t.prim ? cx.err('no-params', { t: t.id }, a.l).ty : jvNo(t.name + '<…>', a.l);
      else if (args.length !== 1) t = cx.err('no-params', { t: t.name }, a.l).ty;
      else t = this.types.lib(t.name, args);
    } else if (t.lib?.args && !a.any) jvNo(`${t.name} <…>`, a.l);
    if (!t.err) for (let i = 0; i < a.dims; i++) t = this.types.array(t);
    return t;
  }

  /* runs fn in the surroundings of a class; collects mistakes and unknown things */
  within(c, where, o, fn) {
    const cx = new JvCx(this, { cls: c, ...o });
    const out = { cx, unsup: null, value: null };
    try {
      out.value = fn(cx);
    } catch (e) {
      if (!(e instanceof JvUnsup)) throw e;
      out.unsup = e;
      this.no(e, c.src, where);
    }
    cx.errs.forEach(e => this.say(e, c.src, where));
    return out;
  }

  heads(c) {
    const where = { cls: c.name };
    this.within(c, where, {}, cx => {
      const up = (list, kind) =>
        list
          .map(a => {
            const t = this.type(a, cx);
            if (t.err) c.badHead = true;
            else if (t.lib?.name === 'Object' && kind === 'class') return null;
            else if (!t.cls) jvNo(`${kind === 'class' ? 'extends' : 'implements'} ${a.n}`, a.l);
            else if ((t.cls.kind === 'interface') !== (kind === 'interface')) {
              cx.err('head-kind', { c: a.n }, a.l);
              c.badHead = true;
            } else if (t.cls.final) cx.err('final-class', { c: a.n }, a.l);
            else return t.cls;
            return null;
          })
          .filter(Boolean);
      c.unsafe = true;
      if (c.kind === 'interface') c.ifs = up(c.ast.ext, 'interface');
      else {
        c.sup = up(c.ast.ext, 'class')[0] || null;
        c.ifs = up(c.ast.impl, 'interface');
      }
      c.unsafe = false;
    });
    if (c.unsafe) c.badHead = true; // extends something unknown
  }

  members(c) {
    const iface = c.kind === 'interface';
    const said = new Set(); // int a, b: one list of mistakes for both
    c.ast.fields.forEach((a, order) => {
      const where = { cls: c.name, member: a.n };
      if (!said.has(a.errs)) a.errs.forEach(e => this.say(e, c.src, where));
      said.add(a.errs);
      const x = { n: a.n, cls: c, ast: a, vis: iface ? 'public' : jvVis(a.mods), stat: iface || a.mods.has('static'), final: iface || a.mods.has('final'), field: true, line: a.l, order }; // prettier-ignore
      if (c.fields.has(a.n)) return this.say({ code: 'dup-field', args: { n: a.n, c: c.name }, line: a.l }, c.src, where);
      const r = this.within(c, where, {}, cx => {
        const t = this.type(a.type, cx);
        if (t.void) return cx.err('bad-start', { y: 'void' }, a.l).ty;
        return t;
      });
      x.ty = r.value || JV_T.err;
      x.unsup = r.unsup;
      x.constant = () => this.constant(x);
      if (a.mods.has('abstract')) this.say({ code: 'mod-here', args: { x: 'abstract' }, line: a.l }, c.src, where);
      c.fields.set(a.n, x);
      return null;
    });
    const read = a => {
      const where = { cls: c.name, member: a.n };
      const m = { n: a.n, cls: c, ast: a, vis: iface ? 'public' : jvVis(a.mods), stat: a.mods.has('static'), abstract: a.mods.has('abstract') || (iface && !a.body), final: a.mods.has('final'), line: a.l, slots: 1, run: null, unsup: a.unsup || null }; // prettier-ignore
      const r = this.within(c, where, {}, cx => {
        m.ps = a.params.map(p => {
          const t = this.type(p.type, cx);
          return t.void ? cx.err('bad-start', { y: 'void' }, p.l).ty : t;
        });
        m.ret = a.ctor ? JV_T.void : a.ret ? this.type(a.ret, cx) : JV_T.err;
      });
      if (r.unsup) {
        m.unsup ||= r.unsup;
        m.ps = a.params.map(() => JV_T.err);
        m.ret = JV_T.err;
      }
      m.headBad = r.cx.errs.length > 0;
      m.sig = `${a.n}(${jvSig(m.ps)})`.replace(/ /g, '');
      a.errs.forEach(e => this.say(e, c.src, where));
      if (a.unsup) this.no(a.unsup, c.src, where);
      if (iface && a.body) {
        m.unsup ||= { what: 'interface { … }', line: a.l };
        this.no(m.unsup, c.src, where);
      }
      if (m.abstract && a.body && !iface) this.say({ code: 'has-body', args: { n: a.n }, line: a.l }, c.src, where);
      if (a.mods.has('abstract') && !c.abstract) this.say({ code: 'abstract-in', args: { n: a.n, c: c.name }, line: a.l }, c.src, where);
      if (m.abstract && (m.stat || m.vis === 'private' || (m.final && !iface))) this.say({ code: 'mod-mix', args: { x: [...a.mods].join(' ') }, line: a.l }, c.src, where); // prettier-ignore
      if (a.ctor && ['static', 'final', 'abstract'].some(x => a.mods.has(x))) this.say({ code: 'mod-here', args: { x: [...a.mods].join(' ') }, line: a.l }, c.src, where); // prettier-ignore
      return m;
    };
    const add = (list, m) => {
      if (!m.ps.some(p => p.err) && list.some(o => o.sig === m.sig)) this.say({ code: 'dup-method', args: { n: m.sig, c: c.name }, line: m.line }, c.src, { cls: c.name, member: m.n });
      else list.push(m);
    }; // prettier-ignore
    c.ast.ctors.forEach(a => add(c.ctors, read(a)));
    c.ast.methods.forEach(a => {
      const m = read(a);
      if (!c.methods.has(a.n)) c.methods.set(a.n, []);
      add(c.methods.get(a.n), m);
    });
    if (!c.ast.ctors.length && !iface)
      c.ctors.push({ n: c.name, cls: c, ps: [], ret: JV_T.void, vis: 'public', sig: `${c.name}()`, line: c.ast.l, slots: 1, run: null, auto: true, ast: { errs: [], body: [], params: [] } }); // prettier-ignore
  }

  /* places of the attributes in the object */
  layout(c) {
    c.zero = c.sup ? c.sup.zero.slice() : [];
    c.fields.forEach(x => {
      const z = x.ty.err ? null : jvZero(x.ty);
      if (x.stat) {
        x.at = c.svZero.push(z) - 1;
        c.statics.push(x);
      } else x.at = c.zero.push(z) - 1;
    });
    c.table = new Map(c.sup ? c.sup.table : []);
    c.methods.forEach(list => list.forEach(m => !m.stat && m.vis !== 'private' && !m.abstract && c.table.set(m.sig, m)));
  }

  /* does what the class writes again fit to what is above it? is everything there that has to be? */
  inherit(c) {
    const above = jvParents(c).slice(1);
    const all = above.flatMap(x => [...x.methods.values()].flat().filter(m => m.vis !== 'private').map(m => ({ m, x }))); // prettier-ignore
    const rank = m => ({ public: 3, protected: 2, '': 1, private: 0 })[m.vis];
    const say = (m, code, args) => this.say({ code, args, line: m.line }, c.src, { cls: c.name, member: m.n });
    [...c.methods.values()].flat().forEach(m => {
      const up = all.filter(o => o.m.sig === m.sig && !o.m.ret.err && !m.ret.err),
        lib = { 'toString()': 'String', 'equals(Object)': 'boolean', 'hashCode()': 'int' }[m.sig];
      up.forEach(({ m: o }) => {
        if (o.stat !== m.stat) say(m, 'override', { n: m.sig });
        else if (rank(m) < rank(o)) say(m, 'weaker', { n: m.sig, v: o.vis || 'package' });
        else if (o.ret !== m.ret && !(o.ret.prim || m.ret.prim || o.ret.void || m.ret.void ? false : jvSub_(m.ret, o.ret))) say(m, 'override', { n: m.sig });
        else if (o.final) say(m, 'final', { n: m.sig });
      }); // prettier-ignore
      if (lib && !up.length) {
        if (m.stat || (!m.ret.err && m.ret.id !== lib)) say(m, 'override', { n: m.sig });
        else if (m.vis !== 'public') say(m, 'weaker', { n: m.sig, v: 'public' });
      }
      if (/^(getClass|notify|notifyAll|wait)\(\)$/.test(m.sig)) say(m, 'final', { n: m.sig });
      if (m.ast.notes?.includes('Override') && !up.length && !lib && !m.headBad && !above.some(x => x.badHead) && !c.badHead) say(m, 'no-override', { n: m.sig });
    }); // prettier-ignore
    if (!c.abstract && !c.badHead)
      all
        .filter(({ m }) => m.abstract)
        .forEach(({ m, x }) => {
          const own = c.table.get(m.sig);
          if (own ? rank(own) < 3 && x.kind === 'interface' && own.cls !== c : !c.lost.size && !m.ps.some(p => p.err))
            this.say({ code: 'must-impl', args: { c: c.name, m: m.sig, i: x.name }, line: c.ast.l }, c.src, { cls: c.name });
        });
  }

  /* a final attribute whose value is known before the program runs */
  constant(x) {
    if (x.known !== undefined) return x.known;
    x.known = null;
    if (!x.final || !x.ast.init || x.ast.init.k === 'arrinit' || !x.ty || x.ty.err || !(x.ty.prim || jvIsText(x.ty))) return null;
    try {
      const cx = new JvCx(this, { cls: x.cls, stat: x.stat }),
        n = cx.val(x.ast.init);
      if (!n.c || cx.broken) return null;
      const run = jvConvert(n, x.ty, 'assign', this.types, x.ast.l);
      if (run) x.known = { v: x.ty.prim ? run() : n.c.v };
    } catch (e) {
      if (!(e instanceof JvUnsup)) throw e;
    }
    return x.known;
  }

  /* mistakes of the parser: a forgotten “;” can be overlooked */
  readable(errs) {
    return errs.every(e => this.repair && e.fix);
  }

  bodies(c) {
    /* first values of the attributes */
    const starts = [];
    c.fields.forEach(x => {
      if (x.ast.errs.length && !this.readable(x.ast.errs)) x.broken = true;
      if (x.ty.err) return void (x.broken = !x.unsup);
      if (!x.ast.init) return;
      const r = this.within(c, { cls: c.name, member: x.n }, { stat: x.stat, first: x }, cx => cx.fit(x.ast.init, x.ty));
      x.unsup ||= r.unsup;
      if (r.cx.broken) x.broken = true;
      x.start = r.value;
      x.slots = r.cx.slots;
      if (!x.stat) starts.push(x);
    });
    c.fields.forEach(x => {
      if (!x.stat && x.broken && !starts.includes(x)) starts.push(x);
      if (!x.stat && x.unsup && !starts.includes(x)) starts.push(x);
      if (x.stat && x.final && !x.ast.init && !x.broken)
        this.no({ what: 'static final', line: x.line }, c.src, { cls: c.name, member: x.n });
    });
    const begin = f => {
      for (const x of starts) {
        if (x.unsup) throw new JvStop('unsup', { what: x.unsup.what, line: x.unsup.line, file: c.file });
        if (x.broken) throw new JvStop('broken', { member: x });
        f[0].f[x.at] = x.start(f);
      }
    };
    [...c.methods.values()].flat().forEach(m => this.body(c, m));
    c.ctors.forEach(m => this.body(c, m, begin));
  }

  body(c, m, begin) {
    const a = m.ast;
    if (m.abstract || m.unsup || !a.body) return;
    if (a.errs.some(e => !e.fix)) return; // could not be read
    const blank = m.auto || begin ? new Map() : null,
      where = { cls: c.name, member: m.n };
    const r = this.within(c, where, { stat: m.stat, ret: m.ret.void ? null : m.ret, ctor: !!begin, returns: [] }, cx => {
      a.params.forEach((p, i) => {
        const v = cx.declare(p.n, m.ps[i], p.l, { final: p.final, init: true });
        cx.set |= v.bit;
      });
      let list = a.body,
        first = null;
      if (begin) {
        const e = list[0]?.k === 'expr' && list[0].e.k === 'ctor' ? list[0].e : null;
        if (e) list = list.slice(1);
        first = this.firstCall(c, m, e, cx);
        c.fields.forEach(x => {
          if (x.final && !x.stat && !x.ast.init) {
            const bit = cx.bit();
            if (e?.n === 'this') cx.set |= bit;
            blank.set(x.n, bit);
          }
        });
        cx.blank = blank.size ? blank : null;
      }
      const n = jvList(list, cx);
      if (n.ok && cx.ret && !cx.ret.err) cx.err('no-return', { n: m.n }, a.end);
      if (cx.blank)
        blank.forEach((bit, name) => {
          if ([cx.set, ...cx.returns].some(s => !(s & bit))) cx.err('final-init', { n: name }, m.auto ? c.fields.get(name).line : a.end);
        });
      if (!begin) return n.run;
      const { own, call } = first,
        run = n.run;
      return f => {
        if (call) call(f);
        if (own) begin(f);
        return run(f);
      };
    });
    m.unsup ||= r.unsup;
    m.slots = r.cx.slots;
    if (!r.cx.broken && !r.unsup && this.readable(a.errs) && !m.headBad) m.run = r.value;
  }

  /* super(…) or this(…) at the start of a constructor */
  firstCall(c, m, e, cx) {
    if (e?.n === 'this') {
      cx.stat = true;
      const args = jvArgs(e.a, cx);
      cx.stat = false;
      const got = jvChoose(c.ctors, args, cx);
      if (got.many) return jvNo('this(…)', e.l);
      if (!got.m) return { call: null, own: false, bad: got.err ? cx.bad() : cx.err('no-ctor', { c: c.name, got: jvSig(args.map(x => x.ty)), need: c.ctors.map(x => jvSig(x.ps)) }, e.l) }; // prettier-ignore
      if (got.m === m) cx.err('cycle', { c: c.name }, e.l);
      return { own: false, call: f => jvInvoke(got.m, f[0], got.runs.map(r => r(f)), e.l) }; // prettier-ignore
    }
    if (c.badHead) return cx.bad();
    const line = e?.l || m.line;
    cx.stat = true;
    const args = e ? jvArgs(e.a, cx) : [];
    cx.stat = false;
    if (!c.sup) {
      if (args.length) cx.err('no-ctor', { c: 'Object', got: jvSig(args.map(x => x.ty)), need: [''] }, line);
      return { own: true, call: null };
    }
    const got = jvChoose(c.sup.ctors, args, cx);
    if (got.many) return jvNo('super(…)', line);
    if (!got.m) {
      if (got.err || c.sup.lost.has(c.sup.name)) cx.bad();
      else cx.err('no-ctor', { c: c.sup.name, got: jvSig(args.map(x => x.ty)), need: c.sup.ctors.map(x => jvSig(x.ps)), sup: 1 }, line);
      return { own: true, call: null };
    }
    if (got.m.vis === 'private') cx.err('private', { n: c.sup.name + '()', c: c.sup.name }, line);
    return { own: true, call: f => jvInvoke(got.m, f[0], got.runs.map(r => r(f)), line) }; // prettier-ignore
  }

  /* ---------- for expressions ---------- */
  field(cls, name, cx) {
    const x = jvField(cls, name),
      other = !x && cx.alias?.members.get(cls.name + '.' + name);
    if (!other) return x;
    cx.alias.used.add(`${name} → ${other}`);
    return jvField(cls, other);
  }

  /* all methods of this name, without those that are written again further down */
  methods(cls, name, cx) {
    const pick = n => {
      const out = [];
      jvParents(cls).forEach(c =>
        (c.methods.get(n) || []).forEach(m => {
          if ((m.vis !== 'private' || c === cls) && !out.some(o => o.sig === m.sig)) out.push(m);
        }),
      );
      return out;
    };
    const list = pick(name),
      other = !list.length && cx.alias?.members.get(cls.name + '.' + name + '()');
    if (!other) return list;
    cx.alias.used.add(`${name}() → ${other}()`);
    return pick(other);
  }
}

const jvProject = (files, o) => new JvProject(files, o);
