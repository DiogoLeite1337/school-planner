/* Markdown → safe HTML, without a library */
function mdInline(s) {
  let x = esc(s);
  const codes = [];
  x = x.replace(/`([^`]+)`/g, (_, c) => {
    codes.push(c);
    return `\u0000${codes.length - 1}\u0000`;
  });
  x = x.replace(/!\[([^\]]*)\]\(((?:https?:\/\/|data:image\/)[^)\s]+)\)/g, '<img alt="$1" src="$2">');
  x = x.replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:|#)[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  x = x.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
  x = x.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/__([^_]+)__/g, '<strong>$1</strong>');
  x = x.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>').replace(/(^|[^\w_])_([^_\s][^_]*)_(?!\w)/g, '$1<em>$2</em>');
  x = x.replace(/~~([^~]+)~~/g, '<del>$1</del>').replace(/==([^=]+)==/g, '<mark>$1</mark>');
  x = x.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
  return x;
}

function renderMarkdown(src = '') {
  const lines = String(src).replace(/\r\n?/g, '\n').split('\n');
  let html = '',
    i = 0;
  const isTableSep = l => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
  const cells = l =>
    l
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map(c => c.trim());
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*$/.test(l)) {
      i++;
      continue;
    }
    let m;
    if ((m = l.match(/^\s*(```|~~~)\s*([\w+-]*)/))) {
      const fence = m[1];
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence)) buf.push(lines[i++]);
      i++;
      html += `<pre><code>${esc(buf.join('\n'))}</code></pre>`;
      continue;
    }
    if ((m = l.match(/^(#{1,6})\s+(.*)$/))) {
      const n = m[1].length;
      html += `<h${n}>${mdInline(m[2].replace(/\s#+\s*$/, ''))}</h${n}>`;
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) {
      html += '<hr>';
      i++;
      continue;
    }
    if (l.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = cells(l);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
      html += `<table><thead><tr>${head.map(c => `<th>${mdInline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${mdInline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      continue;
    }
    if (/^\s*>/.test(l)) {
      const buf = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ''));
      html += `<blockquote>${renderMarkdown(buf.join('\n'))}</blockquote>`;
      continue;
    }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
      // list block with nesting by indentation
      const buf = [];
      while (i < lines.length && (/^\s*([-*+]|\d+[.)])\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && buf.length)))
        buf.push(lines[i++]);
      html += renderList(buf);
      continue;
    }
    const buf = [l];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,6}\s|\s*```|\s*>|\s*([-*+]|\d+[.)])\s+)/.test(lines[i]) &&
      !(lines[i].includes('|') && isTableSep(lines[i + 1] || ''))
    )
      buf.push(lines[i++]);
    html += `<p>${buf.map(mdInline).join('<br>')}</p>`;
  }
  return html;
}

function renderList(lines) {
  const items = [];
  const baseIndent = lines[0].match(/^\s*/)[0].length;
  const ordered = /^\s*\d+[.)]/.test(lines[0]);
  let cur = null;
  for (const l of lines) {
    const ind = l.match(/^\s*/)[0].length;
    const m = l.match(/^\s*([-*+]|\d+[.)])\s+(.*)$/);
    if (m && ind <= baseIndent + 1) {
      cur = { text: m[2], sub: [] };
      items.push(cur);
    } else if (cur) cur.sub.push(l);
  }
  return `<${ordered ? 'ol' : 'ul'}>${items
    .map(it => {
      const tm = it.text.match(/^\[([ xX])\]\s+(.*)$/);
      const body = tm
        ? `<input type="checkbox" disabled ${tm[1] !== ' ' ? 'checked' : ''}> <span>${mdInline(tm[2])}</span>`
        : mdInline(it.text);
      const sub = it.sub.length
        ? /^\s*([-*+]|\d+[.)])\s+/.test(it.sub[0])
          ? renderList(it.sub)
          : `<p>${it.sub.map(s => mdInline(s.trim())).join('<br>')}</p>`
        : '';
      return `<li class="${tm ? 'task' : ''}">${tm ? `<span>${body}${sub}</span>` : body + sub}</li>`;
    })
    .join('')}</${ordered ? 'ol' : 'ul'}>`;
}

function mdPlain(s = '', n = 140) {
  const x = String(s)
    .slice(0, n * 6 + 300) // the beginning is enough: lists show hundreds of long texts
    .replace(/[#>*_`~|-]+/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return x.length > n ? x.slice(0, n - 1) + '…' : x;
}
