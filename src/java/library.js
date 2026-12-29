/* Java runner, step 4: the classes of Java that school programs use.

   Written as “name(types) type”: what it does. E is the type of the elements of a list. A method that Java has and this list
   does not is “unsupported” (JV_KNOWN); a method that Java does not have is a mistake of the program. */
const JV_WRAP = {
  int: 'Integer',
  long: 'Long',
  double: 'Double',
  float: 'Float',
  boolean: 'Boolean',
  char: 'Character',
  byte: 'Byte',
  short: 'Short',
};

/* a text that may be null: length() of null is an exception */
const jvV = (s, line) => (s === null ? jvNpe(line) : s.v);
const jvKeep = (s, v) => (v === s.v ? s : jvText(v)); // trim() of a text without spaces gives the same object

const jvCharAt = (s, i, line) =>
  i < 0 || i >= s.length
    ? jvThrow('StringIndexOutOfBoundsException', `Index ${i} out of bounds for length ${s.length}`, line)
    : s.charCodeAt(i);

const jvSub = (s, a, b, line) =>
  a < 0 || b > s.v.length || a > b
    ? jvThrow('StringIndexOutOfBoundsException', `begin ${a}, end ${b}, length ${s.v.length}`, line)
    : a === b
      ? jvConst('') // Java gives the same empty text every time
      : jvKeep(s, s.v.slice(a, b));

const jvTrim = s => s.replace(/^[\u0000- ]+|[\u0000- ]+$/g, '');

function jvParseInt(s, line, bits = 32) {
  const v = s === null ? null : s.v;
  if (v === null || !/^[+-]?[0-9]+$/.test(v)) jvThrow('NumberFormatException', v === null ? 'Cannot parse null string: null' : `For input string: "${v}"`, line);
  const n = BigInt(v.replace('+', ''));
  if (BigInt.asIntN(bits, n) !== n) jvThrow('NumberFormatException', `For input string: "${v}"`, line);
  return bits === 64 ? n : Number(n);
} // prettier-ignore

function jvParseDouble(s, line) {
  if (s === null) jvNpe(line);
  const v = jvTrim(s.v),
    m = v.match(/^([+-]?)(?:(NaN|Infinity)|((?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)[fFdD]?)$/);
  if (!m) jvThrow('NumberFormatException', v ? `For input string: "${v}"` : 'empty String', line);
  const n = m[2] ? (m[2] === 'NaN' ? NaN : Infinity) : parseFloat(m[3]);
  return m[1] === '-' ? -n : n;
}

/* String.format and printf: %d %s %f %.2f %c %b %x %n %% with width, -, 0, + and , */
/* part.v: what is written so far, when an exception ends it */
function jvFormat(f, args, line, part = { v: '' }) {
  if (f === null) jvNpe(line);
  let i = 0,
    last = 0;
  const unsup = x => {
    throw new JvStop('unsup', { what: 'format ' + x, line });
  };
  return f.v.replace(/%(?:(\d+)\$)?([-#+ 0,(]*)(\d+)?(?:\.(\d+))?([a-zA-Z%])|%/g, (all, pos, flags = '', width, prec, c, at) => {
    part.v += f.v.slice(last, at);
    last = at + all.length;
    const text = jvFormatOne(all, pos, flags, width, prec, c);
    part.v += text;
    return text;
  });

  function jvFormatOne(all, pos, flags, width, prec, c) {
    if (!c) return jvThrow('UnknownFormatConversionException', "Conversion = '%'", line);
    if (c === 'n') return '\n';
    if (pos || /[#( ]/.test(flags)) unsup(all);
    const pad = s => (width ? (flags.includes('-') ? s.padEnd(+width) : s.padStart(+width)) : s);
    if (c === '%') return pad('%');
    if (!'dsfcbxSX'.includes(c)) unsup(all);
    if (i >= args.length) return jvThrow('MissingFormatArgumentException', `Format specifier '${all}'`, line);
    const a = args[i++];
    const wrong = () => jvThrow('IllegalFormatConversionException', `${c} != java.lang.${a instanceof JvBox ? JV_WRAP[a.t] : a instanceof JvStr ? 'String' : 'Object'}`, line);
    if (c === 'b') return pad(a === null ? 'false' : a instanceof JvBox && a.t === 'boolean' ? String(a.v) : 'true');
    if (c === 's' || c === 'S') {
      if (/[+0,]/.test(flags)) unsup(all);
      let s = jvRefText(a);
      if (prec != null) s = s.slice(0, +prec);
      return pad(c === 'S' ? s.toUpperCase() : s);
    }
    if (a === null) return pad('null');
    if (c === 'c') return a instanceof JvBox && a.t === 'char' ? pad(String.fromCharCode(a.v)) : wrong();
    if (!(a instanceof JvBox) || a.t === 'char' || a.t === 'boolean') return wrong();
    const whole = a.t !== 'double' && a.t !== 'float';
    if ((c === 'f') === whole) return wrong();
    if (c === 'x' || c === 'X') {
      if (/[+,]/.test(flags)) unsup(all);
      const h = (a.v < 0 ? BigInt.asUintN({ long: 64, int: 32, short: 16, byte: 8 }[a.t], BigInt(a.v)) : BigInt(a.v)).toString(16),
        z = flags.includes('0') && width ? h.padStart(+width, '0') : pad(h);
      return c === 'X' ? z.toUpperCase() : z;
    }
    if (whole && prec != null) return jvThrow('IllegalFormatPrecisionException', prec, line);
    let neg, body;
    if (whole) {
      neg = a.v < 0;
      body = String(a.v).replace('-', '');
    } else {
      if (!Number.isFinite(a.v)) return pad(a.v !== a.v ? 'NaN' : a.v < 0 ? '-Infinity' : flags.includes('+') ? '+Infinity' : 'Infinity');
      neg = a.v < 0 || Object.is(a.v, -0);
      body = jvFixed(jvDouble(Math.abs(a.v)), prec == null ? 6 : +prec);
    }
    if (flags.includes(',')) body = body.replace(/^\d+/, d => d.replace(/\B(?=(\d{3})+$)/g, ','));
    const sign = neg ? '-' : flags.includes('+') ? '+' : '';
    return flags.includes('0') && width ? sign + body.padStart(+width - sign.length, '0') : pad(sign + body);
  }
} // prettier-ignore

/* a decimal number written out, rounded half up at the wanted digit — from the digits that Java shows */
function jvFixed(text, prec) {
  const [m, e] = text.split('E'),
    [a, b] = m.split('.');
  let digits = a + b,
    point = a.length + (+e || 0);
  if (point < 0) {
    digits = '0'.repeat(-point) + digits;
    point = 0;
  }
  digits = digits.padEnd(point + prec + 1, '0');
  let n = BigInt(digits.slice(0, point + prec) || '0');
  if (digits[point + prec] >= '5') n++;
  const s = String(n).padStart(prec + 1, '0');
  return prec ? s.slice(0, -prec) + '.' + s.slice(-prec) : s;
}

const jvListAt = (l, i, line, n = l.a.length) =>
  i < 0 || i >= n ? jvThrow('IndexOutOfBoundsException', `Index ${i} out of bounds for length ${n}`, line) : i;

const jvFind = (l, x, line) => l.a.findIndex(y => (x === null ? y === null : jvEquals(x, y, line)));

const JV_LIST = {
  'size() int': l => l.a.length,
  'isEmpty() boolean': l => !l.a.length,
  'get(int) E': (l, [i], n) => l.a[jvListAt(l, i, n)],
  'set(int,E) E': (l, [i, x], n) => l.a.splice(jvListAt(l, i, n), 1, x)[0],
  'add(E) boolean': (l, [x]) => {
    l.a.push(x);
    l.mod++;
    return true;
  },
  'add(int,E) void': (l, [i, x], n) => {
    l.a.splice(jvListAt(l, i, n, l.a.length + 1), 0, x);
    l.mod++;
  },
  'remove(int) E': (l, [i], n) => {
    l.mod++;
    return l.a.splice(jvListAt(l, i, n), 1)[0];
  },
  'remove(Object) boolean': (l, [x], n) => {
    const i = jvFind(l, x, n);
    if (i < 0) return false;
    l.a.splice(i, 1);
    l.mod++;
    return true;
  },
  'clear() void': l => {
    l.a.length = 0;
    l.mod++;
  },
  'contains(Object) boolean': (l, [x], n) => jvFind(l, x, n) >= 0,
  'indexOf(Object) int': (l, [x], n) => jvFind(l, x, n),
  'toString() String': l => jvText(jvRefText(l)),
};

const jvM1 =
  f =>
  (_, [a]) =>
    f(a);
const jvM2 =
  f =>
  (_, [a, b]) =>
    f(a, b);
const jvL = v => BigInt.asIntN(64, v);

/* the methods that every number class has */
const jvWrapper = (t, more) => ({
  final: true,
  box: t,
  methods: {
    [`${t}Value() ${t}`]: b => b.v,
    'toString() String': b => jvText(jvPrimText(t, b.v)),
    'equals(Object) boolean': (b, [x]) => jvEquals(b, x),
    [`compareTo(${JV_WRAP[t]}) int`]: (b, [x], n) => jvCompare(b.v, jvV(x, n)),
    [`static compare(${t},${t}) int`]: jvM2(jvCompare),
    [`static toString(${t}) String`]: (_, [v]) => jvText(jvPrimText(t, v)),
    [`static valueOf(${t}) ${JV_WRAP[t]}`]: (_, [v]) => jvBox(t, v),
    ...(t === 'boolean' || t === 'char'
      ? {}
      : Object.fromEntries(
          ['int', 'long', 'double', 'float'].filter(x => x !== t).map(x => [`${x}Value() ${x}`, b => (jvNumConv(t, x) || (v => v))(b.v)]),
        )),
    ...more?.methods,
  },
  fields: more?.fields || {},
});

const jvCompare = (a, b) =>
  a === b ? (a === 0 && !Object.is(a, b) ? (Object.is(a, 0) ? 1 : -1) : 0) : a !== a ? (b !== b ? 0 : 1) : b !== b ? -1 : a < b ? -1 : 1;

const jvCharTest =
  rx =>
  (_, [c]) =>
    rx.test(String.fromCharCode(c));

const JV_LIB = {
  Object: {
    ctors: { '()': () => new JvObj({ name: 'java.lang.Object', table: new Map() }, []) },
    methods: {
      'toString() String': o => jvText(jvRefText(o)),
      'equals(Object) boolean': (o, [x], n) => jvEquals(o, x, n),
    },
  },
  String: {
    final: true,
    ctors: { '()': () => new JvStr(''), '(String)': ([s], n) => new JvStr(jvV(s, n)) },
    methods: {
      'length() int': s => s.v.length,
      'isEmpty() boolean': s => !s.v,
      'isBlank() boolean': s => !s.v.trim(),
      'charAt(int) char': (s, [i], n) => jvCharAt(s.v, i, n),
      'equals(Object) boolean': (s, [x]) => jvEquals(s, x),
      'equalsIgnoreCase(String) boolean': (s, [x]) => x !== null && s.v.toLowerCase() === x.v.toLowerCase() && s.v.length === x.v.length,
      'compareTo(String) int': (s, [x], n) => {
        const a = s.v,
          b = jvV(x, n);
        for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a.charCodeAt(i) - b.charCodeAt(i);
        return a.length - b.length;
      },
      'contains(String) boolean': (s, [x], n) => s.v.includes(jvV(x, n)),
      'startsWith(String) boolean': (s, [x], n) => s.v.startsWith(jvV(x, n)),
      'endsWith(String) boolean': (s, [x], n) => s.v.endsWith(jvV(x, n)),
      'indexOf(String) int': (s, [x], n) => s.v.indexOf(jvV(x, n)),
      'indexOf(int) int': (s, [c]) => (c > 0xffff ? -1 : s.v.indexOf(String.fromCharCode(c))),
      'indexOf(String,int) int': (s, [x, i], n) => s.v.indexOf(jvV(x, n), i),
      'indexOf(int,int) int': (s, [c, i]) => (c > 0xffff ? -1 : s.v.indexOf(String.fromCharCode(c), i)),
      'lastIndexOf(String) int': (s, [x], n) => s.v.lastIndexOf(jvV(x, n)),
      'lastIndexOf(int) int': (s, [c]) => (c > 0xffff ? -1 : s.v.lastIndexOf(String.fromCharCode(c))),
      'substring(int) String': (s, [a], n) => jvSub(s, a, s.v.length, n),
      'substring(int,int) String': (s, [a, b], n) => jvSub(s, a, b, n),
      'concat(String) String': (s, [x], n) => (jvV(x, n) ? jvText(s.v + x.v) : s),
      'replace(char,char) String': (s, [a, b]) => jvKeep(s, s.v.replaceAll(String.fromCharCode(a), () => String.fromCharCode(b))),
      'replace(String,String) String': (s, [a, b], n) => {
        const x = jvV(a, n),
          y = jvV(b, n);
        if (x.length === 1 && y.length === 1) return jvKeep(s, s.v.replaceAll(x, () => y));
        return s.v.includes(x) ? jvText(s.v.replaceAll(x, () => y)) : s;
      },
      'toUpperCase() String': s => jvKeep(s, s.v.toUpperCase()),
      'toLowerCase() String': s => jvKeep(s, s.v.toLowerCase()),
      'trim() String': s => jvKeep(s, jvTrim(s.v)),
      'repeat(int) String': (s, [k], n) => {
        if (k < 0) jvThrow('IllegalArgumentException', 'count is negative: ' + k, n);
        if (k * s.v.length > JV_MAX_TEXT) throw new JvStop('loop', { line: n });
        return k === 1 ? s : jvText(s.v.repeat(k));
      },
      'toString() String': s => s,
      'toCharArray() char[]': s =>
        new JvArr(
          JV_T.char,
          [...Array(s.v.length)].map((_, i) => s.v.charCodeAt(i)),
        ),
      'static valueOf(int) String': (_, [v]) => jvText(String(v)),
      'static valueOf(long) String': (_, [v]) => jvText(String(v)),
      'static valueOf(double) String': (_, [v]) => jvText(jvDouble(v)),
      'static valueOf(float) String': (_, [v]) => jvText(jvFloat(v)),
      'static valueOf(boolean) String': (_, [v]) => jvText(String(v)),
      'static valueOf(char) String': (_, [v]) => jvText(String.fromCharCode(v)),
      'static valueOf(Object) String': (_, [v]) => (v instanceof JvStr ? v : jvText(jvRefText(v))),
      'static format(String,Object...) String': (_, [f, ...a], n) => jvText(jvFormat(f, a, n)),
    },
  },
  StringBuilder: {
    final: true,
    ctors: { '()': () => new JvBuilder(), '(int)': () => new JvBuilder(), '(String)': ([s], n) => new JvBuilder(jvV(s, n)) },
    methods: {
      ...Object.fromEntries(
        ['int', 'long', 'double', 'float', 'boolean', 'char'].map(t => [
          `append(${t}) StringBuilder`,
          (b, [v]) => {
            b.v = jvText(b.v + jvPrimText(t, v)).v;
            return b;
          },
        ]),
      ),
      'append(Object) StringBuilder': (b, [v]) => {
        b.v = jvText(b.v + jvRefText(v)).v;
        return b;
      },
      'length() int': b => b.v.length,
      'charAt(int) char': (b, [i], n) => jvCharAt(b.v, i, n),
      'reverse() StringBuilder': b => {
        b.v = [...b.v].reverse().join('');
        return b;
      },
      'toString() String': b => jvText(b.v),
    },
  },
  Integer: jvWrapper('int', {
    methods: {
      'static parseInt(String) int': (_, [s], n) => jvParseInt(s, n),
      'static valueOf(String) Integer': (_, [s], n) => jvBox('int', jvParseInt(s, n)),
      'static max(int,int) int': jvM2(Math.max),
      'static min(int,int) int': jvM2(Math.min),
      'static sum(int,int) int': jvM2((a, b) => (a + b) | 0),
    },
    fields: { MAX_VALUE: ['int', 2147483647], MIN_VALUE: ['int', -2147483648] },
  }),
  Long: jvWrapper('long', {
    methods: { 'static parseLong(String) long': (_, [s], n) => jvParseInt(s, n, 64) },
    fields: { MAX_VALUE: ['long', 9223372036854775807n], MIN_VALUE: ['long', -9223372036854775808n] },
  }),
  Double: jvWrapper('double', {
    methods: {
      'static parseDouble(String) double': (_, [s], n) => jvParseDouble(s, n),
      'static valueOf(String) Double': (_, [s], n) => jvBox('double', jvParseDouble(s, n)),
      'static isNaN(double) boolean': jvM1(v => v !== v),
      'isNaN() boolean': b => b.v !== b.v,
    },
    fields: {
      MAX_VALUE: ['double', Number.MAX_VALUE],
      MIN_VALUE: ['double', 5e-324],
      NaN: ['double', NaN],
      POSITIVE_INFINITY: ['double', Infinity],
      NEGATIVE_INFINITY: ['double', -Infinity],
    },
  }),
  Float: jvWrapper('float'),
  Short: jvWrapper('short'),
  Byte: jvWrapper('byte'),
  Boolean: jvWrapper('boolean', {
    methods: { 'static parseBoolean(String) boolean': (_, [s]) => s !== null && s.v.toLowerCase() === 'true' },
  }),
  Character: jvWrapper('char', {
    methods: {
      'static isDigit(char) boolean': jvCharTest(/\p{Nd}/u),
      'static isLetter(char) boolean': jvCharTest(/\p{L}/u),
      'static isLetterOrDigit(char) boolean': jvCharTest(/[\p{L}\p{Nd}]/u),
      'static isUpperCase(char) boolean': jvCharTest(/\p{Uppercase}/u),
      'static isLowerCase(char) boolean': jvCharTest(/\p{Lowercase}/u),
      'static toUpperCase(char) char': jvM1(c => jvOneChar(c, String.fromCharCode(c).toUpperCase())),
      'static toLowerCase(char) char': jvM1(c => jvOneChar(c, String.fromCharCode(c).toLowerCase())),
    },
  }),
  Math: {
    final: true,
    methods: {
      'static abs(int) int': jvM1(v => Math.abs(v) | 0),
      'static abs(long) long': jvM1(v => jvL(v < 0n ? -v : v)),
      'static abs(float) float': jvM1(Math.abs),
      'static abs(double) double': jvM1(Math.abs),
      'static max(int,int) int': jvM2(Math.max),
      'static max(long,long) long': jvM2((a, b) => (a > b ? a : b)),
      'static max(float,float) float': jvM2(Math.max),
      'static max(double,double) double': jvM2(Math.max),
      'static min(int,int) int': jvM2(Math.min),
      'static min(long,long) long': jvM2((a, b) => (a < b ? a : b)),
      'static min(float,float) float': jvM2(Math.min),
      'static min(double,double) double': jvM2(Math.min),
      'static pow(double,double) double': jvM2(jvPow),
      'static round(double) long': jvM1(v => jvD2L(Math.round(v))),
      'static round(float) int': jvM1(v => jvD2I(Math.round(v))),
      'static random() double': jvRandom,
      'static hypot(double,double) double': jvM2(Math.hypot),
      'static atan2(double,double) double': jvM2(Math.atan2),
      'static toRadians(double) double': jvM1(v => v * 0.017453292519943295),
      'static toDegrees(double) double': jvM1(v => v * 57.29577951308232),
      'static rint(double) double': jvM1(v => {
        const f = Math.floor(v),
          d = v - f;
        return d < 0.5 ? (f === 0 && v < 0 ? -0 : f) : d > 0.5 ? (v < 0 && f === -1 ? -0 : f + 1) : f % 2 === 0 ? f : v < 0 && f === -1 ? -0 : f + 1;
      }),
      'static floorMod(int,int) int': (_, [a, b], n) => (b === 0 ? jvThrow('ArithmeticException', '/ by zero', n) : (((a % b) + b) % b) | 0),
      'static floorDiv(int,int) int': (_, [a, b], n) => (b === 0 ? jvThrow('ArithmeticException', '/ by zero', n) : Math.floor(a / b) | 0),
      ...Object.fromEntries(
        ['sqrt', 'cbrt', 'floor', 'ceil', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'exp', 'log', 'log10'].map(f => [
          `static ${f}(double) double`,
          jvM1(Math[f]),
        ]),
      ),
      'static signum(double) double': jvM1(Math.sign),
      'static signum(float) float': jvM1(Math.sign),
    },
    fields: { PI: ['double', Math.PI], E: ['double', Math.E] },
  },
  System: { final: true, methods: {}, fields: { out: ['PrintStream', null] } },
  PrintStream: { methods: {} },
  List: { iface: true, args: 1, methods: JV_LIST },
  ArrayList: {
    args: 1,
    ifs: ['List'],
    ctors: {
      '()': () => new JvList(),
      '(int)': ([k], n) => (k < 0 ? jvThrow('IllegalArgumentException', 'Illegal Capacity: ' + k, n) : new JvList()),
      '(List<E>)': ([l], n) => new JvList([...(l || jvNpe(n)).a]),
    },
    methods: JV_LIST,
  },
}; // prettier-ignore

const jvOneChar = (c, s) => (s.length === 1 ? s.charCodeAt(0) : c);

/* everything Java 21 has in these classes: a name that is not here is a mistake of the program */
const JV_KNOWN = Object.fromEntries(
  Object.entries({
    String:
      'charAt chars codePointAt codePointBefore codePointCount codePoints compareTo compareToIgnoreCase concat contains contentEquals copyValueOf describeConstable endsWith equals equalsIgnoreCase format formatted getBytes getChars hashCode indent indexOf intern isBlank isEmpty join lastIndexOf length lines matches offsetByCodePoints regionMatches repeat replace replaceAll replaceFirst resolveConstantDesc split splitWithDelimiters startsWith strip stripIndent stripLeading stripTrailing subSequence substring toCharArray toLowerCase toString toUpperCase transform translateEscapes trim valueOf CASE_INSENSITIVE_ORDER',
    Math: 'expm1 log10 log1p atan2 IEEEremainder abs absExact acos addExact asin atan cbrt ceil ceilDiv ceilDivExact ceilMod clamp copySign cos cosh decrementExact divideExact exp floor floorDiv floorDivExact floorMod fma getExponent hypot incrementExact log max min multiplyExact multiplyFull multiplyHigh negateExact nextAfter nextDown nextUp pow random rint round scalb signum sin sinh sqrt subtractExact tan tanh toDegrees toIntExact toRadians ulp unsignedMultiplyHigh E PI TAU',
    Integer:
      'bitCount byteValue compare compareTo compareUnsigned compress decode describeConstable divideUnsigned doubleValue equals expand floatValue getInteger hashCode highestOneBit intValue longValue lowestOneBit max min numberOfLeadingZeros numberOfTrailingZeros parseInt parseUnsignedInt remainderUnsigned resolveConstantDesc reverse reverseBytes rotateLeft rotateRight shortValue signum sum toBinaryString toHexString toOctalString toString toUnsignedLong toUnsignedString valueOf MIN_VALUE MAX_VALUE TYPE SIZE BYTES',
    Double:
      'byteValue compare compareTo describeConstable doubleToLongBits doubleToRawLongBits doubleValue equals floatValue hashCode intValue isFinite isInfinite isNaN longBitsToDouble longValue max min parseDouble resolveConstantDesc shortValue sum toHexString toString valueOf POSITIVE_INFINITY NEGATIVE_INFINITY NaN MAX_VALUE MIN_NORMAL MIN_VALUE SIZE PRECISION MAX_EXPONENT MIN_EXPONENT BYTES TYPE',
    ArrayList:
      'add addAll addFirst addLast clear clone contains containsAll ensureCapacity equals forEach get getFirst getLast hashCode indexOf isEmpty iterator lastIndexOf listIterator parallelStream remove removeAll removeFirst removeIf removeLast replaceAll retainAll reversed set size sort spliterator stream subList toArray toString trimToSize',
    PrintStream: 'append charset checkError close flush format print printf println write writeBytes',
    Object: 'equals getClass hashCode notify notifyAll toString wait clone finalize',
    System:
      'arraycopy clearProperty console currentTimeMillis exit gc getLogger getProperties getProperty getSecurityManager getenv identityHashCode inheritedChannel lineSeparator load loadLibrary mapLibraryName nanoTime runFinalization setErr setIn setOut setProperties setProperty setSecurityManager in out err',
  }).map(([k, v]) => [k, new Set(v.split(' '))]),
);

/* classes of java.lang that exist but are not known here */
const JV_OTHER = new Set(
  'AbstractMethodError Appendable ArithmeticException ArrayIndexOutOfBoundsException ArrayStoreException AssertionError AutoCloseable BootstrapMethodError CharSequence Class ClassCastException ClassCircularityError ClassFormatError ClassLoader ClassNotFoundException ClassValue CloneNotSupportedException Cloneable Comparable Deprecated Enum EnumConstantNotPresentException Error Exception ExceptionInInitializerError FunctionalInterface IllegalAccessError IllegalAccessException IllegalArgumentException IllegalCallerException IllegalMonitorStateException IllegalStateException IllegalThreadStateException IncompatibleClassChangeError IndexOutOfBoundsException InheritableThreadLocal InstantiationError InstantiationException InternalError InterruptedException Iterable LayerInstantiationException LinkageError MatchException Module ModuleLayer NegativeArraySizeException NoClassDefFoundError NoSuchFieldError NoSuchFieldException NoSuchMethodError NoSuchMethodException NullPointerException Number NumberFormatException OutOfMemoryError Override Package Process ProcessBuilder ProcessHandle Readable Record ReflectiveOperationException Runnable Runtime RuntimeException RuntimePermission SafeVarargs ScopedValue SecurityException SecurityManager StackOverflowError StackTraceElement StackWalker StrictMath StringBuffer StringIndexOutOfBoundsException StringTemplate SuppressWarnings Thread ThreadDeath ThreadGroup ThreadLocal Throwable TypeNotPresentException UnknownError UnsatisfiedLinkError UnsupportedClassVersionError UnsupportedOperationException VerifyError VirtualMachineError Void WrongThreadException'.split(
    ' ',
  ),
);
