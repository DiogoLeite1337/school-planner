/* Java runner, step 2: words → classes, methods, statements.

   A mistake inside a method stays inside that method: the others can still be tried. A forgotten “;” is noted and read as if
   it were there (fix: true), so that the planner can say “with the ; it works”. */
class JvFail {
  constructor(code, args, l) {
    Object.assign(this, { code, args: args || {}, line: l });
  }
}

/* something the runner does not know: no verdict */
class JvUnsup {
  constructor(what, l) {
    Object.assign(this, { what, line: l });
  }
}

const JV_PRIMS = new Set(['int', 'long', 'double', 'float', 'boolean', 'char', 'byte', 'short']);
const JV_MODS = new Set('public private protected static final abstract native synchronized transient volatile strictfp'.split(' '));

/* how strongly the operators bind */
const JV_BIN = {
  '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7,
  '<<': 8, '>>': 8, '>>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10,
}; // prettier-ignore

const JV_ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '>>>=']);

/* Nobody writes code nested as deep as this. A file that does (rubbish, a machine) must not stop the checks of the whole class. */
const JV_DEEP = 200,
  JV_CHAIN = 500; // a + b + c …

function jvParser(text) {
  const T = jvLex(text);
  let i = 0,
    errs = []; // mistakes of the method that is being read

  const fail = (code, args, tok = T[i]) => {
    throw new JvFail(code, args, tok.l);
  };
  const unsup = (what, tok = T[i]) => {
    throw new JvUnsup(what, tok.l);
  };
  let deep = 0;
  const nested = read =>
    function (arg) {
      if (deep >= JV_DEEP) unsup('((( … )))');
      deep++;
      try {
        return read(arg);
      } finally {
        deep--;
      }
    };
  const cur = () => {
    const t = T[i];
    if (t.t === 'bad') {
      if (t.unsup) unsup(t.unsup);
      fail(t.code, t.args);
    }
    return t;
  };
  const is = (v, k = 0) => {
    const t = T[i + k];
    return !!t && (t.t === 'op' || t.t === 'kw') && t.v === v;
  };
  const isId = (k = 0) => T[i + k]?.t === 'id';
  const eat = v => (is(v) ? T[i++] : null);
  const name = t => (t.t === 'eof' ? '' : t.t === 'str' ? `"${t.v}"` : t.t === 'char' ? `'${String.fromCharCode(t.v)}'` : String(t.v));
  /* what is missing is missing behind the word before */
  const need = v => {
    if (is(v)) return T[i++];
    cur();
    return fail('expected', { x: v, y: name(T[i]) }, T[Math.max(0, i - 1)]);
  };
  const needId = () => {
    const t = cur();
    if (t.t !== 'id') fail('expected-name', { y: name(t) });
    i++;
    return t.v;
  };
  const semi = () => {
    if (eat(';')) return;
    const t = cur(),
      before = T[i - 1];
    if (t.l > before.l || is('}') || t.t === 'eof') errs.push({ code: 'semi', args: {}, line: before.l, fix: true });
    else fail('expected', { x: ';', y: name(t) }, before);
  };
  const glued = n => {
    for (let k = 0; k < n - 1; k++) if (T[i + k].e !== T[i + k + 1].s) return false;
    return true;
  };

  /* ---------- types ---------- */
  const type = nested(readType);
  function readType(noDims) {
    const t = cur(),
      l = t.l;
    let path = '';
    if (t.t === 'kw' && JV_PRIMS.has(t.v)) i++;
    else if (t.t !== 'id') fail('expected-type', { y: name(t) });
    else {
      i++;
      while (is('.') && isId(1)) {
        path += '.' + T[i + 1].v; // java.util.ArrayList
        i += 2;
      }
    }
    const out = { n: T[i - 1].v, l, dims: 0, args: null };
    if (path) out.from = t.v + path.slice(0, path.lastIndexOf('.')); // java.util
    if (is('<')) {
      i++;
      out.args = [];
      if (is('>')) out.diamond = true;
      while (!is('>')) {
        if (is('?')) unsup('List<?>');
        out.args.push(type());
        if (!eat(',')) break;
      }
      need('>');
    }
    if (!noDims)
      while (is('[') && is(']', 1)) {
        out.dims++;
        i += 2;
      }
    return out;
  }

  /* is this the start of “Type name”? */
  function isDecl() {
    const t = T[i];
    if (t.t === 'kw' && JV_PRIMS.has(t.v)) return !is('.', 1);
    if (t.t !== 'id') return false;
    let k = i + 1,
      deep = 0;
    const at = v => T[k].t === 'op' && T[k].v === v;
    while (at('.') && T[k + 1].t === 'id') k += 2;
    if (at('<')) {
      do {
        if (at('<')) deep++;
        else if (at('>')) deep--;
        else if (!(T[k].t === 'id' || at(',') || at('.') || at('?') || at('[') || at(']') || (T[k].t === 'kw' && (JV_PRIMS.has(T[k].v) || T[k].v === 'extends' || T[k].v === 'super'))))
          return false; // prettier-ignore
        k++;
      } while (deep && T[k].t !== 'eof');
    }
    while (at('[') && T[k + 1].t === 'op' && T[k + 1].v === ']') k += 2;
    return T[k].t === 'id';
  }

  /* ---------- expressions ---------- */
  function args() {
    const out = [];
    need('(');
    if (!is(')'))
      do out.push(expr());
      while (eat(','));
    need(')');
    return out;
  }

  function expr() {
    const l = cur().l,
      left = cond();
    if (is('->') || is('::')) unsup('->');
    let op = null,
      n = 1;
    const t = T[i];
    if (t.t === 'op') {
      if (JV_ASSIGN.has(t.v)) op = t.v;
      else if (is('>') && is('>', 1) && is('>=', 2) && glued(3)) [op, n] = ['>>>=', 3];
      else if (is('>') && is('>=', 1) && glued(2)) [op, n] = ['>>=', 2];
    }
    if (!op) return left;
    i += n;
    return { k: 'asg', op, left, right: expr(), l };
  }

  function cond() {
    const l = cur().l,
      c = binary(1);
    if (!eat('?')) return c;
    const a = expr();
    need(':');
    const b = cond();
    if (is('->')) unsup('->');
    return { k: 'cond', c, a, b, l };
  }

  function binOp() {
    const t = T[i];
    if (t.t === 'kw' && t.v === 'instanceof') return ['instanceof', 1, 7];
    if (t.t !== 'op') return null;
    if (t.v === '>') {
      if (is('>', 1) && is('>', 2) && glued(3)) return ['>>>', 3, 8];
      if (is('>', 1) && is('>=', 2) && glued(3)) return null; // >>>=
      if (is('>=', 1) && glued(2)) return null; // >>=
      if (is('>', 1) && glued(2)) return ['>>', 2, 8];
    }
    return Object.hasOwn(JV_BIN, t.v) ? [t.v, 1, JV_BIN[t.v]] : null;
  }

  function binary(min) {
    let left = unary();
    for (let n = 0; ; n++) {
      const o = binOp();
      if (!o || o[2] < min) return left;
      if (n > JV_CHAIN) unsup('… + … + …');
      const l = T[i].l;
      i += o[1];
      if (o[0] === 'instanceof') {
        if (is('final')) unsup('instanceof');
        const ty = type();
        if (isId()) unsup('instanceof');
        left = { k: 'inst', e: left, type: ty, l };
      } else left = { k: 'bin', op: o[0], a: left, b: binary(o[2] + 1), l };
    }
  }

  const unary = nested(readUnary);
  function readUnary() {
    const t = cur(),
      l = t.l;
    if (t.t === 'op') {
      if (t.v === '++' || t.v === '--') {
        i++;
        return { k: 'inc', op: t.v, pre: true, e: unary(), l };
      }
      if ('+-!~'.includes(t.v)) {
        i++;
        const n = T[i];
        if (t.v === '-' && n.t === 'num' && n.big && !(T[i + 1].t === 'op' && T[i + 1].v === '.')) {
          i++;
          return { k: 'lit', ty: n.ty, v: n.v, l }; // −2147483648
        }
        return { k: 'un', op: t.v, e: unary(), l };
      }
      if (t.v === '(') {
        const c = cast();
        if (c) return c;
      }
    }
    return postfix(primary());
  }

  /* (int) x, (String) x — or only brackets */
  function cast() {
    const l = T[i].l,
      from = i;
    if (T[i + 1].t === 'kw' && JV_PRIMS.has(T[i + 1].v)) {
      i++;
      const ty = type();
      if (is('.')) {
        i = from;
        return null;
      }
      need(')');
      return { k: 'cast', type: ty, e: unary(), l };
    }
    if (T[i + 1].t !== 'id') return null;
    i++;
    let ty;
    try {
      ty = type();
    } catch (e) {
      if (!(e instanceof JvFail)) throw e;
      i = from;
      return null;
    }
    const t = T[i + 1];
    const goes =
      is(')') && (t.t === 'id' || t.t === 'str' || t.t === 'char' || t.t === 'num' || (t.t === 'op' && '(!~'.includes(t.v)) || (t.t === 'kw' && /^(new|this|super|true|false|null)$/.test(t.v))); // prettier-ignore
    if (!goes) {
      i = from;
      return null;
    }
    i++;
    return { k: 'cast', type: ty, e: unary(), l };
  }

  function primary() {
    const t = cur(),
      l = t.l;
    if (t.t === 'num') {
      if (t.big) fail('num-big', { n: t.ty === 'long' ? '9223372036854775808' : '2147483648' });
      i++;
      return { k: 'lit', ty: t.ty, v: t.v, l };
    }
    if (t.t === 'str' || t.t === 'char') {
      i++;
      return { k: 'lit', ty: t.t === 'str' ? 'String' : 'char', v: t.v, l };
    }
    if (t.t === 'id') {
      i++;
      if (is('->')) unsup('->');
      return is('(') ? { k: 'call', o: null, n: t.v, a: args(), l } : { k: 'name', n: t.v, l };
    }
    if (t.t === 'kw') {
      if (t.v === 'true' || t.v === 'false') {
        i++;
        return { k: 'lit', ty: 'boolean', v: t.v === 'true', l };
      }
      if (t.v === 'null') {
        i++;
        return { k: 'lit', ty: 'null', v: null, l };
      }
      if (t.v === 'this' || t.v === 'super') {
        i++;
        if (is('(')) return { k: 'ctor', n: t.v, a: args(), l };
        if (t.v === 'super' && !is('.')) fail('expected', { x: '.', y: name(T[i]) });
        return { k: t.v, l };
      }
      if (t.v === 'new') return creation();
      if (t.v === 'switch') unsup('switch → value');
      if (JV_PRIMS.has(t.v) && (is('.', 1) || is('[', 1))) unsup('int.class');
    }
    if (eat('(')) {
      if (is(')')) unsup('->');
      const e = expr();
      if (is(',') && isId(1)) unsup('->');
      need(')');
      if (is('->')) unsup('->');
      return { k: 'par', e, l };
    }
    return fail('bad-start', { y: name(t) });
  }

  function creation() {
    const l = T[i++].l;
    const ty = type(true);
    if (is('(')) {
      const a = args();
      if (is('{')) unsup('new X() { … }');
      return { k: 'new', type: ty, a, l };
    }
    if (!is('[')) fail('expected', { x: '(', y: name(cur()) }, T[i - 1]);
    if (ty.args) unsup('new X<…>[]');
    const dims = [];
    let extra = 0;
    while (is('[')) {
      i++;
      if (is(']')) extra++;
      else if (extra) fail('expected', { x: ']', y: name(cur()) });
      else dims.push(expr());
      need(']');
    }
    if (is('{')) {
      if (dims.length) fail('expected', { x: ';', y: '{' });
      return { k: 'newarr', type: ty, dims, extra, init: arrayInit(), l };
    }
    if (!dims.length) fail('array-size', {}, T[i - 1]);
    return { k: 'newarr', type: ty, dims, extra, l };
  }

  function arrayInit() {
    const l = need('{').l,
      a = [];
    while (!is('}')) {
      a.push(is('{') ? arrayInit() : expr());
      if (!eat(',')) break;
    }
    need('}');
    return { k: 'arrinit', a, l };
  }

  function postfix(e) {
    for (;;) {
      const t = T[i],
        l = t.l;
      if (is('.')) {
        i++;
        if (is('class') || is('new') || is('this') || is('<')) unsup('.' + T[i].v);
        if (is('length') || isId()) {
          const n = needId();
          e = is('(') ? { k: 'call', o: e, n, a: args(), l } : { k: 'field', o: e, n, l };
        } else needId();
      } else if (is('[')) {
        i++;
        const x = expr();
        need(']');
        e = { k: 'idx', o: e, i: x, l };
      } else if (is('++') || is('--')) {
        i++;
        e = { k: 'inc', op: t.v, pre: false, e, l };
      } else if (is('::')) unsup('::');
      else return e;
    }
  }

  /* ---------- statements ---------- */
  function declaration(final) {
    const l = cur().l,
      ty = type(),
      vars = [];
    do {
      const vl = T[i].l,
        n = needId();
      let dims = 0;
      while (is('[')) {
        i++;
        need(']');
        dims++;
      }
      let init = null;
      if (eat('=')) init = is('{') ? arrayInit() : expr();
      vars.push({ n, dims, init, l: vl });
    } while (eat(','));
    return { k: 'var', type: ty, vars, final, l };
  }

  function block() {
    const l = need('{').l,
      a = [];
    while (!is('}')) {
      if (T[i].t === 'eof') fail('eof', {}, T[i - 1]);
      a.push(statement());
    }
    const end = T[i++].l;
    return { k: 'block', a, l, end };
  }

  /* the body of if, while …: a declaration alone is not allowed there */
  function inner() {
    if (isDecl() && T[i + 1]?.t !== 'op') fail('decl-here');
    return statement();
  }

  const statement = nested(readStatement);
  function readStatement(snippet) {
    const t = cur(),
      l = t.l;
    if (is('{')) return block();
    if (eat(';')) return { k: 'empty', l };
    if (t.t === 'kw') {
      switch (t.v) {
        case 'if': {
          i++;
          need('(');
          const c = expr();
          need(')');
          const a = inner(),
            b = eat('else') ? inner() : null;
          return { k: 'if', c, a, b, l };
        }
        case 'while': {
          i++;
          need('(');
          const c = expr();
          need(')');
          return { k: 'while', c, body: inner(), l };
        }
        case 'do': {
          i++;
          const body = inner();
          need('while');
          need('(');
          const c = expr();
          need(')');
          semi();
          return { k: 'do', c, body, l };
        }
        case 'for':
          return forLoop();
        case 'return': {
          i++;
          const e = is(';') || is('}') ? null : expr();
          semi();
          return { k: 'return', e, l };
        }
        case 'break':
        case 'continue':
          i++;
          if (isId() && T[i].l === l) unsup(t.v + ' ' + T[i].v);
          semi();
          return { k: t.v, l };
        case 'switch':
          return switchBlock();
        case 'else':
          return fail('else');
        case 'case':
        case 'default':
          return fail('case-out');
        case 'try':
        case 'throw':
        case 'synchronized':
        case 'assert':
        case 'class':
        case 'interface':
        case 'enum':
        case 'abstract':
          return unsup(t.v);
        case 'catch':
        case 'finally':
          return fail('expected', { x: 'try', y: t.v });
        case 'final': {
          i++;
          if (is('class')) unsup('class');
          const d = declaration(true);
          semi();
          return d;
        }
        case 'public':
        case 'private':
        case 'protected':
        case 'static':
          return fail('bad-start', { y: t.v });
      }
    }
    if (is('@')) unsup('@');
    if (isId() && is(':', 1)) unsup(t.v + ':');
    if (isId() && /^(record|yield|sealed)$/.test(t.v) && (isId(1) || T[i + 1].t === 'num')) unsup(t.v);
    if (isDecl()) {
      const d = declaration(false);
      if (snippet && T[i].t === 'eof') return d;
      semi();
      return d;
    }
    const e = expr();
    if (!snippet && !['asg', 'inc', 'call', 'new', 'ctor'].includes(e.k)) fail('not-stmt', {}, t);
    if (!(snippet && T[i].t === 'eof')) semi();
    return { k: 'expr', e, l };
  }

  function forLoop() {
    const l = T[i++].l;
    need('(');
    let init = [];
    if (is(';')) i++;
    else {
      const final = !!eat('final');
      if (final || isDecl()) {
        const d = declaration(final);
        if (is(':') && d.vars.length === 1 && !d.vars[0].init) {
          i++;
          const e = expr();
          need(')');
          return { k: 'each', v: d, e, body: inner(), l };
        }
        init = [d];
      } else init = exprList();
      need(';');
    }
    const c = is(';') ? null : expr();
    need(';');
    const step = is(')') ? [] : exprList();
    need(')');
    return { k: 'for', init, c, step, body: inner(), l };
  }

  function exprList() {
    const out = [];
    do {
      const l = cur().l,
        e = expr();
      if (!['asg', 'inc', 'call', 'new'].includes(e.k)) throw new JvFail('not-stmt', {}, l);
      out.push({ k: 'expr', e, l });
    } while (eat(','));
    return out;
  }

  function switchBlock() {
    const l = T[i++].l;
    need('(');
    const e = expr();
    need(')');
    need('{');
    const groups = [];
    while (!is('}')) {
      const g = { labels: [], a: [], l: cur().l };
      while (is('case') || is('default')) {
        const cl = T[i].l;
        if (eat('default')) g.labels.push({ def: true, l: cl });
        else {
          i++;
          g.labels.push({ e: cond(), l: cl });
          if (is(',')) unsup('case a, b');
        }
        if (is('->')) unsup('case →');
        need(':');
      }
      if (!g.labels.length) fail('expected', { x: 'case', y: name(cur()) });
      while (!is('case') && !is('default') && !is('}')) {
        if (T[i].t === 'eof') fail('eof', {}, T[i - 1]);
        g.a.push(statement());
      }
      groups.push(g);
    }
    i++;
    return { k: 'switch', e, groups, l };
  }

  /* ---------- classes ---------- */
  function modifiers() {
    const mods = new Set(),
      notes = [];
    for (;;) {
      const t = T[i];
      if (t.t === 'kw' && JV_MODS.has(t.v)) {
        if (mods.has(t.v)) fail('mod-twice', { x: t.v });
        mods.add(t.v);
        i++;
      } else if (is('@') && isId(1)) {
        notes.push(T[i + 1].v);
        i += 2;
        if (is('(')) args();
      } else if (is('default')) unsup('default');
      else break;
    }
    if (['public', 'private', 'protected'].filter(m => mods.has(m)).length > 1) fail('mod-mix', { x: [...mods].join(' ') });
    return { mods, notes };
  }

  /* the “}” that belongs to the “{” at i. When a new method starts inside, a “}” is missing in front of it. */
  function bodyEnd() {
    let deep = 0;
    const from = i;
    for (let k = i; k < T.length; k++) {
      const t = T[k];
      if (t.t === 'eof') return { end: k, missing: true };
      if (t.t === 'op' && t.v === '{') deep++;
      else if (t.t === 'op' && t.v === '}') {
        if (!--deep) return { end: k };
      } else if (t.t === 'kw' && /^(public|private|protected)$/.test(t.v) && deep) {
        const b = T[k - 1],
          inside = T.slice(from, k);
        const nested = inside.some((x, j) => (x.t === 'kw' && /^(class|interface|enum)$/.test(x.v)) || (x.t === 'kw' && x.v === 'new' && inside.slice(j, j + 40).some((y, q) => y.t === 'op' && y.v === ')' && inside[j + q + 1]?.v === '{'))); // prettier-ignore
        if (!nested && b.t === 'op' && /[;{}]/.test(b.v)) return { end: k, missing: true };
      }
    }
    return { end: T.length - 1, missing: true };
  }

  function method(cls, m) {
    m.params = [];
    need('(');
    if (!is(')'))
      do {
        const final = !!eat('final'),
          ty = type();
        if (is('...')) unsup('…');
        if (is('this')) unsup('this');
        const l = T[i].l,
          n = needId();
        while (is('[')) {
          i++;
          need(']');
          ty.dims++;
        }
        m.params.push({ type: ty, n, l, final });
      } while (eat(','));
    need(')');
    if (is('[')) unsup('int f()[]');
    if (is('throws')) unsup('throws');
    if (is('{')) {
      const { end, missing } = bodyEnd();
      errs = m.errs;
      try {
        const b = block();
        m.body = b.a;
        m.end = b.end;
        if (missing || i !== end + 1) {
          // the body closed somewhere else than expected
          if (missing) m.errs.push({ code: 'brace', args: {}, line: T[Math.max(0, end - 1)].l });
        }
      } catch (e) {
        if (e instanceof JvFail) m.errs.push(missing && (e.code === 'eof' || e.code === 'bad-start') ? { code: 'brace', args: {}, line: T[end - 1].l } : e);
        else if (e instanceof JvUnsup) m.unsup = e;
        else throw e; // prettier-ignore
        m.body = [];
        m.end = T[end].l;
        i = missing ? end : end + 1;
        if (missing) m.cut = true;
      }
      m.last = T[Math.max(0, i - 1)].l;
    } else {
      m.body = null;
      errs = m.errs;
      m.end = m.last = T[i].l;
      if (!m.mods.has('abstract') && !m.mods.has('native') && cls.kind !== 'interface') {
        if (is(';')) {
          i++;
          m.errs.push({ code: 'no-body', args: { n: m.n }, line: m.l });
        } else fail('expected', { x: '{', y: name(cur()) }, T[i - 1]);
      } else semi();
    }
    (m.ctor ? cls.ctors : cls.methods).push(m);
  }

  function member(cls) {
    if (eat(';')) return;
    const from = i,
      { mods, notes } = modifiers(),
      t = cur(),
      l = t.l;
    if (is('{')) unsup(mods.has('static') ? 'static { }' : '{ }');
    if (is('class') || is('interface') || is('enum') || is('@') || (isId() && t.v === 'record' && isId(1) && is('(', 2))) unsup('class');
    if (is('<')) unsup('<T>');
    const m = { mods, notes, l, errs: [], from: T[from].l };
    if (isId() && is('(', 1)) {
      i++;
      if (t.v === cls.name) return void method(cls, Object.assign(m, { ctor: true, n: t.v, ret: null }));
      m.errs.push({ code: 'ret-type', args: { n: t.v }, line: l });
      return void method(cls, Object.assign(m, { n: t.v, ret: null }));
    }
    let ret;
    if (is('void')) {
      i++;
      ret = { n: 'void', l, dims: 0, args: null };
    } else ret = type();
    if (is('(') && ret.n === cls.name) fail('expected-name', { y: '(' });
    const nl = T[i].l,
      n = needId();
    if (is('(')) return void method(cls, Object.assign(m, { n, ret }));
    if (ret.n === 'void') fail('expected', { x: '(', y: name(cur()) }, T[i - 1]);
    /* attributes */
    errs = m.errs;
    let fn = n,
      fl = nl;
    for (;;) {
      let dims = 0;
      while (is('[')) {
        i++;
        need(']');
        dims++;
      }
      const f = { mods, type: { ...ret, dims: ret.dims + dims }, n: fn, l: fl, init: null, errs: m.errs };
      if (eat('=')) f.init = is('{') ? arrayInit() : expr();
      cls.fields.push(f);
      if (!eat(',')) break;
      fl = T[i].l;
      fn = needId();
    }
    semi();
  }

  /* after a mistake outside of a method body: on to the next attribute or method */
  function skipMember(from) {
    i = Math.max(i, from);
    let guess = '';
    for (let k = from; k < T.length && T[k].l <= T[from].l; k++)
      if (T[k].t === 'id' && T[k + 1]?.t === 'op' && T[k + 1].v === '(') {
        guess = T[k].v;
        break;
      }
    i = from;
    for (;;) {
      const t = T[i];
      if (t.t === 'eof' || (t.t === 'op' && t.v === '}')) break;
      if (t.t === 'op' && t.v === ';') {
        i++;
        break;
      }
      if (t.t === 'op' && t.v === '{') {
        const { end, missing } = bodyEnd();
        i = missing ? end : end + 1;
        break;
      }
      if (i > from && t.t === 'kw' && /^(public|private|protected)$/.test(t.v)) break;
      i++;
    }
    return guess;
  }

  function classBody(cls) {
    while (!is('}')) {
      if (T[i].t === 'eof') {
        if (!cls.methods.concat(cls.ctors).some(m => m.errs.some(e => e.code === 'brace')))
          cls.errs.push({ code: 'eof', args: {}, line: T[Math.max(0, i - 1)].l });
        return; // prettier-ignore
      }
      const from = i;
      try {
        member(cls);
      } catch (e) {
        if (e instanceof JvFail) {
          cls.errs.push(e);
          cls.lost.push(skipMember(from));
        } else if (e instanceof JvUnsup) {
          cls.unsup.push(e);
          cls.lost.push(skipMember(from));
        } else throw e;
        if (i === from) i++;
      }
    }
    i++;
  }

  function file() {
    const out = { classes: [], errs: [], unsup: [], imports: [], pkg: '', hidden: new Set() };
    /* enums, records … are not read, but their names are known */
    T.forEach((t, k) => /^(enum|record|class|interface)$/.test(t.v) && T[k + 1]?.t === 'id' && out.hidden.add(T[k + 1].v));
    const guard = fn => {
      const from = i;
      try {
        fn();
        return true;
      } catch (e) {
        if (e instanceof JvFail) out.errs.push(e);
        else if (e instanceof JvUnsup) out.unsup.push(e);
        else throw e;
        i = Math.max(i, from + 1);
        return false;
      }
    };
    const path = () => {
      const l = T[i].l;
      let p = needId();
      while (eat('.')) p += '.' + (eat('*') ? '*' : needId());
      errs = out.errs;
      semi();
      return { p, l };
    };
    if (is('package'))
      guard(() => {
        i++;
        out.pkg = path().p;
      });
    while (is('import') || is(';')) {
      if (eat(';')) continue;
      guard(() => {
        i++;
        if (is('static')) unsup('import static');
        out.imports.push(path());
      });
    }
    while (T[i].t !== 'eof') {
      const from = i,
        last = out.classes[out.classes.length - 1];
      const ok = guard(() => {
        if (eat(';')) return;
        const { mods, notes } = modifiers(),
          t = cur();
        if (is('enum') || is('@') || (isId() && t.v === 'record')) unsup(t.v);
        if (!is('class') && !is('interface')) {
          /* a “}” too much has closed the class: what follows still belongs to it */
          i = from;
          if (last && !is('}')) {
            if (!last.early) out.errs.push({ code: 'class-closed', args: { n: last.name }, line: T[from].l });
            last.early = true;
            return classBody(last);
          }
          if (is('}')) {
            i++;
            throw new JvFail('brace-more', {}, T[from].l);
          }
          fail('expected', { x: 'class', y: name(t) });
        }
        i++;
        const cls = {
          kind: t.v,
          mods,
          notes,
          l: T[i].l,
          ext: [],
          impl: [],
          fields: [],
          methods: [],
          ctors: [],
          errs: [],
          unsup: [],
          lost: [],
        };
        cls.name = needId();
        if (is('<')) unsup('class X<T>');
        const list = () => {
          const a = [];
          do a.push(type());
          while (eat(','));
          return a;
        };
        if (eat('extends')) cls.ext = list();
        if (eat('implements')) cls.impl = list();
        if (isId() && T[i].v === 'permits') unsup('permits');
        if (cls.kind === 'class' && cls.ext.length > 1) fail('expected', { x: '{', y: ',' });
        out.classes.push(cls);
        /* a forgotten “{”: said once, the class is read all the same */
        if (!eat('{')) {
          const y = cur();
          if (y.t !== 'id' && !(y.t === 'kw' && (JV_MODS.has(y.v) || JV_PRIMS.has(y.v) || y.v === 'void'))) need('{');
          out.errs.push({ code: 'expected', args: { x: '{', y: name(y) }, line: T[i - 1].l });
        }
        classBody(cls);
      });
      if (!ok) {
        const c = out.classes[out.classes.length - 1];
        if (c && c !== last) i = Math.max(i, from + 1); // the class is known, but its head was wrong
        while (T[i].t !== 'eof' && !is('class') && !is('interface')) i++;
        while (i > from + 1 && T[i - 1].t === 'kw' && JV_MODS.has(T[i - 1].v)) i--;
      }
    }
    return out;
  }

  /* test calls: statements one after the other, the last “;” may be missing */
  function snippet() {
    const a = [];
    errs = [];
    while (T[i].t !== 'eof') a.push(statement(true));
    return a; // a “;” may also be missing at the end of a line
  }

  return { file, snippet };
}

const jvParseFile = text => jvParser(text).file();
