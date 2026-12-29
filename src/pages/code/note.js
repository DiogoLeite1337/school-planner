/* Code review: writing a comment */
/* a tap anywhere on a line; with the mouse: the text selected in one line is marked */
A.crLine = (el, e) => {
  const path = el.dataset.f,
    n = +el.dataset.n;
  const sel = window.getSelection();
  let mark = null;
  if (sel && !sel.isCollapsed && !el.classList.contains('cr-note')) {
    const code = el.closest('.cr-ln')?.querySelector('code');
    if (!code || !code.contains(sel.anchorNode) || !code.contains(sel.focusNode)) return; // several lines: somebody is copying
    const rg = sel.getRangeAt(0),
      pre = document.createRange();
    pre.selectNodeContents(code);
    pre.setEnd(rg.startContainer, rg.startOffset);
    const raw = rg.toString(),
      s = raw.trim();
    const file = crFileOf(path),
      orig = crOrig(file)[n - 1] || '';
    if (s) {
      const shown = pre.toString().length + raw.indexOf(s);
      const wide = orig.includes('\t') && !code.textContent.includes('\t');
      let a = wide ? [...orig].findIndex((_, i) => orig.slice(0, i).replace(/\t/g, '    ').length >= shown) : shown;
      if (!orig.startsWith(s, a)) a = orig.indexOf(s);
      if (a >= 0) mark = [a, a + s.length];
    }
    sel.removeAllRanges();
  }
  e?.stopPropagation?.();
  crNote(path, n, { id: el.dataset.id, whole: el.classList.contains('cr-note') && !el.dataset.id, mark });
};

const crFileOf = path => CR.projects.find(p => p.name === crSel).files.find(f => f.path === path);
const CODE_WORD = /[\p{L}\p{N}_$]+|[=<>!&|+\-*/%^]+|\S/gu;

function crNote(path, n, { id = '', whole = false, mark = null } = {}) {
  const r = curReview(),
    st = projState(r, crSel);
  st.marks ||= {};
  const orig = crOrig(crFileOf(path))[n - 1] || '';
  const here = crEntries(st, path).filter(x => x.n === n);
  const cur = id ? here.find(x => x.id === id) : whole ? here.find(x => !x.s) : null;
  let sel = cur?.s ? [cur.a, cur.b] : mark;
  const sel0 = JSON.stringify(cur?.s ? sel : null),
    text0 = cur?.note || '';
  const words = [...orig.matchAll(CODE_WORD)].map(m => [m.index, m.index + m[0].length]);
  let at = 0,
    ta = null;
  const line = words
    .map(([a, b]) => {
      const gap = at > 0 && a > at;
      at = b;
      return `${gap ? '<i> </i>' : ''}<button type="button" class="cm-w" data-w="${a}:${b}">${esc(orig.slice(a, b))}</button>`;
    })
    .join('');
  const others = here.filter(x => x !== cur);
  const m = modal({
    title: cur ? t('Comment on line {n}', { n }) : t('New comment on line {n}', { n }),
    size: 'sm',
    guard: () => !!ta && (ta.value.trim() !== text0.trim() || JSON.stringify(sel) !== sel0),
    body: `<div class="cm">${words.length ? `<div class="cm-line">${line}</div><div class="hint">${t('Tap words to mark them in red. Without a mark, the comment is for the whole line.')}</div>` : ''}
      <textarea rows="3" autofocus aria-label="${t('Comment')}" placeholder="${t('e.g. The attribute must be private.')}">${esc(text0)}</textarea>
      <div class="cm-quick">${quickComments()
        .map(q => `<button type="button" class="chip" data-q="${esc(q)}">${esc(crShort(q, 60))}</button>`)
        .join('')}</div>
      ${others.length ? `<div class="cm-more"><span class="faint">${t('Also on this line')}</span>${others.map((x, i) => `<button type="button" class="cm-other" data-o="${i}">${icon('edit', 'sm')}<span>${esc(crEntryText(x))}</span></button>`).join('')}</div>` : ''}</div>`,
    foot: `${cur ? `<button class="btn danger" data-del title="${t('Delete')}">${icon('trash', 'sm')}</button>` : ''}<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-ok>${t('Save')}</button>`,
  });
  ta = $('textarea', m.root);
  const paint = () =>
    $$('.cm-line>*', m.root).forEach((x, i, all) => {
      const w = x.dataset.w ? x.dataset.w.split(':').map(Number) : null;
      const inside = p => !!p && !!sel && p[0] < sel[1] && p[1] > sel[0];
      if (w) {
        x.classList.toggle('on', inside(w));
        x.setAttribute('aria-pressed', String(inside(w)));
      } else {
        const l = all[i - 1]?.dataset.w?.split(':').map(Number),
          rr = all[i + 1]?.dataset.w?.split(':').map(Number);
        x.classList.toggle('on', inside(l) && inside(rr));
      }
    });
  $$('[data-w]', m.root).forEach(
    b =>
      (b.onclick = () => {
        const [a, z] = b.dataset.w.split(':').map(Number);
        if (!sel) sel = [a, z];
        else if (a < sel[1] && z > sel[0]) sel = sel[0] >= a && sel[1] <= z ? null : [a, z];
        else sel = [Math.min(sel[0], a), Math.max(sel[1], z)];
        paint();
      }),
  );
  paint();
  $$('[data-q]', m.root).forEach(
    b =>
      (b.onclick = () => {
        const v = ta.value.trimEnd();
        ta.value = (v ? v + (/[.!?:;,]$/.test(v) ? ' ' : '. ') : '') + b.dataset.q;
        if (!TOUCH_ONLY) ta.focus();
      }),
  );
  const drop = x => {
    if (x.s) {
      st.marks[path] = (st.marks[path] || []).filter(y => y.id !== x.id);
      if (!st.marks[path].length) delete st.marks[path];
    } else if (st.comments[path]) {
      delete st.comments[path][n];
      if (!Object.keys(st.comments[path]).length) delete st.comments[path];
    }
  };
  const save = () => {
    const v = ta.value.trim();
    if (cur) drop(cur);
    if (sel) (st.marks[path] ||= []).push({ id: cur?.s ? cur.id : uid(), n, a: sel[0], b: sel[1], s: orig.slice(sel[0], sel[1]), note: v });
    else if (v) {
      const c = (st.comments[path] ||= {});
      c[n] = c[n] ? c[n] + '\n' + v : v;
    }
    if (v) r.lastComments = [v, ...(r.lastComments || []).filter(x => x !== v)].slice(0, 12);
    m.close();
    commit();
  };
  $('[data-ok]', m.root).onclick = save;
  ta.onkeydown = e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save();
  };
  const del = $('[data-del]', m.root);
  if (del)
    del.onclick = () => {
      drop(cur);
      m.close();
      commit();
    };
  $$('[data-o]', m.root).forEach(
    b =>
      (b.onclick = () => {
        const x = others[+b.dataset.o];
        if (ta.value.trim() !== text0.trim() || JSON.stringify(sel) !== sel0) save();
        else m.close();
        crNote(path, n, x.s ? { id: x.id } : { whole: true });
      }),
  );
}
