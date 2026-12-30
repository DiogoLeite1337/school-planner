/* Comments on a line or a part of it.

   Comments in the code of a review.
   For a whole line: st.comments[path][line] = text. For a part of a line, like with a red pen:
   st.marks[path] = [{ id, n, a, b, s, note }] — line, from and to column in the student's file, the marked text, the comment (may be empty). */
const crOrig = file => (file._o ||= file.text.replace(/\r\n?/g, '\n').split('\n'));

/* everything said about a file, in reading order */
function crEntries(st, path) {
  return [...Object.entries(st.comments?.[path] || {}).map(([n, note]) => ({ n: +n, note })), ...(st.marks?.[path] || [])].sort(
    (x, y) => x.n - y.n || (x.a ?? -1) - (y.a ?? -1),
  );
}

const crShort = (s, n = 40) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const crEntryText = e => (e.s ? `“${crShort(e.s)}”${e.note ? ': ' + e.note : ''}` : e.note);

/* where a mark is in the line as it is shown now (tabs widened, comments taken out …); null = not to be seen */
function markSpan(text, m, orig) {
  const wide = orig.includes('\t') && !text.includes('\t');
  const ex = s => (wide ? s.replace(/\t/g, '    ') : s);
  const s = ex(m.s),
    c = ex(orig.slice(0, m.a)).length;
  if (text.startsWith(s, c)) return [c, c + s.length];
  let best = -1;
  for (let i = text.indexOf(s); i >= 0; i = text.indexOf(s, i + 1)) if (best < 0 || Math.abs(i - c) < Math.abs(best - c)) best = i;
  return best < 0 ? null : [best, best + s.length];
}

/* cut the coloured pieces of a line at the marks; marked pieces carry m = id */
function markRuns(runs, spans) {
  if (!spans.length) return runs;
  const cuts = [...new Set(spans.flatMap(x => [x.a, x.b]))].sort((a, b) => a - b);
  const out = [];
  let p = 0;
  for (const r of runs) {
    let s = r.s;
    const end = p + s.length;
    for (const c of cuts)
      if (c > p && c < end) {
        out.push({ ...r, s: s.slice(0, c - p), p });
        s = s.slice(c - p);
        p = c;
      }
    out.push({ ...r, s, p });
    p = end;
  }
  return out.map(({ p: q, ...r }) => {
    const m = spans.find(x => q >= x.a && q < x.b);
    return m ? { ...r, m: m.id } : r;
  });
}

/* a line of the student's file with its marks */
function markedLine(file, l, ents) {
  const ms = ents.filter(e => e.s && e.n === l.n);
  if (!ms.length) return l;
  const orig = crOrig(file)[l.n - 1] || '';
  return {
    ...l,
    runs: markRuns(
      l.runs,
      ms
        .map(m => {
          const x = markSpan(l.text, m, orig);
          return x && { a: x[0], b: x[1], id: m.id };
        })
        .filter(Boolean),
    ),
  };
}
