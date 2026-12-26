/* Barème out of a test: LaTeX, Markdown, Word.

   Barème from a test file — points per question / sub-question / criterion, read from:
   · LaTeX tests (exam class + classroom.sty): \exercice{Title}[n], \part[n], \question[n], \titledquestion{T}[n]
   · LaTeX barèmes: \exo{Title}, \critere{a}{text}{n}, general rules \regle{text}
   · the Markdown sources of the Word tests and barèmes: “## Title [n]”, “a) [4] task”, “+ [2] criterion”
   · Word files (.docx): “Question 1 : Title (14 points)”, “a) … ____ / 4”, barème tables (part | criterion | points)
   · tables and lists in any layout, from Excel, Word, PDF or pasted: bareme-tables.js
   · anything else with lines like “Exercice 2 (6 points)” / “Aufgabe 3 … 4 P.”
   Result: { questions: [{ no, title, points, parts: [{ letter, text, points, criteria: [{ text, points }] }] }], rules: [general rules] } */
const BI_NUM = s => {
  const n = parseFloat(String(s).replace(',', '.'));
  return isFinite(n) ? Math.round(n * 100) / 100 : 0;
};

const BI_PTS = String.raw`(\d+(?:[.,]\d{1,2})?)`;

const BI_ESC = { $: '\ue000', '%': '\ue001', '&': '\ue002', '#': '\ue003', _: '\ue004' };

/* {{values}} of a template stay as they are (domain/template-values.js) */
const biClean = s => {
  const keep = [];
  return biPlain(String(s || '').replace(/\{\{[^{}]*\}\}/g, m => `\ue010${keep.push(m) - 1}\ue011`)).replace(
    /\ue010(\d+)\ue011/g,
    (_, i) => keep[i],
  );
};

const biPlain = s =>
  s
    .replace(/\\([$%&#_])/g, (_, c) => BI_ESC[c]) // \$ is a dollar sign, not the start of a formula
    .replace(/\\(?:formule|code|verb|lstinline)\s*([|!+])([\s\S]*?)\1/g, '$2')
    .replace(/\\(?:trad|footnote)\s*\{[^{}]*\}/g, '')
    .replace(/\\(?:textbf|textit|emph|texttt|fichier|touche|chemin|underline|mbox|text)\s*\{([^{}]*)\}/g, '$1')
    .replace(/\$([^$]*)\$/g, '$1')
    .replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?/g, ' ')
    .replace(/[{}~]/g, ' ')
    .replace(/\\\\/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\{(?:de|fr|en):[^}]*\}/g, '')
    .replace(/\*\*|__/g, '')
    .replace(/_{2,}\s*\/\s*\d+([.,]\d+)?\s*$/, '')
    .replace(/[\ue000-\ue004]/g, c => '$%&#_'[c.charCodeAt(0) - 0xe000])
    .replace(/\s+/g, ' ')
    .trim();

/* the same for files that are no LaTeX: “=B4*$C$1”, “if (x) { … }” and “~” stay as they are written */
const biTidy = s =>
  String(s ?? '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\{(?:de|fr|en):[^}]*\}/g, '')
    .replace(/\*\*/g, '')
    .replace(/[_…]{2,}\s*\/\s*\d+([.,]\d+)?\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();

const biShort = (s, n = 60) => {
  const x = biTidy(s);
  return x.length > n
    ? x
        .slice(0, n - 1)
        .replace(/\{\{[^}]*$/, '')
        .replace(/\s+\S*$/, '') + '…'
    : x;
};

/* ---------- LaTeX ---------- */
function biParseTex(src) {
  const text = String(src)
    .split('\n')
    .map(l => l.replace(/(^|[^\\])%.*$/, '$1'))
    .join('\n')
    .replace(/\\begin\{(solution|solutionorlines|solutionordottedlines|solutionorbox)\}[\s\S]*?\\end\{\1\}/g, ' ');
  const qs = [];
  let q = null,
    p = null;
  const arg = (s, i, open, close) => {
    // balanced {…} or […] starting at s[i] (after spaces) → [content, next index] or null
    let j = i;
    while (/\s/.test(s[j] || '')) j++;
    if (s[j] !== open) return null;
    let depth = 0;
    for (let k = j; k < s.length; k++) {
      if (s[k] === '\\') {
        k++;
        continue;
      }
      if (s[k] === open) depth++;
      else if (s[k] === close && --depth === 0) return [s.slice(j + 1, k), k + 1];
    }
    return null;
  };
  const rules = [];
  for (const m of text.matchAll(/\\regle\b/g)) {
    const a = arg(text, m.index + m[0].length, '{', '}');
    if (a) rules.push(a[0]);
  }
  const rx = /\\(exercice|exo|question|titledquestion|part|subpart|critere)\b/g;
  let m;
  const newQ = (title, pts) => {
    q = { no: qs.length + 1, title: biClean(title), points: pts, parts: [] };
    qs.push(q);
    p = null;
  };
  const positions = [];
  while ((m = rx.exec(text))) {
    const cmd = m[1];
    let i = rx.lastIndex,
      a,
      b,
      c;
    if (cmd === 'exercice') {
      a = arg(text, i, '{', '}');
      if (a) i = a[1];
      b = arg(text, i, '[', ']');
      if (b) i = b[1];
      newQ(a ? a[0] : '', b ? BI_NUM(b[0]) : 0);
    } else if (cmd === 'exo') {
      a = arg(text, i, '{', '}');
      if (a) i = a[1];
      newQ(a ? a[0] : '', 0);
    } else if (cmd === 'question') {
      b = arg(text, i, '[', ']');
      if (b) i = b[1];
      newQ('', b ? BI_NUM(b[0]) : 0);
    } else if (cmd === 'titledquestion') {
      a = arg(text, i, '{', '}');
      if (a) i = a[1];
      b = arg(text, i, '[', ']');
      if (b) i = b[1];
      newQ(a ? a[0] : '', b ? BI_NUM(b[0]) : 0);
    } else if (cmd === 'part' || cmd === 'subpart') {
      if (!q) newQ('', 0);
      b = arg(text, i, '[', ']');
      if (b) i = b[1];
      p = { letter: String.fromCharCode(97 + q.parts.length), text: '', points: b ? BI_NUM(b[0]) : 0, criteria: [] };
      q.parts.push(p);
      positions.push([p, i]);
    } else if (cmd === 'critere') {
      a = arg(text, i, '{', '}');
      if (a) i = a[1];
      b = a && arg(text, i, '{', '}');
      if (b) i = b[1];
      c = b && arg(text, i, '{', '}');
      if (c) i = c[1];
      if (!c) continue;
      if (!q) newQ('', 0);
      const letter = biClean(a[0]).replace(/[)\s]/g, '');
      if (letter || !p) {
        p = { letter: letter || String.fromCharCode(97 + q.parts.length), text: '', points: 0, criteria: [] };
        q.parts.push(p);
      }
      p.criteria.push({ text: biClean(b[0]), points: BI_NUM(c[0]) });
    }
    rx.lastIndex = i;
  }
  /* the text of a sub-question: what follows \part[n] up to the next command or blank line */
  qs.forEach(q =>
    q.parts.forEach(pp => {
      if (!pp.points && pp.criteria.length) pp.points = pp.criteria.reduce((a, c) => a + c.points, 0);
    }),
  ); // barème: a sub-question = the sum of its lines
  positions.forEach(([pp, i]) => {
    const rest = text.slice(i, i + 600).split(/\\(?:part|subpart|exercice|question|titledquestion|end\{parts\})\b|\n\s*\n/)[0];
    pp.text = biShort(biClean(rest), 70);
  });
  return biFinish(qs, rules);
}

/* ---------- Markdown sources of the Word documents ---------- */
function biParseMd(src) {
  const lines = String(src).replace(/\r\n?/g, '\n').split('\n');
  const qs = [];
  let q = null,
    p = null,
    inCorr = false,
    inRules = false,
    front = false;
  const rules = [];
  lines.forEach((raw, n) => {
    const line = raw.trim();
    if (n === 0 && line === '---') {
      front = true;
      return;
    }
    if (front) {
      if (line === '---') front = false;
      return;
    }
    if (/^:::\s*corrige/i.test(line)) {
      inCorr = true;
      return;
    }
    if (inCorr) {
      if (/^:::\s*$/.test(line)) inCorr = false;
      return;
    }
    if (/^:::/.test(line)) {
      inRules = /^:::\s*(regles|règles|regeln)/i.test(line);
      return;
    }
    if (inRules) {
      if (line) rules.push(line.replace(/^[-*]\s+/, ''));
      return;
    }
    let m = line.match(new RegExp(String.raw`^#{2,3}\s+(.+?)(?:\s*\[\s*${BI_PTS}\s*\])?\s*$`));
    if (m) {
      q = { no: qs.length + 1, title: biTidy(m[1]), points: m[2] ? BI_NUM(m[2]) : 0, parts: [] };
      qs.push(q);
      p = null;
      return;
    }
    m = line.match(new RegExp(String.raw`^([a-z])\)\s*\[\s*${BI_PTS}\s*\]\s*(.*)$`));
    if (m && q) {
      p = { letter: m[1], text: biShort(m[3], 70), points: BI_NUM(m[2]), criteria: [{ text: biTidy(m[3]), points: BI_NUM(m[2]) }] };
      q.parts.push(p);
      return;
    }
    m = line.match(new RegExp(String.raw`^\+\s*\[\s*${BI_PTS}\s*\]\s*(.*)$`));
    if (m && p) {
      p.criteria.push({ text: biTidy(m[2]), points: BI_NUM(m[1]) });
      p.points = 0;
      return;
    }
  });
  /* a barème (“+ [n]” lines): the points of a sub-question are the sum of its criteria */
  qs.forEach(q =>
    q.parts.forEach(p => {
      if (!p.points) p.points = p.criteria.reduce((a, c) => a + c.points, 0);
      if (p.criteria.length === 1 && p.criteria[0].text === biTidy(p.text)) p.criteria = [];
    }),
  );
  return biFinish(qs, rules);
}

/* ---------- Word (.docx) and plain text: line by line, tables row by row ---------- */
const BI_QRX = new RegExp(
  String.raw`^(?:Question|Frage|Exercice|Aufgabe|Exercise|Übung|Teil|Partie)\s*(\d+)\s*[:.–—-]?\s*(.*?)\s*(?:[(\[]?\s*${BI_PTS}\s*(?:points?|pts?\.?|Punkte|Pkt\.?|P\.?)\s*[)\]]?)?\s*$`,
  'i',
);

/* the heading above the general rules; the columns of a barème in Excel */
const BI_RULES = /^(r[èe]gles( g[ée]n[ée]rales)?|(allgemeine )?regeln|(general )?rules)\s*:?$/i;
const BI_CRIT = /^(crit[èe]res?|kriteri(um|en)|criteri(on|a)|description|beschreibung|t[âa]che|aufgabenteil)$/i;

const BI_PRX = new RegExp(
  String.raw`^([a-z])\)\s*(.*?)\s*(?:_{2,}\s*)?(?:/\s*${BI_PTS}|[(\[]\s*${BI_PTS}\s*(?:points?|pts?\.?|Punkte|P\.?)?\s*[)\]])\s*$`,
  'i',
);

function biParseLines(rows) {
  // rows: arrays of cell texts (a paragraph = one cell)
  const qs = [],
    rules = [];
  let q = null,
    p = null,
    inRules = false;
  for (const cells0 of rows) {
    const cells = cells0.map(c =>
      String(c || '')
        .replace(/\s+/g, ' ')
        .trim(),
    );
    const all = cells.filter(Boolean).join(' ');
    if (!all || biTotal(all)) continue;
    if (BI_RULES.test(all)) {
      inRules = true;
      continue;
    }
    let m = all.match(BI_QRX);
    if (inRules && cells.some(c => BI_CRIT.test(c))) {
      inRules = false; // the head of the table with the criteria
      continue;
    }
    if (inRules && !m) {
      rules.push(all.replace(/^[-•–]\s*/, ''));
      continue;
    }
    inRules = false;
    if (m && !/^[a-z]\)/i.test(cells[0] || '')) {
      q = {
        no: +m[1] || qs.length + 1,
        title: biTidy(m[2]).replace(/\s*\d+([.,]\d+)?$/, ''),
        points: m[3]
          ? BI_NUM(m[3])
          : cells.length > 1 && /^\d+([.,]\d+)?$/.test(cells[cells.length - 1])
            ? BI_NUM(cells[cells.length - 1])
            : 0,
        parts: [],
      };
      qs.push(q);
      p = null;
      continue;
    }
    if (cells.length >= 2 && /^\d+([.,]\d+)?$/.test(cells[cells.length - 1]) && q) {
      // barème table row: part | criterion | points
      const pts = BI_NUM(cells[cells.length - 1]);
      const first = cells[0].replace(/\)$/, '');
      const crit = cells.slice(/^[a-z]$/i.test(first) || !first ? 1 : 0, -1).join(' ');
      if (/^[a-z]$/i.test(first) || !p) {
        p = {
          letter: /^[a-z]$/i.test(first) ? first.toLowerCase() : String.fromCharCode(97 + q.parts.length),
          text: '',
          points: 0,
          criteria: [],
        };
        q.parts.push(p);
      }
      p.criteria.push({ text: biTidy(crit), points: pts });
      p.points += pts;
      continue;
    }
    m = all.match(BI_PRX);
    if (m) {
      if (!q) {
        q = { no: qs.length + 1, title: '', points: 0, parts: [] };
        qs.push(q);
      }
      p = { letter: m[1].toLowerCase(), text: biShort(m[2], 70), points: BI_NUM(m[3] || m[4]), criteria: [] };
      q.parts.push(p);
    }
  }
  return biFinish(qs, rules);
}

/* the text of a table cell, a line for every paragraph and line break */
const cellLines = td => {
  td.querySelectorAll('br').forEach(b => b.replaceWith('\n'));
  td.querySelectorAll('p, li').forEach(p => p.append('\n'));
  return td.textContent.replace(/\n+$/, '');
};

async function biDocxRows(file) {
  const mm = await loadLib('mammoth');
  const res = await mm.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
  const doc = new DOMParser().parseFromString(res.value, 'text/html');
  const rows = [];
  const walk = el => {
    for (const n of el.children) {
      if (n.tagName === 'TABLE') n.querySelectorAll('tr').forEach(tr => rows.push([...tr.children].map(cellLines)));
      else if (/^(P|H\d|LI)$/.test(n.tagName)) rows.push([n.textContent]);
      else walk(n);
    }
  };
  walk(doc.body);
  return rows;
}
