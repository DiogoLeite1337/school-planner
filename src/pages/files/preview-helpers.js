/* Preview: safe HTML, code, tables */
function sanitizeHtml(html) {
  /* Word previews (mammoth): keep text and formatting; links only to web / mail / anchors, pictures only inline or http(s).
     Control characters are removed before the check — browsers ignore them inside a link (“java\tscript:”). */
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc
    .querySelectorAll('script,style,iframe,frame,object,embed,link,meta,base,form,input,button,textarea,select,svg,math,template,noscript')
    .forEach(n => n.remove());
  const okUrl = (v, img) => {
    const u = v.replace(/[\u0000-\u0020\u007f-\u009f]+/g, '').toLowerCase();
    return (
      u.startsWith('#') ||
      /^(https?:|mailto:)/.test(u) ||
      (img && /^(data:image\/(png|jpe?g|gif|webp|bmp);|blob:)/.test(u)) ||
      !/^[a-z][a-z0-9+.-]*:/.test(u)
    );
  };
  doc.querySelectorAll('*').forEach(n =>
    [...n.attributes].forEach(a => {
      const name = a.name.toLowerCase();
      if (name.startsWith('on') || ['srcdoc', 'formaction', 'action', 'srcset', 'ping', 'background', 'style'].includes(name)) {
        n.removeAttribute(a.name);
        return;
      }
      if (['href', 'src', 'xlink:href'].includes(name) && !okUrl(a.value, name === 'src' && n.tagName === 'IMG')) {
        n.removeAttribute(a.name);
        return;
      }
      if (name === 'href') {
        n.setAttribute('target', '_blank');
        n.setAttribute('rel', 'noopener noreferrer');
      }
    }),
  );
  return doc.body.innerHTML;
}

/* A web page of a student with its scripts. It runs in a frame of its own without any access to the planner. A frame filled from here would inherit
   the policy of the planner (no scripts), so the frame opens an empty copy of this page (#sp-run, see index.html) and gets the text as a message. */
function runHtml(box, text) {
  box.innerHTML = `<iframe sandbox="allow-scripts allow-modals allow-forms" title="${t('Run scripts')}"></iframe>`;
  const fr = $('iframe', box);
  const ready = e => {
    if (!fr.isConnected) return removeEventListener('message', ready);
    if (e.source !== fr.contentWindow || e.data !== 'sp-run') return;
    removeEventListener('message', ready);
    fr.contentWindow.postMessage({ spRun: text }, '*');
  };
  addEventListener('message', ready);
  fr.src = location.href.split('#')[0] + '#sp-run';
}

/* a text file, also one that Excel or Notepad saved in the old Windows way */
async function blobText(b) {
  return decodeText(new Uint8Array(await b.arrayBuffer())).replace(/^\uFEFF/, '');
}

const KW = new Set(
  'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while var let function async await yield of in typeof delete null true false undefined def elif except lambda pass raise with as from global nonlocal None True False and or not is print self SELECT FROM WHERE INSERT UPDATE DELETE JOIN ON GROUP BY ORDER CREATE TABLE INTO VALUES select from where'.split(
    ' ',
  ),
);

function highlight(code, ext) {
  const hashCom = ['py', 'sh', 'yml', 'yaml', 'rb', 'ini', 'cfg'].includes(ext);
  const rx = new RegExp(
    `(\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\n]*${hashCom ? '|#[^\\n]*' : ''}${ext === 'sql' ? '|--[^\\n]*' : ''}|<!--[\\s\\S]*?-->)|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|(\\b\\d+(?:\\.\\d+)?\\b)|(\\b[A-Za-z_]\\w*\\b)`,
    'g',
  );
  let out = '',
    last = 0,
    m;
  while ((m = rx.exec(code))) {
    out += esc(code.slice(last, m.index));
    if (m[1]) out += `<span class="com">${esc(m[1])}</span>`;
    else if (m[2]) out += `<span class="str">${esc(m[2])}</span>`;
    else if (m[3]) out += `<span class="num">${m[3]}</span>`;
    else out += KW.has(m[4]) ? `<span class="kw">${m[4]}</span>` : esc(m[4]);
    last = rx.lastIndex;
  }
  return out + esc(code.slice(last));
}

function codeView(text, ext) {
  const lines = text.split('\n').length;
  return `<div class="code-wrap"><pre class="code-gutter">${Array.from({ length: lines }, (_, i) => i + 1).join('\n')}</pre><pre class="code-body">${highlight(text, ext)}</pre></div>`;
}

function sheetTable(rows, { formulas = null, maxR = 1500, maxC = 60 } = {}) {
  const nR = Math.min(rows.length, maxR);
  const nC = Math.min(tableWidth(rows.slice(0, nR)), maxC);
  const col = j => {
    let s = '';
    j++;
    while (j) {
      const m = (j - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      j = Math.floor((j - 1) / 26);
    }
    return s;
  };
  let h = `<table class="xl"><thead><tr><th></th>${Array.from({ length: nC }, (_, j) => `<th>${col(j)}</th>`).join('')}</tr></thead><tbody>`;
  for (let i = 0; i < nR; i++) {
    const r = rows[i] || [];
    h += `<tr><th>${i + 1}</th>${Array.from({ length: nC }, (_, j) => {
      const v = r[j];
      const f = formulas?.[i]?.[j];
      const isN = typeof v === 'number' || (typeof v === 'string' && /^-?[\d\s.,]+%?$/.test(v.trim()) && v.trim());
      return `<td class="${isN ? 'n' : ''} ${f ? 'f' : ''}" data-r="${i}" data-c="${j}" title="${f ? '=' + esc(f) : ''}">${esc(v ?? '')}</td>`;
    }).join('')}</tr>`;
  }
  h += '</tbody></table>';
  const note =
    rows.length > maxR || tableWidth(rows) > maxC
      ? `<div class="callout warn" style="margin:8px">${t('Large sheet — showing the first {r} rows and {c} columns.', { r: maxR, c: maxC })}</div>`
      : '';
  return { html: note + h, col };
}
