/* LaTeX preview: blocks, tables, questions; JSON as a tree */
function texEnvEnd(s, name, from) {
  // index of the matching \end{name}
  const open = `\\begin{${name}}`,
    close = `\\end{${name}}`;
  let depth = 1,
    i = from;
  while (i < s.length) {
    const a = s.indexOf(open, i),
      b = s.indexOf(close, i);
    if (b < 0) return -1;
    if (a >= 0 && a < b) {
      depth++;
      i = a + open.length;
    } else {
      depth--;
      if (!depth) return b;
      i = b + close.length;
    }
  }
  return -1;
}

function texTable(body, ctx) {
  const rows = body
    .replace(/\\(hline|toprule|midrule|bottomrule|endhead|endfirsthead|endfoot|endlastfoot)\b/g, '')
    .replace(/\\cline\{[^}]*\}/g, '')
    .replace(/\\rowcolor(\[[^\]]*\])?\{[^}]*\}/g, '')
    .split(/\\\\(?:\[[^\]]*\])?/)
    .map(r => r.trim())
    .filter(Boolean);
  const html = rows
    .map((r, ri) => {
      const cells = [];
      let depth = 0,
        cur = '';
      for (let k = 0; k < r.length; k++) {
        const ch = r[k];
        if (ch === '\\' && r[k + 1] === '&') {
          cur += '\\&';
          k++;
          continue;
        }
        if (ch === '{') depth++;
        if (ch === '}') depth--;
        if (ch === '&' && !depth) {
          cells.push(cur);
          cur = '';
        } else cur += ch;
      }
      cells.push(cur);
      const tag = ri === 0 && /\\textbf|\\bfseries/.test(r) ? 'th' : 'td';
      return `<tr>${cells
        .map(c => {
          let h = texInline(c.trim(), ctx);
          let span = 1;
          h = h.replace(/\u0002(\d+)\u0002/, (_, n) => {
            span = +n;
            return '';
          });
          return `<${tag}${span > 1 ? ` colspan="${span}"` : ''}>${h}</${tag}>`;
        })
        .join('')}</tr>`;
    })
    .join('');
  return `<div class="table-wrap"><table class="table compact tex-table">${html}</table></div>`;
}

function texBlocks(s, ctx) {
  let out = '',
    i = 0;
  const flush = txt => {
    txt.split(/\n\s*\n/).forEach(p => {
      if (p.trim()) {
        const h = texInline(p.trim(), ctx);
        out += /^<(h\d|div|hr)/.test(h) ? h : `<p>${h}</p>`;
      }
    });
  };
  while (i < s.length) {
    const b = s.indexOf('\\begin{', i);
    if (b < 0) {
      flush(s.slice(i));
      break;
    }
    flush(s.slice(i, b));
    const name = s.slice(b + 7, s.indexOf('}', b));
    const start = b + 8 + name.length;
    const end = texEnvEnd(s, name, start);
    const inner = s.slice(start, end < 0 ? s.length : end);
    i = end < 0 ? s.length : end + name.length + 6;
    const base = name.replace(/\*$/, '');
    let body = inner;
    const optArg = () => {
      const r = texReadArg(body, 0);
      if (r[0] != null && /^\s*[[{]/.test(body)) body = body.slice(r[1]);
      return r[0];
    };
    if (['itemize', 'enumerate', 'description', 'checkboxes', 'choices', 'oneparchoices'].includes(base)) {
      if (/^\s*\[/.test(body)) optArg();
      const items = body.split(/\\(?:item|choice|CorrectChoice)\b/).slice(1);
      const tag = base === 'enumerate' ? 'ol' : 'ul';
      out += `<${tag} class="${base === 'checkboxes' || base === 'choices' ? 'tex-choices' : ''}">${items
        .map(it => {
          let lab = '';
          if (/^\s*\[/.test(it)) {
            const [x, n] = texReadArg(it, 0);
            lab = x;
            it = it.slice(n);
          }
          return `<li>${lab ? `<strong>${texInline(lab, ctx)}</strong> ` : ''}${texBlocks(it, ctx).replace(/^<p>|<\/p>$/g, '')}</li>`;
        })
        .join('')}</${tag}>`;
    } else if (/^(tabular|tabularx|tabulary|longtable|tabu|array)$/.test(base)) {
      if (base === 'tabularx' || base === 'tabulary') optArg();
      if (/^\s*\[/.test(body)) optArg();
      optArg();
      out += texTable(body, ctx);
    } else if (/^(equation|align|gather|multline|eqnarray|displaymath|math)$/.test(base))
      out += texMath(
        base === 'math'
          ? body
          : `\\begin{${base === 'equation' || base === 'displaymath' ? 'aligned' : 'aligned'}}${body.replace(/\\label\{[^}]*\}/g, '')}\\end{aligned}`,
        base !== 'math',
      );
    else if (/^(verbatim|lstlisting|minted|Verbatim|alltt|comment)$/.test(base)) {
      if (base === 'comment') continue;
      let code = inner.replace(/^\s*\[[^\]]*\]/, '');
      if (base === 'minted') code = code.replace(/^\s*\{[^}]*\}/, '');
      out += `<pre class="tex-code"><code>${esc(code.replace(/^\n/, ''))}</code></pre>`;
    } else if (/^(solution|solutionorbox|solutionorlines|answer)$/.test(base))
      out += `<div class="tex-sol"><span class="tex-sol-h">${t('Solution')}</span>${texBlocks(body.replace(/^\s*\[[^\]]*\]/, ''), ctx)}</div>`;
    else if (/^(abstract|quote|quotation)$/.test(base)) out += `<blockquote>${texBlocks(body, ctx)}</blockquote>`;
    else if (base === 'document') out += texBlocks(body, ctx);
    else if (
      /^(figure|table|center|flushleft|flushright|minipage|multicols|questions|parts|subparts|framed|mdframed|tcolorbox|small|footnotesize|landscape|adjustbox|samepage|enumerate\*)$/.test(
        base,
      )
    ) {
      if (/^(minipage|multicols|adjustbox)$/.test(base)) optArg();
      if (/^\s*\[/.test(body)) optArg();
      out += `<div class="tex-env tex-${base}">${texBlocks(body, ctx)}</div>`;
    } else out += `<div class="tex-env">${texBlocks(body, ctx)}</div>`;
  }
  return out;
}

async function texToHtml(src) {
  if (/\$|\\\(|\\\[|\\begin\{(equation|align|gather)/.test(src)) {
    try {
      await loadLib('katex');
    } catch {}
  }
  let s = String(src)
    .replace(/\r\n?/g, '\n')
    .replace(/(^|[^\\])%.*$/gm, '$1');
  const ctx = { notes: [], pts: 0, q: 0 };
  const bd = s.indexOf('\\begin{document}');
  if (bd >= 0) {
    texInline(s.slice(0, bd), ctx);
    const ed = s.indexOf('\\end{document}');
    s = s.slice(bd + 16, ed < 0 ? s.length : ed);
  }
  let html = texBlocks(s, ctx);
  const titleHtml =
    ctx.title || ctx.author
      ? `<div class="tex-title"><h1>${texInline(ctx.title || '', ctx)}</h1>${ctx.author ? `<div>${texInline(ctx.author, ctx)}</div>` : ''}${ctx.date ? `<div class="faint">${texInline(ctx.date, ctx)}</div>` : ''}</div>`
      : '';
  html = html.includes('\u0001TITLE\u0001') ? html.replace(/(<p>)?\u0001TITLE\u0001(<\/p>)?/, titleHtml) : titleHtml + html;
  if (ctx.notes.length) html += `<ol class="tex-notes">${ctx.notes.map(n => `<li>${n}</li>`).join('')}</ol>`;
  return {
    html,
    questions: ctx.q,
    points: ctx.pts,
    title: (ctx.title || '')
      .replace(/\\\\|\\[a-zA-Z]+|[{}]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  };
}

function texSummary(src) {
  const n = re => (src.match(re) || []).length;
  const sec = n(/\\(sub)*section\*?\{/g),
    q = n(/\\question\b/g),
    tb = n(/\\begin\{(tabular|longtable|tabularx)/g);
  return [
    t('LaTeX document'),
    sec && plural(sec, 'section', 'sections'),
    q && plural(q, 'question', 'questions'),
    tb && plural(tb, 'table', 'tables'),
    n(/\$[^$]+\$|\\\[|\\begin\{(equation|align)/g) && t('maths'),
  ]
    .filter(Boolean)
    .join(' · ');
}

function mdSummary(src) {
  const lines = src.split('\n').map(l => l.slice(0, 300).trim()); // line by line: a search over all of them took minutes for a long file
  const n = (rx, one, many) => (k => k && plural(k, one, many))(lines.filter(l => rx.test(l)).length);
  return [
    t('Markdown document'),
    n(/^#{1,6}\s/, 'heading', 'headings'),
    n(/^\|?\s*:?-{2,}/, 'table', 'tables'),
    n(/^[-*+]\s+\[[ xX]\]/, 'checkbox', 'checkboxes'),
  ]
    .filter(Boolean)
    .join(' · ');
}

/* JSON: a planner report becomes a report again, everything else is shown as an indented tree */
function reportFromJson(d) {
  if (!d || d.kind !== 'school-planner-report') return null;
  return {
    title: d.title,
    subtitle: d.subtitle,
    info: Object.entries(d.info || {}),
    sections: (d.sections || []).map(s => {
      const head = s.rows?.length ? Object.keys(s.rows[0]) : null;
      return {
        heading: s.heading,
        text: s.text,
        info: s.info ? Object.entries(s.info) : null,
        table: head
          ? {
              head,
              rows: s.rows.map(r => head.map(h => r[h])),
              num: head.map(h => s.rows.every(r => r[h] == null || typeof r[h] === 'number')),
              foot: s.total ? head.map(h => s.total[h]) : null,
            }
          : null,
      };
    }),
  };
}

function jsonTree(v, depth = 0) {
  if (v === null || typeof v !== 'object') return `<span class="jv ${v === null ? 'jn' : typeof v}">${esc(JSON.stringify(v))}</span>`;
  const arr = Array.isArray(v);
  const keys = arr ? v.map((_, i) => i) : Object.keys(v);
  if (!keys.length) return arr ? '[]' : '{}';
  return `<details ${depth < 2 ? 'open' : ''}><summary>${arr ? `[${keys.length}]` : `{${keys.length}}`}</summary><div class="jt">${keys
    .slice(0, 500)
    .map(k => `<div><span class="jk">${esc(String(k))}</span>: ${jsonTree(v[k], depth + 1)}</div>`)
    .join('')}${keys.length > 500 ? `<div class="faint">… ${keys.length - 500}</div>` : ''}</div></details>`;
}

/* a quick preview modal for text before importing it */
async function previewTextDoc(name, text) {
  const ext = extOf(name);
  let html;
  if (ext === 'tex') html = `<div class="md tex-doc">${(await texToHtml(text)).html}</div>`;
  else if (ext === 'json') {
    let d;
    try {
      d = JSON.parse(text);
    } catch (e) {
      html = `<div class="callout danger">${esc(errMsg(e))}</div>`;
    }
    if (d) {
      const rep = reportFromJson(d);
      html = rep ? reportHtml(rep) : `<div class="json-tree">${jsonTree(d)}</div>`;
    }
  } else html = `<div class="md">${renderMarkdown(text)}</div>`;
  const m = modal({
    title: esc(name),
    size: 'xl',
    body: `<div style="padding:8px clamp(8px,3vw,32px);max-height:76vh;overflow:auto">${ext === 'json' ? `<style>${REPORT_CSS.replace(/body\{[^}]*\}/, '')}</style>` : ''}${html}</div>`,
  });
  return m;
}
