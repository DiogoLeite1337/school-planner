/* Java runner, step 5: types: which value fits where, and what is done with it on the way */
const jvPrim = (id, num) => ({ id, prim: true, num });

/* num: byte 1, short 2, char 2.5, int 3, long 4, float 5, double 6 */
const JV_T = {
  byte: jvPrim('byte', 1),
  short: jvPrim('short', 2),
  char: jvPrim('char', 2.5),
  int: jvPrim('int', 3),
  long: jvPrim('long', 4),
  float: jvPrim('float', 5),
  double: jvPrim('double', 6),
  boolean: jvPrim('boolean', 0),
  void: { id: 'void', void: true },
  null: { id: 'null' },
  err: { id: '?', err: true }, // after a mistake: says nothing more
};

/* classes of java.util that exist but are not known here */
const JV_UTIL = new Set(
  'Base64 AbstractCollection AbstractList AbstractMap AbstractQueue AbstractSequentialList AbstractSet ArrayDeque ArrayList Arrays BitSet Calendar Collection Collections Comparator ConcurrentModificationException Currency Date Deque Dictionary DoubleSummaryStatistics DuplicateFormatFlagsException EmptyStackException EnumMap EnumSet Enumeration EventListener EventListenerProxy EventObject FormatFlagsConversionMismatchException FormatProcessor Formattable FormattableFlags Formatter FormatterClosedException GregorianCalendar HashMap HashSet Hashtable HexFormat IdentityHashMap IllegalFormatCodePointException IllegalFormatConversionException IllegalFormatException IllegalFormatFlagsException IllegalFormatPrecisionException IllegalFormatWidthException IllformedLocaleException InputMismatchException IntSummaryStatistics InvalidPropertiesFormatException Iterator LinkedHashMap LinkedHashSet LinkedList List ListIterator ListResourceBundle Locale LongSummaryStatistics Map MissingFormatArgumentException MissingFormatWidthException MissingResourceException NavigableMap NavigableSet NoSuchElementException Objects Observable Observer Optional OptionalDouble OptionalInt OptionalLong PrimitiveIterator PriorityQueue Properties PropertyPermission PropertyResourceBundle Queue Random RandomAccess ResourceBundle Scanner SequencedCollection SequencedMap SequencedSet ServiceConfigurationError ServiceLoader Set SimpleTimeZone SortedMap SortedSet Spliterator Spliterators SplittableRandom Stack StringJoiner StringTokenizer TimeZone Timer TimerTask TooManyListenersException TreeMap TreeSet UUID UnknownFormatConversionException UnknownFormatFlagsException Vector WeakHashMap'.split(
    ' ',
  ),
);

/* number → bigger number; char is no bigger short */
const jvWidens = (a, b) => a.num > 0 && b.num > 0 && (a === b || (b.num > a.num && !(b === JV_T.char) && !(a === JV_T.char && b.num < 3)));

const jvBig = t => (t.num < 3 ? JV_T.int : t); // byte, short, char are calculated as int

/* the types of one program: the same type is the same object */
class JvTypes {
  constructor() {
    this.all = new Map();
  }
  lib(name, args = []) {
    const id = args.length ? `${name}<${args.map(a => a.id).join(',')}>` : name;
    if (!this.all.has(id)) this.all.set(id, { id, lib: JV_LIB[name], name, args });
    return this.all.get(id);
  }
  user(cls) {
    const id = '!' + cls.name;
    if (!this.all.has(id)) this.all.set(id, { id: cls.name, cls, name: cls.name, args: [] });
    return this.all.get(id);
  }
  array(el) {
    const id = el.id + '[]';
    const key = (el.cls ? '!' : '') + id;
    if (!this.all.has(key)) this.all.set(key, { id, el, args: [] });
    return this.all.get(key);
  }
  /* the types in the library are written as text: “int”, “E”, “List<E>”, “char[]” */
  spec(s, args = []) {
    if (s === 'E') return args[0];
    if (s.endsWith('[]')) return this.array(this.spec(s.slice(0, -2), args));
    if (Object.hasOwn(JV_T, s)) return JV_T[s];
    const m = s.match(/^(\w+)<(\w+)>$/);
    return m ? this.lib(m[1], [this.spec(m[2], args)]) : this.lib(s);
  }
  wrap(prim) {
    return this.lib(JV_WRAP[prim.id]);
  }
}

/* is every a also a b? (no boxing, no numbers) */
function jvSub_(a, b) {
  if (a === b || a.err || b.err) return true;
  if (a.prim || b.prim || a.void || b.void) return false;
  if (a === JV_T.null) return true;
  if (b.name === 'Object' && b.lib) return true;
  if (a.el) return !!b.el && !a.el.prim && !b.el.prim && jvSub_(a.el, b.el);
  if (b.el || b === JV_T.null) return false;
  if (a.cls) return !!b.cls && jvParents(a.cls).includes(b.cls);
  return !!a.lib?.ifs?.includes(b.name) && a.args.every((x, i) => x === b.args[i]);
}

/* a class with everything above it */
function jvParents(cls, out = []) {
  if (!cls || out.includes(cls)) return out;
  out.push(cls);
  jvParents(cls.sup, out);
  cls.ifs.forEach(c => jvParents(c, out));
  return out;
}

const jvUnbox = t => (t.lib?.box ? JV_T[t.lib.box] : null);

/* The value of node n as type “to”, or null when it does not fit.
   mode: 'strict' (no boxing), 'loose' (arguments), 'assign' (also small constants: byte b = 5) */
function jvConvert(n, to, mode, types, line) {
  const a = n.ty,
    r = n.run;
  if (a === to || a.err || to.err) return r;
  if (a.void || to.void) return null;
  const small = t => mode === 'assign' && n.c && a.num > 0 && a.num <= 3 && t.num > 0 && t.num < 3 && (jvNumConv('int', t.id)?.(n.c.v) ?? n.c.v) === n.c.v;
  if (a.prim && to.prim) {
    if (jvWidens(a, to)) return jvChain(r, jvNumConv(a.id, to.id), n);
    return small(to) ? r : null;
  }
  if (mode === 'strict' && a.prim !== to.prim) return null;
  if (a.prim) {
    if (jvSub_(types.wrap(a), to)) return f => jvBox(a.id, r(f));
    const p = jvUnbox(to);
    return p && small(p) ? f => jvBox(p.id, r(f)) : null;
  }
  if (to.prim) {
    const p = jvUnbox(a);
    if (!p || !(p === to || jvWidens(p, to))) return null;
    const c = jvNumConv(p.id, to.id);
    return f => {
      const v = r(f);
      if (v === null) jvNpe(line);
      return c ? c(v.v) : v.v;
    };
  }
  return jvSub_(a, to) ? r : null;
} // prettier-ignore

const jvChain = (run, conv, n) => {
  if (!conv) return run;
  if (n?.c) {
    const v = conv(n.c.v);
    return () => v;
  }
  return f => conv(run(f));
};

/* does the object belong to this class? (casts and instanceof) */
function jvIsA(v, to) {
  if (to.name === 'Object' && to.lib) return true;
  if (v instanceof JvObj) return !!to.cls && jvParents(v.c).includes(to.cls);
  if (v instanceof JvStr) return to.name === 'String' && !!to.lib;
  if (v instanceof JvBox) return !!to.lib && to.lib.box === v.t;
  if (v instanceof JvBuilder) return to.name === 'StringBuilder' && !!to.lib;
  if (v instanceof JvList) return (to.name === 'ArrayList' || to.name === 'List') && !!to.lib;
  return !!to.el && (v.el === to.el || (!v.el.prim && !to.el.prim && jvSub_(v.el, to.el)));
}

/* could an object of type a be a b? */
function jvMayCast(a, b) {
  if (jvSub_(a, b) || jvSub_(b, a)) return true;
  if (a.el && b.el) return !a.el.prim && !b.el.prim && jvMayCast(a.el, b.el);
  if (a.el || b.el) return false;
  const iface = t => t.cls?.kind === 'interface' || t.lib?.iface,
    final = t => t.lib?.final || t.cls?.final;
  return (iface(a) && !final(b)) || (iface(b) && !final(a)) || (iface(a) && iface(b));
}
