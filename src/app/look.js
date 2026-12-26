/* Theme, style, content size and width */
function currentTheme() {
  const th = S.settings.theme;
  return th === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : th;
}

/* the look is chosen per device (Material on the phone, glass on the laptop), like the content size. Without a choice: frosted glass. */
const STYLES = () => [
  { id: 'frost', label: t('Frosted glass'), hint: t('Clear glass in white and grey, no colours behind it.') },
  { id: 'glass', label: t('Colour glass'), hint: t('Glass over a soft colour background.') },
  { id: 'standard', label: t('Standard'), hint: t('Clear and simple.') },
  { id: 'material', label: t('Material'), hint: t('Like Android: round shapes, tones of your accent colour.') },
];

function uiStyle() {
  let v = '';
  try {
    v = localStorage.getItem('sp-style') || '';
  } catch {}
  return ['standard', 'glass', 'material'].includes(v) ? v : 'frost';
}

function setStyle(v) {
  try {
    localStorage.setItem('sp-style', v);
  } catch {}
  applyTheme();
  rerender();
}

/* a over b, both #rrggbb */
function mixHex(a, b, share) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const x = p(a),
    y = p(b);
  return (
    '#' +
    x
      .map((v, i) =>
        Math.round(v * share + y[i] * (1 - share))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

function applyTheme() {
  const d = document.documentElement,
    dark = currentTheme() === 'dark',
    style = uiStyle(),
    accent = S.settings.accent || '#0f766e';
  d.dataset.theme = currentTheme();
  d.dataset.style = style;
  if (style === 'glass' || style === 'frost') d.dataset.glass = style;
  else delete d.dataset.glass;
  d.toggleAttribute('data-hints', !!S.settings.pageHints);
  applyZoom();
  applyLayout();
  /* black as accent colour turns into light grey in dark mode: black buttons and dark grey text could hardly be seen */
  const invert = dark && /^#[0-9a-f]{6}$/i.test(accent) && [1, 3, 5].every(i => parseInt(accent.slice(i, i + 2), 16) < 64);
  d.toggleAttribute('data-mono', invert);
  d.style.setProperty('--accent', invert ? '#e4e4e7' : accent);
  if (invert) d.style.setProperty('--accent-fg', '#18181b');
  else d.style.removeProperty('--accent-fg');
  d.lang = S.settings.language || 'en';
  /* colour of the system bars = the page background of the look */
  const bgs = {
      standard: ['#f6f6f7', '#0c0c0e'],
      glass: ['#e9edf3', '#06070b'],
      frost: ['#eceef1', '#0d0e10'],
      material: /^#[0-9a-f]{6}$/i.test(accent)
        ? [mixHex(accent, '#fbfcfc', 0.06), mixHex(accent, '#101312', 0.06)]
        : ['#f4f8f7', '#101413'],
    }[style],
    bg = bgs[dark ? 1 : 0];
  const meta = $('meta[name=theme-color]');
  if (meta) meta.content = bg;
  try {
    localStorage.setItem('sp-start', JSON.stringify({ theme: S.settings.theme, bg: [bgs[0], bgs[1]] }));
  } catch {} // index.html starts in these colours
  syncSystemBars();
}

/* ---------- Content size (zoom) ----------
   The desktop app zooms the whole window natively (sharp, menus stay in place);
   the browser and Android use CSS zoom on the page. Ctrl + / Ctrl − / Ctrl 0 everywhere. */
const ZOOM_STEPS = [0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.5, 1.75, 2];

let _zoomApplied = null,
  _winW = 0; // _winW: width of the window at 100 %

/* per device (a phone and a big screen rarely want the same size), so it lives in localStorage, not in the synced data.
   Nothing chosen = automatic: a big window gets bigger text. (Until 10.17 “1” only meant “reset”; a chosen 100 % is “1.00”.) */
function zoomChoice() {
  let v = '';
  try {
    v = localStorage.getItem('sp-zoom') || '';
  } catch {}
  const z = v === '1' ? 0 : +v;
  return z >= 0.5 && z <= 3 ? z : 0;
}

function autoZoom() {
  const w = _winW || innerWidth;
  return TOUCH_ONLY || IS_ANDROID || w < 1700 ? 1 : w < 2200 ? 1.1 : w < 3000 ? 1.25 : 1.5;
}

function uiZoom() {
  return zoomChoice() || autoZoom();
}

function applyZoom() {
  const z = uiZoom();
  if (z === _zoomApplied) return;
  _zoomApplied = z;
  const root = document.documentElement,
    wv = IS_APP_DESKTOP && window.__TAURI__?.webview?.getCurrentWebview;
  const css = v => {
    root.style.zoom = v === 1 ? '' : String(v);
    root.style.setProperty('--zoom', v);
  };
  if (wv) {
    css(1);
    Promise.resolve()
      .then(() => wv().setZoom(z))
      .catch(() => css(z));
  } else css(z);
}

/* The app zooms natively, so innerWidth shrinks with the zoom: ask the window itself, otherwise the automatic size would chase its own result. */
async function measureWindow() {
  try {
    const w = window.__TAURI__.window.getCurrentWindow();
    const [s, f] = await Promise.all([w.innerSize(), w.scaleFactor()]);
    if (s.width > 0) return s.width / (f || 1);
  } catch {}
  return innerWidth * (IS_APP_DESKTOP ? _zoomApplied || 1 : 1);
}

async function fitWindow() {
  _winW = await measureWindow();
  applyZoom();
  applyLayout();
}

/* ---------- Width of the content ----------
   'fill' (standard) uses a wide window: more columns, taller calendar, remark next to the code. 'center' keeps the narrow column in the middle.
   CSS asks for html[data-wide] (two columns) and html[data-huge] (three); media queries do not know the zoom of the page. */
function uiLayout() {
  try {
    return localStorage.getItem('sp-layout') === 'center' ? 'center' : 'fill';
  } catch {
    return 'fill';
  }
}

function applyLayout() {
  const d = document.documentElement,
    fill = uiLayout() === 'fill' && !isMobile(),
    w = innerWidth / pageZoom();
  d.style.setProperty('--code-fs', codeSize() + 'px');
  d.dataset.layout = uiLayout();
  d.toggleAttribute('data-wide', fill && w >= 1500);
  d.toggleAttribute('data-huge', fill && w >= 1700);
}

/* size of program code (code review, file preview); per device as well */
function codeSize() {
  let v = 0;
  try {
    v = +localStorage.getItem('sp-code-fs') || 0;
  } catch {}
  return v >= 9 && v <= 28 ? v : isMobile() ? 12.5 : 14.5;
}

function codeStep(d) {
  const v = clamp(Math.round(codeSize() + d), 10, 26);
  try {
    localStorage.setItem('sp-code-fs', String(v));
  } catch {}
  applyLayout();
  toast(t('Code size: {n}', { n: v }), { id: 'codefs' });
}

A.codeFs = el => codeStep(+el.dataset.d);

function setLayout(v) {
  try {
    localStorage.setItem('sp-layout', v);
  } catch {}
  applyLayout();
  rerender();
}

/* height for one row of a grid (calendar, timetable) so that it fills the window; other = everything above and below the rows */
function rowFill(rows, other, min, max) {
  return document.documentElement.hasAttribute('data-wide')
    ? Math.round(clamp((innerHeight / pageZoom() - other) / Math.max(1, rows), min, max))
    : min;
}

function setZoom(z, quiet) {
  z = z ? Math.round(clamp(z, 0.5, 3) * 100) / 100 : 0;
  try {
    if (z) localStorage.setItem('sp-zoom', z.toFixed(2));
    else localStorage.removeItem('sp-zoom');
  } catch {}
  applyZoom();
  applyLayout();
  rerender();
  if (!quiet) {
    const n = Math.round(uiZoom() * 100) + ' %';
    toast(z ? t('Content size: {n}', { n }) : t('Content size: automatic ({n})', { n }), { id: 'zoom' });
  }
}

function zoomStep(dir) {
  const z = uiZoom();
  if (!dir) return setZoom(0);
  const next = dir > 0 ? ZOOM_STEPS.find(x => x > z + 0.001) : [...ZOOM_STEPS].reverse().find(x => x < z - 0.001);
  setZoom(next ?? z);
}

A.zoomIn = () => zoomStep(1);
A.zoomOut = () => zoomStep(-1);
A.zoomReset = () => zoomStep(0);

matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
  if (S.settings.theme === 'system') {
    applyTheme();
  }
});
