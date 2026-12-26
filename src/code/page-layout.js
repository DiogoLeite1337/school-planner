/* Printed code: lines and pages */
const CP_DEF = {
  fontSize: 12,
  lineHeight: 1.5,
  theme: 'atom-one-light',
  font: 'source-code-pro',
  project: true,
  file: true,
  path: false,
  pages: true,
  nums: true,
  pad: 1,
  single: true,
  notes: true,
};

const MM = 96 / 25.4,
  CP_W = 210 * MM,
  CP_H = 297 * MM;

/* cut pieces into rows of at most `cols` characters, at a space when there is one */
function wrapRuns(runs, cols) {
  const rows = [];
  let row = [],
    len = 0;
  const all = runs.map(r => r.s).join('');
  if (all.length <= cols) return [runs];
  const cuts = [];
  let p = 0;
  while (all.length - p > cols) {
    let q = all.lastIndexOf(' ', p + cols);
    const lead = all.slice(p).search(/\S/);
    if (q <= p + Math.max(0, lead)) q = p + cols;
    else q++;
    cuts.push(q);
    p = q;
  }
  let pos = 0;
  for (const r of runs) {
    let s = r.s;
    while (cuts.length && pos + s.length >= cuts[0]) {
      const k = cuts[0] - pos;
      if (k) row.push({ ...r, s: s.slice(0, k) });
      rows.push(row);
      row = [];
      pos += k;
      s = s.slice(k);
      cuts.shift();
    }
    if (s) row.push({ ...r, s });
    pos += s.length;
  }
  void len;
  if (row.length) rows.push(row);
  return rows;
}

const wrapText = (s, cols) =>
  String(s)
    .split('\n')
    .flatMap(l => wrapRuns([{ s: l, k: '' }], cols))
    .map(r => r.map(x => x.s).join(''));

/* file: { lines: [{ n, runs }], maxN, notes: { n: text }, left, right, box: { points, remark } | null } → pages: arrays of drawing steps */
function cpLayout(file, o, font) {
  const fs = o.fontSize,
    cell = (fs * font[400].adv) / font[400].upm,
    lh = fs * o.lineHeight;
  const met = (size, h) => {
    const a = (font[400].asc / font[400].upm) * size,
      d = (-font[400].desc / font[400].upm) * size;
    return (h - a - d) / 2 + a;
  };
  const mx = 14 * MM,
    head = o.project || o.file,
    top = (head ? 25 : 18) * MM - 1.8,
    edge = 7 * MM + 19.5,
    bottom = CP_H - (o.pages ? 25 : 18) * MM;
  const x0 = mx + fs,
    wAll = CP_W - 2 * mx - 2 * fs;
  const numW = o.nums ? String(file.maxN).length * cell + 12 : 0;
  const cols = Math.max(20, Math.floor((wAll - numW) / cell + 0.001));
  const pages = [];
  let ops, y;
  const newPage = () => {
    ops = [];
    pages.push(ops);
    y = top;
  };
  newPage();
  y += fs;
  const text = (x, yy, s, st = {}) => {
    s = fontText(font, s).trimEnd();
    const lead = s.length - s.trimStart().length;
    if (s)
      ops.push({
        t: 'text',
        x: x + lead * (((st.size || fs) * font[400].adv) / font[400].upm + (st.ls || 0)),
        y: yy,
        s: s.slice(lead),
        size: fs,
        c: '#000000',
        ...st,
      });
  };
  const block = (rows, st) => {
    // framed lines: a remark or a comment
    const size = Math.max(8, fs - 1),
      h = size * 1.45,
      pad = 5;
    let i = 0;
    while (i < rows.length) {
      let k = Math.floor((bottom - y - 2 * pad - 4) / h);
      if (k < Math.min(rows.length - i, 2)) {
        newPage();
        k = Math.floor((bottom - y - 2 * pad - 4) / h);
      }
      const part = rows.slice(i, i + Math.max(1, k));
      const H = part.length * h + 2 * pad;
      ops.push(
        { t: 'rect', x: st.x, y: y + 2, w: x0 + wAll - st.x, h: H, c: st.fill },
        { t: 'rect', x: st.x, y: y + 2, w: 3, h: H, c: st.bar },
      );
      part.forEach((r, j) => text(st.x + 11, y + 2 + pad + j * h + met(size, h), r, { size, c: st.c, b: st.bold && i + j === 0 }));
      y += H + 6;
      i += part.length;
    }
  };
  const noteCols = x => Math.floor((x0 + wAll - x - 18) / ((Math.max(8, fs - 1) * font[400].adv) / font[400].upm));
  if (file.box)
    block(
      [
        ...(file.box.points ? wrapText(file.box.points, noteCols(x0)) : []),
        ...(file.box.remark ? wrapText(file.box.remark, noteCols(x0)) : []),
      ],
      {
        x: x0,
        fill: '#f1f1f2',
        bar: '#18181b',
        c: '#18181b',
        bold: !!file.box.points,
      },
    );
  const notes = (Array.isArray(file.notes) ? [...file.notes] : Object.entries(file.notes || {}).map(([n, s]) => [+n, s])).sort(
    (a, b) => a[0] - b[0],
  );
  const note = ([n, s], away) =>
    block(wrapText((away ? `${t('Line {n}', { n })}: ` : '') + s, noteCols(x0 + numW)), {
      x: x0 + numW,
      fill: '#fff4e5',
      bar: '#c2410c',
      c: '#7c2d12',
    });
  file.lines.forEach((l, i) => {
    const rows = wrapRuns(
      l.runs.map(r => ({ ...r, s: fontText(font, r.s) })),
      cols,
    );
    const mine = [],
      next = file.lines[i + 1];
    while (notes.length && notes[0][0] < (next ? next.n : Infinity)) mine.push(notes.shift());
    if (y + rows.length * lh > bottom + 0.5 && rows.length * lh < bottom - top) newPage();
    rows.forEach((row, j) => {
      if (y + lh > bottom + 0.5) newPage();
      if (mine.some(m => m[0] === l.n)) ops.push({ t: 'rect', x: x0 - 4, y, w: wAll + 8, h: lh, c: '#fff9e8' });
      const by = y + met(fs, lh);
      if (o.nums && !j) {
        const s = String(l.n);
        text(x0 + numW - 12 - s.length * cell, by, s, { c: '#b2b2b2' });
      }
      let x = x0 + numW;
      row.forEach(r => {
        const st = codeStyle(o.theme, r.k);
        if (r.m)
          ops.push(
            { t: 'rect', x, y: y + 1, w: r.s.length * cell, h: lh - 2, c: '#ffe1dd' },
            { t: 'rect', x, y: y + lh - 2.4, w: r.s.length * cell, h: 1.4, c: '#d92d20' },
          );
        if (r.s.trim()) text(x, by, r.s, { c: st.c, b: st.b, i: st.i });
        x += r.s.length * cell;
      });
      y += lh;
    });
    mine.forEach(m => note(m, m[0] !== l.n)); // a comment on a hidden line goes under the line before it
  });
  notes.forEach(m => note(m, true));
  const hs = Math.max(8, fs - 1),
    hc = hs * (font[400].adv / font[400].upm - 0.05),
    hh = hs * o.lineHeight,
    hw = CP_W - 2 * mx,
    cut = (s, k) => (s.length > k ? s.slice(0, k - 1) + '…' : s);
  pages.forEach((pg, i) => {
    ops = pg;
    if (o.project) text(mx, edge + met(hs, hh), cut(file.left, Math.floor((hw / 3 - 6) / hc)), { size: hs, ls: -0.05 * hs });
    if (o.file) {
      const k = Math.floor(((hw * 2) / 3 - 6) / hc);
      (o.path ? wrapRuns([{ s: file.path, k: '' }], k).map(r => r.map(x => x.s).join('')) : [cut(file.right, k)])
        .slice(0, 3)
        .forEach((s, j) => text(CP_W - mx - s.length * hc, edge + j * hh + met(hs, hh), s, { size: hs, ls: -0.05 * hs }));
    }
    if (o.pages) {
      const s = t('Page {a} of {b}', { a: i + 1, b: pages.length });
      text(CP_W / 2 - (s.length * cell) / 2, CP_H - edge - lh + met(fs, lh), s);
    }
  });
  return pages;
}
