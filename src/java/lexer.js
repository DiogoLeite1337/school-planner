/* Java runner, step 1: the text of a program → words with their line.

   The runner (src/java/) checks and runs the Java of a hand-in inside the planner, without Java being installed and without
   the program being able to touch anything. It knows the part of Java that school programs use. Whatever it does not know
   it calls “unsupported”: then nobody gets a verdict, the teacher looks at it. It never guesses.
   lexer → parser → types / library → compiler (flow, expressions, statements) → project (classes) → snippet (test calls).
   Mistakes are { code, args, line }; the texts are in java/messages.js. tests/java/ compares all of it with the real Java. */
const JV_WORDS = new Set(
  'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null _'.split(
    ' ',
  ),
);

/* “>” always stands alone: List<List<X>> is not a shift; the parser puts >> and >>> together */
const JV_OPS = [
  '<<=', '...', '->', '::', '++', '--', '&&', '||', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '&=', '|=', '^=', '%=', '<<',
  '(', ')', '{', '}', '[', ']', ';', ',', '.', '@', '=', '>', '<', '!', '~', '?', ':', '+', '-', '*', '/', '&', '|', '^', '%',
]; // prettier-ignore

const JV_ESC = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', s: ' ', '"': '"', "'": "'", '\\': '\\' };

/* → [{ t, v, l, s, e }]: t = 'id' | 'kw' | 'op' | 'num' | 'char' | 'str' | 'bad' | 'eof', l = line, s and e = place in the text.
   A 'bad' word is a mistake of its own; it only counts when the parser comes to it. */
function jvLex(text) {
  const src = String(text).replace(/\r\n?/g, '\n'),
    out = [],
    id = /[\p{L}\p{Nl}_$][\p{L}\p{Nl}\p{Mn}\p{Nd}_$]*/uy;
  let i = 0,
    l = 1;
  const add = (t, v, e, more) => {
    out.push({ t, v, l, s: i, e, ...more });
    i = e;
  };
  const bad = (code, args, e) => add('bad', src.slice(i, e), e, { code, args });
  while (i < src.length) {
    const ch = src[i],
      two = src.slice(i, i + 2);
    if (ch === '\n') {
      l++;
      i++;
    } else if (/\s/.test(ch) || ch === '\ufeff') i++;
    else if (two === '//') {
      while (i < src.length && src[i] !== '\n') i++;
    } else if (two === '/*') {
      const e = src.indexOf('*/', i + 2);
      if (e < 0) bad('comment-open', {}, src.length);
      else {
        l += src.slice(i, e).split('\n').length - 1;
        i = e + 2;
      }
    } else if (src.startsWith('"""', i)) {
      add('bad', '"""', src.length, { unsup: 'text block' });
    } else if (ch === '"' || ch === "'") {
      let e = i + 1,
        v = '',
        broken = null;
      while (e < src.length && src[e] !== ch && src[e] !== '\n') {
        if (src[e] !== '\\') {
          v += src[e++];
          continue;
        }
        const u = src.slice(e).match(/^\\u+([0-9a-fA-F]{4})/),
          o = src.slice(e).match(/^\\([0-3]?[0-7]{1,2}|[0-7])/);
        if (u) v += String.fromCharCode(parseInt(u[1], 16));
        else if (o) v += String.fromCharCode(parseInt(o[1], 8));
        else if (Object.hasOwn(JV_ESC, src[e + 1])) v += JV_ESC[src[e + 1]];
        else broken = 'escape';
        e += u ? u[0].length : o ? o[0].length : 2;
      }
      if (src[e] !== ch) bad(ch === '"' ? 'str-open' : 'char-lit', {}, Math.min(e, src.length));
      else if (broken) bad('escape', {}, e + 1);
      else if (ch === '"') add('str', v, e + 1);
      else if (v.length !== 1) bad(v ? 'char-lit' : 'char-empty', {}, e + 1);
      else add('char', v.charCodeAt(0), e + 1);
    } else if (/\d/.test(ch) || (ch === '.' && /\d/.test(src[i + 1] || ''))) {
      const n = jvNumber(src, i);
      if (n.code) bad(n.code, n.args, n.e);
      else add('num', n.v, n.e, { ty: n.ty, big: n.big });
    } else {
      id.lastIndex = i;
      const m = id.exec(src);
      if (m) add(JV_WORDS.has(m[0]) ? 'kw' : 'id', m[0], i + m[0].length);
      else if (src.startsWith('\\u', i)) add('bad', '\\u', i + 2, { unsup: '\\u…' });
      else {
        const op = JV_OPS.find(o => src.startsWith(o, i));
        if (op) add('op', op, i + op.length);
        else bad('char-bad', { c: String.fromCodePoint(src.codePointAt(i)) }, i + String.fromCodePoint(src.codePointAt(i)).length);
      }
    }
  }
  add('eof', '', i);
  return out;
}

/* a number: 12, 1_000, 0x1F, 0b101, 017 (octal), 3.5, 2e3, 5L, 1.5f → value and type.
   big: 2147483648 is only allowed with a minus in front of it */
function jvNumber(src, i) {
  const s = src.slice(i, i + 400);
  let m = s.match(/^0[xX]([0-9a-fA-F][0-9a-fA-F_]*)([lL]?)/) || s.match(/^0[bB]([01][01_]*)([lL]?)/);
  const done = (len, x) => {
    const more = /^[\p{L}\p{Nd}_$]+/u.exec(s.slice(len));
    return more ? { code: 'num-bad', args: { n: s.slice(0, len) + more[0] }, e: i + len + more[0].length } : { ...x, e: i + len };
  };
  const whole = (digits, base, long, len) => {
    const v = BigInt((base === 16 ? '0x' : base === 2 ? '0b' : base === 8 ? '0o' : '') + digits.replace(/_/g, '')),
      bits = long ? 64n : 32n,
      max = 1n << (bits - 1n);
    const fits = base === 10 ? v < max : v < 1n << bits;
    if (!fits && !(base === 10 && v === max)) return done(len, { code: 'num-big', args: { n: digits } });
    const x = BigInt.asIntN(Number(bits), v);
    return done(len, { v: long ? x : Number(x), ty: long ? 'long' : 'int', big: !fits });
  };
  if (m) return whole(m[1], /^0[xX]/.test(s) ? 16 : 2, !!m[2], m[0].length);
  m = s.match(/^(?:\d[\d_]*)?\.(?:\d[\d_]*)?(?:[eE][+-]?\d+)?[fFdD]?|^\d[\d_]*(?:[eE][+-]?\d+[fFdD]?|[fFdD])/);
  if (m && m[0] !== '.' && !/^\d[\d_]*\.[\p{L}_$]/u.test(s.replace(/^(\d[\d_]*\.)(?:[eE][+-]?\d|[fFdD](?![\p{L}\p{Nd}_$]))/u, '$10'))) {
    const t = m[0].replace(/_/g, ''),
      n = parseFloat(t),
      f = /[fF]$/.test(t),
      real = f ? Math.fround(n) : n;
    if (!Number.isFinite(real) || (real === 0 && /[1-9]/.test(t.split(/[eE]/)[0])))
      return done(m[0].length, { code: 'num-big', args: { n: t } });
    return done(m[0].length, { v: real, ty: f ? 'float' : 'double' });
  }
  m = s.match(/^\d[\d_]*/);
  const long = /^[lL]/.test(s.slice(m[0].length)),
    len = m[0].length + (long ? 1 : 0);
  if (m[0].length > 1 && m[0][0] === '0') {
    if (/[89]/.test(m[0])) return { code: 'num-bad', args: { n: m[0] }, e: i + len };
    return whole(m[0].slice(1), 8, long, len);
  }
  return whole(m[0], 10, long, len);
}
