/* Java runner, step 3: the values while a program runs, and how Java writes them.

   int, short, byte, char, float, double = JavaScript number · long = BigInt · boolean = true / false · null = null.
   Texts and objects are objects of their own, because == compares the object in Java and not its content. */
class JvStr {
  constructor(v) {
    this.v = v;
  }
}

/* Integer, Double … as an object */
class JvBox {
  constructor(t, v) {
    this.t = t;
    this.v = v;
  }
}

class JvObj {
  constructor(c, f) {
    this.c = c;
    this.f = f;
  }
}

class JvArr {
  constructor(el, a) {
    this.el = el; // type of the elements
    this.a = a;
  }
}

/* ArrayList; mod counts the changes (a for loop over a list that changes stops with an exception) */
class JvList {
  constructor(a = []) {
    this.a = a;
    this.mod = 0;
  }
}

class JvBuilder {
  constructor(v = '') {
    this.v = v;
  }
}

/* the program ends with an exception, like in Java */
class JvThrow {
  constructor(type, msg, line) {
    Object.assign(this, { type, msg, line, run: true });
  }
}

/* the runner stops it: 'loop' (does not end), 'deep' (calls itself without end, or very often), 'broken' (this method does
   not compile), 'unsup' (something the runner does not know) */
class JvStop {
  constructor(kind, info) {
    Object.assign(this, { kind, ...info, run: true });
  }
}

/* the one program that runs at the moment */
const JVM = {
  steps: 0,
  limit: 0,
  depth: 0,
  out: [], // [{ k: 'out', v } | { k: 'val', … }]
  size: 0,
  cells: 0, // places in all arrays that were made
  flags: null, // { random, hash }: results that differ from run to run
  ret: undefined,
  constants: new Map(), // the same text in the program is the same object
  seed: 0,
  hit: null, // statements that were reached (only for finding test values)
};

const JV_MAX_OUT = 200000,
  JV_MAX_TEXT = 2000000,
  JV_MAX_CELLS = 5000000;

const jvThrow = (type, msg, line) => {
  throw new JvThrow(type, msg, line);
};

const jvNpe = line => jvThrow('NullPointerException', '', line);

/* a new text; texts that double in an endless loop must not fill the memory */
function jvText(v) {
  if (v.length > JV_MAX_TEXT) throw new JvStop('loop', {});
  return new JvStr(v);
}

const jvConst = v => {
  let s = JVM.constants.get(v);
  if (!s) JVM.constants.set(v, (s = new JvStr(v)));
  return s;
};

const JV_SMALL = new Map();

/* boxes of small whole numbers are always the same object, others are new: so “==” behaves like in Java */
function jvBox(t, v) {
  const small = t === 'boolean' || ((t === 'int' || t === 'short' || t === 'byte') && v >= -128 && v <= 127) || (t === 'char' && v <= 127) || (t === 'long' && v >= -128n && v <= 127n); // prettier-ignore
  if (!small) return new JvBox(t, v);
  const k = t + v;
  let b = JV_SMALL.get(k);
  if (!b) JV_SMALL.set(k, (b = new JvBox(t, v)));
  return b;
}

/* ---------- numbers → text ---------- */
/* 5.0, 0.1, 1.0E10, 1.0E-5 */
function jvSci(digits, exp10) {
  // value = 0.d1d2d3… × 10^exp10
  if (exp10 > -3 && exp10 <= 7) {
    if (exp10 <= 0) return '0.' + '0'.repeat(-exp10) + digits;
    const a = digits.slice(0, exp10).padEnd(exp10, '0');
    return a + '.' + (digits.slice(exp10) || '0');
  }
  return digits[0] + '.' + (digits.slice(1) || '0') + 'E' + (exp10 - 1);
}

function jvFloating(v, text) {
  if (v !== v) return 'NaN';
  if (v === Infinity) return 'Infinity';
  if (v === -Infinity) return '-Infinity';
  if (v === 0) return Object.is(v, -0) ? '-0.0' : '0.0';
  const [m, e] = text(Math.abs(v)).split('e');
  const digits = m.replace('.', '').replace(/0+$/, '') || '0';
  return (v < 0 ? '-' : '') + jvSci(digits, +e + 1);
}

/* Java shows two digits where it can: 4.9E-324, not 5.0E-324 */
const jvDouble = v =>
  jvFloating(v, x => {
    const s = x.toExponential(),
      two = x.toExponential(1);
    return /^\de/.test(s) && +two === x ? two : s;
  });

/* the shortest text that is still this float; exactly in the middle the even digit counts */
const jvFloat = v =>
  jvFloating(v, x => {
    const all = x.toExponential(80).split('e')[0].replace('.', '');
    for (let p = 1; p < 9; p++) {
      let s = x.toExponential(p);
      if (/^50*$/.test(all.slice(p + 1)) && '02468'.includes(all[p])) s = `${all[0]}.${all.slice(1, p + 1)}e${s.split('e')[1]}`;
      if (Math.fround(+s) === x) return s;
    }
    return x.toExponential(8);
  });

function jvPrimText(t, v) {
  if (t === 'double') return jvDouble(v);
  if (t === 'float') return jvFloat(v);
  if (t === 'char') return String.fromCharCode(v);
  return String(v);
}

/* what print and + make of an object */
function jvRefText(v) {
  if (v === null) return 'null';
  if (v instanceof JvStr || v instanceof JvBuilder) return v.v;
  if (v instanceof JvBox) return jvPrimText(v.t, v.v);
  if (v instanceof JvObj) {
    const m = v.c.table.get('toString()');
    if (m) return jvRefText(jvInvoke(m, v, []));
    JVM.flags.hash = true;
    return v.c.name + '@…';
  }
  if (v instanceof JvList) {
    if (++JVM.depth > 200) throw new JvStop('deep', {});
    const s = '[' + v.a.map(x => (x === v ? '(this Collection)' : jvRefText(x))).join(', ') + ']';
    JVM.depth--;
    return s;
  }
  JVM.flags.hash = true;
  return '[' + (v.el.prim ? { int: 'I', long: 'J', double: 'D', float: 'F', boolean: 'Z', char: 'C', byte: 'B', short: 'S' }[v.el.id] : 'L' + v.el.id + ';') + '@…';
} // prettier-ignore

/* a.equals(b) for everything that can be in a list */
function jvEquals(a, b, line) {
  if (a === null || b === null) return a === b;
  if (a instanceof JvStr) return b instanceof JvStr && a.v === b.v;
  if (a instanceof JvBox)
    return b instanceof JvBox && a.t === b.t && (a.t === 'double' || a.t === 'float' ? Object.is(a.v, b.v) : a.v === b.v);
  if (a instanceof JvObj) {
    const m = a.c.table.get('equals(Object)');
    if (m) return jvInvoke(m, a, [b], line);
  }
  if (a instanceof JvList) throw new JvStop('unsup', { what: 'ArrayList.equals', line });
  return a === b;
}

function jvPrint(text) {
  JVM.size += text.length + 1;
  if (JVM.size > JV_MAX_OUT) throw new JvStop('loop', {});
  const last = JVM.out[JVM.out.length - 1];
  if (last?.k === 'out') last.v.push(text);
  else JVM.out.push({ k: 'out', v: [text] });
}

/* one method call */
function jvInvoke(m, self, args, line) {
  if (m.unsup) throw new JvStop('unsup', { what: m.unsup.what, line: m.unsup.line, file: m.cls.file });
  if (!m.run) throw new JvStop('broken', { member: m });
  if (++JVM.steps > JVM.limit) throw new JvStop('loop', { line });
  if (++JVM.depth > 9000) throw new JvStop('deep', { line });
  const f = new Array(m.slots);
  f[0] = self;
  for (let i = 0; i < args.length; i++) f[i + 1] = args[i];
  JVM.ret = undefined;
  m.run(f);
  JVM.depth--;
  const v = JVM.ret;
  JVM.ret = undefined;
  return v;
}

/* ---------- from one kind of number to another ---------- */
const jvD2I = v => (v !== v ? 0 : v >= 2147483647 ? 2147483647 : v <= -2147483648 ? -2147483648 : Math.trunc(v) | 0);
const jvD2L = v =>
  v !== v
    ? 0n
    : v >= 9223372036854775808
      ? 9223372036854775807n
      : v <= -9223372036854775808
        ? -9223372036854775808n
        : BigInt(Math.trunc(v));

/* the calculation, or null when nothing changes */
function jvNumConv(from, to) {
  if (from === to) return null;
  const small = { byte: v => (v << 24) >> 24, short: v => (v << 16) >> 16, char: v => v & 0xffff, int: v => v | 0 };
  if (from === 'long') {
    if (to === 'double') return Number;
    if (to === 'float') return v => Math.fround(Number(v)); // the detour over double is only wrong for numbers above 2^53
    return v => small[to](Number(BigInt.asIntN(32, v)));
  }
  if (from === 'double' || from === 'float') {
    if (to === 'double') return null;
    if (to === 'float') return Math.fround;
    if (to === 'long') return jvD2L;
    return to === 'int' ? jvD2I : v => small[to](jvD2I(v));
  }
  if (to === 'long') return BigInt;
  if (to === 'double') return null;
  if (to === 'float') return Math.fround;
  if (to === 'int' || (to === 'short' && from === 'byte')) return null;
  return small[to];
}

/* x to the power of y. For whole y the result is calculated exactly and then rounded once, like Java shows it; the browsers
   alone are sometimes wrong in the last digit, and (int) Math.pow(…) would show it. */
function jvPow(x, y) {
  if (!Number.isInteger(y) || Math.abs(y) > 200 || !Number.isFinite(x) || x === 0 || Math.abs(y) < 2) {
    return Math.abs(x) === 1 && !Number.isFinite(y) ? NaN : Math.pow(x, y);
  }
  let m = Math.abs(x),
    e = 0;
  while (!Number.isInteger(m)) {
    m *= 2;
    e--;
    if (e < -1100) return Math.pow(x, y);
  }
  const n = Math.abs(y),
    big = BigInt(m) ** BigInt(n),
    from = big.toString(2).length + e * n; // the size of the result as a power of two
  if (Math.abs(from) > 1000) return Math.pow(x, y);
  const sign = x < 0 && n % 2 ? -1 : 1;
  if (y > 0) {
    const cut = Math.max(0, big.toString(2).length - 1000); // Number() ends at 2^1024
    return sign * jvScale(Number(big >> BigInt(cut)), e * n + cut);
  }
  const bits = BigInt(big.toString(2).length + 120); // 1 / x: as a fraction with enough digits
  return sign * jvScale(Number(((1n << bits) / big) | 1n), -Number(bits) - e * n);
}

/* v · 2^e in steps that stay inside the numbers a double can hold */
function jvScale(v, e) {
  while (e < -1000) {
    v *= 2 ** -1000;
    e += 1000;
  }
  while (e > 1000) {
    v *= 2 ** 1000;
    e -= 1000;
  }
  return v * 2 ** e;
}

/* the same numbers in every run, so that two programs can be compared */
function jvRandom() {
  JVM.flags.random = true;
  JVM.seed = (Math.imul(JVM.seed ^ (JVM.seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0;
  let x = JVM.seed;
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39);
  return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
}
