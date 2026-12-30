/* Scratch runner, step 1: values. Scratch turns texts, numbers and yes / no into each other all the time. */
function srNumber(v) {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isNaN(n) ? 0 : n;
}

function srBool(v) {
  if (typeof v === 'string') return !(v === '' || v === '0' || v.toLowerCase() === 'false');
  return Boolean(v);
}

const srBlank = v => v === null || (typeof v === 'string' && v.trim() === '');

/* < 0, 0, > 0: as numbers when both are numbers, otherwise as texts without upper and lower case */
function srCompare(a, b) {
  const x = srBlank(a) ? NaN : Number(a),
    y = srBlank(b) ? NaN : Number(b);
  if (Number.isNaN(x) || Number.isNaN(y)) {
    const s = String(a).toLowerCase(),
      t = String(b).toLowerCase();
    return s < t ? -1 : s > t ? 1 : 0;
  }
  return x === y ? 0 : x - y;
}

const srWhole = v => (typeof v === 'number' ? Number.isNaN(v) || v === Math.trunc(v) : typeof v === 'boolean' || !String(v).includes('.'));

/* n stays between min and max by starting again at the other end */
function srWrap(n, min, max) {
  const range = max - min + 1;
  return n - Math.floor((n - min) / range) * range;
}

const srRound = n => (Math.abs(n - Math.round(n)) < 1e-9 ? Math.round(n) : n);

const srRad = deg => (deg * Math.PI) / 180;

/* place in a list: number, 'last', 'random', 'all' → 1 … length, 'all' or 0 (nowhere) */
function srPlace(v, length, random, all = false) {
  if (v === 'all') return all ? 'all' : 0;
  if (v === 'last') return length;
  if (v === 'random' || v === 'any') return length ? 1 + Math.floor(random() * length) : 0;
  const i = Math.floor(srNumber(v));
  return i < 1 || i > length ? 0 : i;
}

function srColor(v) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(v));
  if (m) {
    const h = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1];
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  }
  if (String(v).startsWith('#')) return [0, 0, 0];
  const n = srNumber(v);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const SR_MATH = {
  abs: Math.abs,
  floor: Math.floor,
  ceiling: Math.ceil,
  sqrt: Math.sqrt,
  sin: n => parseFloat(Math.sin(srRad(n)).toFixed(10)),
  cos: n => parseFloat(Math.cos(srRad(n)).toFixed(10)),
  tan: n => {
    const a = n % 360;
    if (a === -270 || a === 90) return Infinity;
    if (a === -90 || a === 270) return -Infinity;
    return parseFloat(Math.tan(srRad(a)).toFixed(10));
  },
  asin: n => (Math.asin(n) * 180) / Math.PI,
  acos: n => (Math.acos(n) * 180) / Math.PI,
  atan: n => (Math.atan(n) * 180) / Math.PI,
  ln: Math.log,
  log: n => Math.log(n) / Math.LN10,
  'e ^': Math.exp,
  '10 ^': n => Math.pow(10, n),
};

/* the same numbers in the same order every time: a check gives the same result tomorrow */
function srRandom(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
