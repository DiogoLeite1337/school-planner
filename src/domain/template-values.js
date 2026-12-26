/* Values in a template: {{price=45,00}} is a field with its usual value, {{price}} the same value again,
   {{=price*3}} is worked out, so the correction key follows. {{class}}, {{date}} … come from the planner.
   {{=price*3|0,00}}: with two decimals. */
const TV_ANY = /\{\{\s*(?:=([^{}]+)|([\p{L}_][\p{L}\p{N}_.]*)\s*(?:=([^{}]*))?)\}\}/gu;

/* names the planner fills in by itself, in the languages of the class */
const TV_PLANNER = {
  classe: 'class', klasse: 'class', class: 'class',
  date: 'date', datum: 'date',
  titre: 'title', titel: 'title', title: 'title',
  points: 'points', punkte: 'points',
  enseignant: 'teacher', lehrer: 'teacher', teacher: 'teacher',
  ecole: 'school', école: 'school', schule: 'school', school: 'school',
  annee: 'year', année: 'year', schuljahr: 'year', year: 'year',
}; // prettier-ignore

/* the fields of some texts → [{ name, value }] in their order, and the mistakes in the formulas */
function tvFields(texts) {
  const out = new Map();
  for (const text of texts)
    for (const [, formula, name, value] of String(text).matchAll(TV_ANY)) {
      if (formula || TV_PLANNER[name.toLowerCase()]) continue;
      if (!out.has(name)) out.set(name, { name, value: '' });
      if (value != null && !out.get(name).value) out.get(name).value = value.trim();
    }
  return [...out.values()];
}

/* “1 234,50 €” → 1234.5, NaN when it is no number */
function tvNumber(v) {
  if (typeof v === 'number') return v;
  const s = String(v ?? '')
    .replace(/[\s\u00a0\u202f'’]/g, '')
    .replace(/(€|%|EUR|[a-zA-Z²³]{1,4})$/, '');
  if (!/^[-−+]?(\d+([.,]\d+)?|\d{1,3}([.,]\d{3})+[.,]\d+)$/.test(s)) return NaN;
  const i = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  return +(i < 0 ? s : s.slice(0, i).replace(/[.,]/g, '') + '.' + s.slice(i + 1)).replace('−', '-');
}

/* ---------- formulas ---------- */
const TV_FN = {
  round: (x, n = 0) => Math.round((x + Number.EPSILON * Math.sign(x)) * 10 ** n) / 10 ** n,
  int: x => Math.floor(x),
  abs: Math.abs,
  sqrt: Math.sqrt,
  min: Math.min,
  max: Math.max,
  sum: (...a) => a.reduce((x, y) => x + y, 0),
  mean: (...a) => a.reduce((x, y) => x + y, 0) / a.length,
  mod: (a, b) => a - b * Math.floor(a / b),
  count: (...a) => a.filter(x => x === true || (typeof x !== 'boolean' && x !== '')).length,
  len: x => String(x).length,
  /* serie(2;10;3) → 2 5 8; with "\n" at the end one below the other */
  serie(a, z, step = 1, sep = ' ') {
    const out = [];
    for (let x = a; step > 0 ? x <= z + 1e-9 : step < 0 && x >= z - 1e-9; x += step)
      if (out.push(tvText(TV_FN.round(x, 6), { comma: false })) > 200) break;
    return out.join(sep.replace(/\\n/g, '\n'));
  },
  if: (c, a, b = '') => (c ? a : b),
  and: (...a) => a.every(Boolean),
  or: (...a) => a.some(Boolean),
};
TV_FN.average = TV_FN.moyenne = TV_FN.mittelwert = TV_FN.mean;
TV_FN.somme = TV_FN.summe = TV_FN.sum;
TV_FN.arrondi = TV_FN.runden = TV_FN.round;
TV_FN.si = TV_FN.wenn = TV_FN.if;

/* a small calculator: numbers with a point, names, + − * / ^ % (rest), comparisons, "text", functions; arguments with ; or , */
function tvCalc(src, get) {
  const tokens = [...String(src).matchAll(/\s*(?:(\d+(?:\.\d+)?)|"([^"]*)"|([\p{L}_][\p{L}\p{N}_.]*)|(<=|>=|<>|!=|==|[-+*/^%()=<>;,&]|[−×÷])|(\S))/gu)];
  let i = 0;
  const fail = x => {
    throw new Error(t('“{x}” cannot be worked out.', { x: x || src }));
  };
  const op = () => ({ '−': '-', '×': '*', '÷': '/', '!=': '<>', '==': '=' })[tokens[i]?.[4]] || tokens[i]?.[4];
  const take = x => op() === x && (i++, true);
  const num = x => {
    const n = typeof x === 'boolean' ? +x : tvNumber(x);
    return Number.isNaN(n) ? fail(String(x)) : n;
  };
  function value() {
    const tk = tokens[i];
    if (!tk) return fail();
    if (take('-')) return -num(power());
    if (take('+')) return num(power());
    if (take('(')) {
      const v = compare();
      return take(')') ? v : fail();
    }
    i++;
    if (tk[1] != null) return +tk[1];
    if (tk[2] != null) return tk[2];
    if (tk[3] == null) return fail(tk[0]);
    if (!take('(')) return get(tk[3]) ?? fail(tk[3]);
    const fn = TV_FN[tk[3].toLowerCase()],
      args = [];
    if (!fn) return fail(tk[3]);
    while (!take(')')) {
      args.push(compare());
      if (!take(';') && !take(',') && op() !== ')') return fail();
    }
    if (fn === TV_FN.len) return fn(args[0]);
    if (fn === TV_FN.serie) return fn(num(args[0]), num(args[1]), args[2] == null ? 1 : num(args[2]), args[3]);
    return fn === TV_FN.if || fn === TV_FN.and || fn === TV_FN.or || fn === TV_FN.count
      ? fn(...args.map(x => (typeof x === 'string' && !Number.isNaN(tvNumber(x)) ? tvNumber(x) : x)))
      : fn(...args.map(num));
  }
  function power() {
    const a = value();
    return take('^') ? num(a) ** num(power()) : a;
  }
  function product() {
    let a = power();
    for (;;) {
      if (take('*')) a = num(a) * num(power());
      else if (take('/')) a = num(a) / num(power());
      else if (take('%')) a = TV_FN.mod(num(a), num(power()));
      else return a;
    }
  }
  function plus() {
    let a = product();
    for (;;) {
      if (take('+')) a = num(a) + num(product());
      else if (take('-')) a = num(a) - num(product());
      else if (take('&')) a = String(a) + String(product());
      else return a;
    }
  }
  function compare() {
    const a = plus();
    const how = ['<=', '>=', '<>', '=', '<', '>'].find(take);
    if (!how) return a;
    const b = plus(),
      x = tvNumber(a),
      y = tvNumber(b),
      d = Number.isNaN(x) || Number.isNaN(y) ? String(a).localeCompare(String(b)) : Math.abs(x - y) < 1e-9 ? 0 : x - y;
    return { '<=': d <= 0, '>=': d >= 0, '<>': d !== 0, '=': d === 0, '<': d < 0, '>': d > 0 }[how];
  }
  const v = compare();
  return i < tokens.length ? fail() : v;
} // prettier-ignore

/* a result as text: at most two decimals, or as many as the pattern (0,00) says */
function tvText(v, { pattern = '', comma = true } = {}) {
  if (typeof v === 'boolean') return comma ? (v ? 'VRAI' : 'FAUX') : String(v);
  if (typeof v !== 'number') return String(v);
  const p = pattern.trim().match(/^(0|#)(?:([.,])(0+))?$/);
  const s = p ? TV_FN.round(v, p[3]?.length || 0).toFixed(p[3]?.length || 0) : String(TV_FN.round(v, 2));
  return p?.[2] ? s.replace('.', p[2]) : comma ? s.replace('.', ',') : s;
}

/* LaTeX has signs with a meaning; inside \code|…| they are plain */
function tvTex(value, before) {
  const line = before.slice(before.lastIndexOf('\n') + 1),
    code = line.match(/\\(?:formule|code|verb|lstinline)\|(?:[^|]*)$/);
  return code ? value : value.replace(/(^|[^\\])([%&#_$])/g, '$1\\$2');
}

/* the changes of one text: values = { name: text }, planner = { class, date … }; how = { code, tex } of the part.
   → { text, changes, wrong } */
function tvFill(text, values, planner, how = {}) {
  const changes = [],
    wrong = [];
  const field = name => {
    const p = TV_PLANNER[name.toLowerCase()];
    return values[name] ?? (p ? (planner[p] ?? '') : undefined);
  };
  for (const m of String(text).matchAll(TV_ANY)) {
    const [all, formula, name] = m;
    let v;
    if (formula) {
      const [, f, pattern = ''] = formula.match(/^(.*?)(?:\|([^|]*))?$/s);
      try {
        v = tvText(tvCalc(f, field), { pattern, comma: !how.code });
      } catch (e) {
        wrong.push(errMsg(e));
        continue;
      }
    } else v = field(name);
    if (v == null) continue;
    if (how.code && !formula && /^[-−]?\d+,\d+$/.test(v)) v = v.replace(',', '.').replace('−', '-'); // 4,5 in a program
    if (how.only) v = JSON.stringify(String(v)).slice(1, -1);
    if (how.tex) v = tvTex(String(v), text.slice(0, m.index));
    changes.push({ at: m.index, len: all.length, text: String(v) });
  }
  return { text: applyChanges(text, changes), changes, wrong };
}

const applyChanges = (text, changes) =>
  changes
    .slice()
    .sort((a, b) => b.at - a.at)
    .reduce((s, c) => s.slice(0, c.at) + c.text + s.slice(c.at + c.len), text);

/* ---------- find and replace ---------- */
/* “45” is not found in 145, 45,5 or 4.45; “Lea” not in Leander */
function tvFind(text, what) {
  const out = [],
    word = /[\p{L}\p{N}]/u;
  if (!what) return out;
  for (let i = text.indexOf(what); i >= 0; i = text.indexOf(what, i + what.length)) {
    const a = text[i - 1] || '',
      z = text[i + what.length] || '',
      first = what[0],
      last = what[what.length - 1];
    if (word.test(first) && word.test(a)) continue;
    if (word.test(last) && word.test(z)) continue;
    if (/\d/.test(first) && /[.,]/.test(a) && /\d/.test(text[i - 2] || '')) continue;
    if (/\d/.test(last) && /[.,]/.test(z) && /\d/.test(text[i + what.length + 1] || '')) continue;
    out.push(i);
  }
  return out;
}

/* a cell with the number 45.5 is meant by “45,50 €” too */
const tvSameNumber = (part, what) => part.num && Math.abs(tvNumber(part.text) - tvNumber(what)) < 1e-9;

/* pairs = [{ from, to }] → changes of one part; the first pair that fits a place wins */
function tvReplace(part, pairs) {
  const changes = [];
  if (part.only) return changes;
  for (const { from, to } of pairs) {
    if (!from || from === to) continue;
    if (part.num) {
      if (tvSameNumber(part, from) && !changes.length)
        changes.push({ at: 0, len: part.text.length, text: Number.isNaN(tvNumber(to)) ? to : String(tvNumber(to)) });
      continue;
    }
    for (const at of tvFind(part.text, from))
      if (!changes.some(c => at < c.at + c.len && c.at < at + from.length)) changes.push({ at, len: from.length, text: to });
  }
  return changes;
}

/* the numbers of a paper that somebody may want to change: 45,00 € · 15 · 12.03.2027; not the points and not the numbering */
function tvNumbers(parts) {
  const seen = new Map();
  parts.forEach(p => {
    if (p.only) return;
    if (/^\s*\\(documentclass|usepackage|begin|end|vspace|hspace|setlength|includegraphics|newcommand)\b/.test(p.text)) return;
    const text = p.text.replace(TV_ANY, ' ');
    for (const m of text.matchAll(/\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d+(?:[\s\u00a0\u202f]\d{3})*(?:[.,]\d+)?/g)) {
      const a = text.slice(0, m.index),
        z = text.slice(m.index + m[0].length);
      if (/[\p{L}_$\\\[/{]$/u.test(a) || /^\s*(points?|pts?|punkte?|pkt|\/\s*\d|\\linefill|cm\b|mm\b)/i.test(z) || /^[\p{L}_\]]/u.test(z)) continue; // prettier-ignore
      if (/^\s*$/.test(a) && /^\s*[.):]/.test(z)) continue; // 1) or 1.
      if (/(question|frage|exercice|aufgabe|exercise|partie|teil|page|seite|n°|nr\.?|\/)\s*$/i.test(a)) continue;
      const unit = z.match(/^[\s\u00a0\u202f]?(€|%|km|kg|°C?|m²)(?![\p{L}])/u)?.[0] || '';
      const what = m[0] + (p.num ? '' : unit);
      const x = seen.get(what) || { what, n: 0, near: '' };
      x.n++;
      x.near ||= (p.where && !a.trim() && !z.trim() ? p.where : (a.slice(-28) + what + z.slice(unit.length, 28)).replace(/\s+/g, ' ').trim());
      seen.set(what, x);
    }
  });
  return [...seen.values()];
} // prettier-ignore
