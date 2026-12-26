/* Version, small helpers for the page, lists, numbers and texts */
const APP_VERSION = '10.25.0';
const APP_NAME = 'School Planner';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

const esc = (s = '') =>
  String(s ?? '').replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c]);

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const round1 = n => Math.round(n * 10) / 10;
const sum = arr => arr.reduce((a, b) => a + (+b || 0), 0);

const by =
  (k, dir = 1) =>
  (a, b) =>
    (typeof k === 'function' ? k(a) : a[k]) > (typeof k === 'function' ? k(b) : b[k])
      ? dir
      : (typeof k === 'function' ? k(a) : a[k]) < (typeof k === 'function' ? k(b) : b[k])
        ? -dir
        : 0;

const debounce = (fn, ms) => {
  let tm;
  return (...a) => {
    clearTimeout(tm);
    tm = setTimeout(() => fn(...a), ms);
  };
};

const deepClone = o => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));

const initials = n =>
  String(n || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(p => p[0])
    .join('')
    .toUpperCase();

const hashColor = s => {
  let h = 0;
  for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const hue = h % 360;
  return `hsl(${hue} 45% ${hue > 20 && hue < 205 ? 32 : 45}%)`; // white letters stand on it: yellow and green have to be darker
};

const formatBytes = n => {
  if (n < 1024) return n + ' B';
  const [v, unit] = n < 1048576 ? [n / 1024, 'KB'] : n < 1073741824 ? [n / 1048576, 'MB'] : [n / 1073741824, 'GB'];
  return `${ptsText(Math.round(v * 10) / 10)} ${unit}`;
};
const plural = (n, one, many) => `${n} ${n === 1 ? t(one) : t(many)}`;
