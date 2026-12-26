/* LaTeX preview: text and formulas */
function texMath(src, display) {
  const k = window.katex;
  if (k) {
    try {
      return k.renderToString(src, { displayMode: display, throwOnError: false, output: 'html' });
    } catch {}
  }
  return display ? `<div class="tex-math">${esc(src)}</div>` : `<code class="tex-math">${esc(src)}</code>`;
}

/* commands of exam classes in French and German schools: \exercice{title}[points], \critere{a}{text}{2}, the lines of the head …
   (source, position, ctx) → [html, next position] */
const texExam = (() => {
  const arg = (s, i, n) => {
    const out = [];
    for (; n--;) {
      const [x, k] = texReadArg(s, i);
      out.push(x || '');
      i = k;
    }
    return [out, i];
  };
  const pts = p => (p ? `<span class="tex-pts">${esc(p.replace('.', ','))} ${t('pts')}</span>` : '');
  const exercise = (s, i, ctx) => {
    let [[title], k] = arg(s, i, 1),
      p = '';
    if (s[k] === '[') [[p], k] = arg(s, k, 1);
    ctx.q = (ctx.q || 0) + 1;
    ctx.pts += +p.replace(',', '.') || 0;
    return [`<div class="tex-q"><span class="tex-qn">${ctx.q}. ${texInline(title, ctx)}</span>${pts(p)}</div>`, k];
  };
  const keep = name => (s, i, ctx) => {
    const [[x], k] = arg(s, i, 1);
    (ctx.head ||= {})[name] = x;
    return ['', k];
  };
  const head = (s, i, ctx) => {
    const h = ctx.head || {},
      say = x => texInline(x || '', ctx).trim();
    return [
      `<div class="tex-title"><div class="faint">${[h.ecole, h.typedoc, h.classe].map(say).filter(Boolean).join(' · ')}</div><h1>${say(h.titre)}</h1></div>${h.consignes ? `<p>${say(h.consignes)}</p>` : ''}`,
      i,
    ];
  };
  return {
    exercice: exercise,
    aufgabe: exercise,
    exo: exercise,
    critere(s, i, ctx) {
      const [[no, text, p], k] = arg(s, i, 3);
      return [`<div class="tex-crit"><b>${esc(no)}</b><span>${texInline(text, ctx)}</span>${pts(p)}</div>`, k];
    },
    regle(s, i, ctx) {
      const [[x], k] = arg(s, i, 1);
      return [`<div>• ${texInline(x, ctx)}</div>`, k];
    },
    trad(s, i, ctx) {
      const [[x], k] = arg(s, i, 1);
      return [`<em class="faint">[${texInline(x, ctx)}]</em>`, k];
    },
    entete: head,
    entetefiche: head,
    ...Object.fromEntries(['ecole', 'matiere', 'classe', 'enseignant', 'typedoc', 'titre', 'duree', 'consignes', 'totalattendu', 'logo'].map(k => [k, keep(k)])), // prettier-ignore
  };
})();

function texInline(s, ctx) {
  let out = '',
    i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === '\\') {
      const m = s.slice(i + 1).match(/^([a-zA-Z]+\*?|.)/);
      if (!m) {
        i++;
        continue;
      }
      const name = m[1];
      i += 1 + name.length;
      if (name.length === 1 && !/[a-zA-Z]/.test(name)) {
        if (name === '(') {
          const e = s.indexOf('\\)', i);
          out += texMath(s.slice(i, e < 0 ? s.length : e), false);
          i = e < 0 ? s.length : e + 2;
          continue;
        }
        if (name === '[') {
          const e = s.indexOf('\\]', i);
          out += texMath(s.slice(i, e < 0 ? s.length : e), true);
          i = e < 0 ? s.length : e + 2;
          continue;
        }
        out += TEX_SYM[name] ?? esc(name);
        continue;
      }
      const base = name.replace(/\*$/, '');
      if (/^(sub)*section$|^chapter$|^paragraph$/.test(base)) {
        let [x, n] = texReadArg(s, i);
        if (/^\s*\[/.test(s.slice(i))) [x, n] = texReadArg(s, n);
        const lvl = base === 'chapter' ? 2 : base === 'section' ? 2 : base === 'subsection' ? 3 : base === 'paragraph' ? 5 : 4;
        out += `<h${lvl}>${texInline(x || '', ctx)}</h${lvl}>`;
        i = n;
        continue;
      }
      if (TEX_DROP_ARG.has(name) || TEX_DROP_ARG.has(base)) {
        let [x, n] = texReadArg(s, i);
        if (x != null && s[i] !== '{' && /^\s*\[/.test(s.slice(i))) {
          [x, n] = texReadArg(s, n);
        }
        if (['setlength', 'addtolength', 'setcounter'].includes(base)) n = texReadArg(s, n)[1];
        if (name === 'newcommand' || name === 'renewcommand' || name === 'definecolor') {
          let k = 0;
          while (k++ < 3) {
            const r = texReadArg(s, n);
            if (r[0] == null) break;
            n = r[1];
          }
        }
        i = n;
        continue;
      }
      if (base === 'title' || base === 'author' || base === 'date') {
        const [x, n] = texReadArg(s, i);
        ctx[base] = x;
        i = n;
        continue;
      }
      if (base === 'href') {
        const [u, n1] = texReadArg(s, i);
        const [x, n2] = texReadArg(s, n1);
        out += `<a href="${esc(u || '')}" target="_blank" rel="noopener">${texInline(x || u || '', ctx)}</a>`;
        i = n2;
        continue;
      }
      if (base === 'url') {
        const [u, n] = texReadArg(s, i);
        out += `<a href="${esc(u || '')}" target="_blank" rel="noopener">${esc(u || '')}</a>`;
        i = n;
        continue;
      }
      if (base === 'footnote') {
        const [x, n] = texReadArg(s, i);
        ctx.notes.push(texInline(x || '', ctx));
        out += `<sup>${ctx.notes.length}</sup>`;
        i = n;
        continue;
      }
      if (base === 'includegraphics') {
        let [x, n] = texReadArg(s, i);
        if (s.slice(i).trimStart()[0] === '[') [x, n] = texReadArg(s, n);
        out += `<span class="tex-img">${icon('image', 'sm')} ${esc(x || '')}</span>`;
        i = n;
        continue;
      }
      if (base === 'textcolor' || base === 'colorbox') {
        const [, n1] = texReadArg(s, i);
        const [x, n2] = texReadArg(s, n1);
        out += texInline(x || '', ctx);
        i = n2;
        continue;
      }
      if (base === 'multicolumn') {
        const [n0, n1] = texReadArg(s, i);
        const [, n2] = texReadArg(s, n1);
        const [x, n3] = texReadArg(s, n2);
        out += `\u0002${+n0 || 1}\u0002` + texInline(x || '', ctx);
        i = n3;
        continue;
      }
      /* \verb|…|, \lstinline[…]{…} and commands of teachers' own classes made from them: plain code */
      if (/^(verb|lstinline|code|formule|formel)$/.test(base) && /^(\[[^\]]*\])?([^\sa-zA-Z0-9*[{\\])/.test(s.slice(i))) {
        const [opt, , sign] = s.slice(i).match(/^(\[[^\]]*\])?(.)/);
        const from = i + opt.length,
          e = s.indexOf(sign, from);
        out += `<code>${esc(s.slice(from, e < 0 ? s.length : e))}</code>`;
        i = e < 0 ? s.length : e + 1;
        continue;
      }
      if (texExam[base]) {
        const r = texExam[base](s, i, ctx);
        out += r[0];
        i = r[1];
        continue;
      }
      if (base === 'question' || base === 'titledquestion') {
        let pts = '';
        if (base === 'titledquestion') {
          const [x, n] = texReadArg(s, i);
          i = n;
          ctx.qTitle = x;
        }
        if (s.slice(i).trimStart()[0] === '[') {
          const [x, n] = texReadArg(s, i);
          pts = x;
          i = n;
        }
        ctx.q = (ctx.q || 0) + 1;
        ctx.pts += +pts || 0;
        out += `<div class="tex-q"><span class="tex-qn">${ctx.qTitle ? esc(ctx.qTitle) : t('Question {n}', { n: ctx.q })}</span>${pts ? `<span class="tex-pts">${esc(pts)} ${t('pts')}</span>` : ''}</div>`;
        ctx.qTitle = '';
        continue;
      }
      if (base === 'part' || base === 'subpart') {
        let pts = '';
        if (s.slice(i).trimStart()[0] === '[') {
          const [x, n] = texReadArg(s, i);
          pts = x;
          i = n;
        }
        ctx.pts += +pts || 0;
        out += `<span class="tex-part">${pts ? `<span class="tex-pts">${esc(pts)} ${t('pts')}</span>` : ''}</span>`;
        continue;
      }
      if (TEX_WRAP[base] !== undefined) {
        if (base === 'textcolor') continue;
        const [x, n] = texReadArg(s, i);
        if (x == null) {
          continue;
        }
        const tag = TEX_WRAP[base];
        out += tag ? `<${tag}>${texInline(x, ctx)}</${tag.split(' ')[0]}>` : texInline(x, ctx);
        i = n;
        continue;
      }
      if (TEX_WORD[base] !== undefined) {
        const v = TEX_WORD[base];
        out += typeof v === 'function' ? v() : v;
        if (base === 'hline' || base === 'cline') {
          const [, n] = texReadArg(s, i);
          if (base === 'cline') i = n;
        }
        continue;
      }
      // unknown command: keep its first argument's text
      const [x, n] = texReadArg(s, i);
      if (x != null) {
        out += texInline(x, ctx);
        i = n;
      }
      continue;
    }
    if (ch === '$') {
      const dbl = s[i + 1] === '$';
      const e = s.indexOf(dbl ? '$$' : '$', i + (dbl ? 2 : 1));
      const src = s.slice(i + (dbl ? 2 : 1), e < 0 ? s.length : e);
      out += texMath(src, dbl);
      i = e < 0 ? s.length : e + (dbl ? 2 : 1);
      continue;
    }
    if (ch === '{') {
      const [x, n] = texReadArg(s, i);
      out += texInline(x || '', ctx);
      i = n;
      continue;
    }
    if (ch === '}') {
      i++;
      continue;
    }
    if (ch === '~') {
      out += '&nbsp;';
      i++;
      continue;
    }
    if (s.startsWith('---', i)) {
      out += '—';
      i += 3;
      continue;
    }
    if (s.startsWith('--', i)) {
      out += '–';
      i += 2;
      continue;
    }
    if (s.startsWith('``', i)) {
      out += '“';
      i += 2;
      continue;
    }
    if (s.startsWith("''", i)) {
      out += '”';
      i += 2;
      continue;
    }
    out += esc(ch);
    i++;
  }
  return out;
}
