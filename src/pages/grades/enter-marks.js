/* Marks that come from somewhere else (a column copied from Excel, a code review): preview, then into the gradebook */

/* what is written in one row for one test: { status, points } or { status, criteria }; null = nothing to take over */
function marksOfRow(e, cells) {
  const bm = Array.isArray(e.bareme) ? e.bareme : [];
  const vals = cells.map(c => String(c ?? '').trim());
  while (vals.length && !vals[vals.length - 1]) vals.pop();
  if (!vals.some(Boolean)) return null;
  /* as many columns as the barème has criteria (a total after them is not needed) */
  if (bm.length && vals.length >= bm.length && vals.length <= bm.length + 1 && vals.slice(0, bm.length).every(v => !v || isMark(v))) {
    const p = vals.slice(0, bm.length).map((v, i) => (v ? parseScoreInput(v, +bm[i].max) : null));
    const off = p.find(x => x && x.status !== 'written');
    if (off) return { status: off.status, points: null, criteria: {} };
    const over = bm.find((b, i) => vals[i] && markNumber(vals[i]) > +b.max);
    return {
      status: 'written',
      criteria: Object.fromEntries(p.map((x, i) => [bm[i].id, x?.points]).filter(x => x[1] != null)),
      over: over && `${over.label}: /${over.max}`,
    };
  }
  const v = vals.filter(Boolean).find(isMark);
  if (v == null) return null;
  const x = parseScoreInput(v, +e.maxPoints || G.max());
  return { status: x.status, points: x.points, criteria: {}, over: markNumber(v) > (+e.maxPoints || G.max()) && `/${e.maxPoints}` };
}

const isMark = v => /^\s*(\d+([.,]\d+)?(\s*\/\s*\d+([.,]\d+)?)?\s*%?|abs(ent)?|a|i|ill|malade|krank|excusé|exc)\s*$/i.test(v);
const markNumber = v => (/^\s*\d+([.,]\d+)?\s*$/.test(v) ? parseFloat(v.replace(',', '.')) : 0);

/* text from the clipboard → rows of cells: Excel gives tabs; typed lists “Weber Lea 45” or “Weber Lea; 45” work too */
function pastedRows(text) {
  const lines = String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n+$/, '')
    .split('\n');
  const tab = lines.some(l => l.includes('\t')),
    semi = !tab && lines.some(l => l.includes(';'));
  return lines.map(l => {
    if (tab) return l.split('\t');
    if (semi) return l.split(';');
    const m = l.match(/^(.*\p{L}{2}.*?)[\s:=–-]+([\d.,/%\s]+|abs|a|i)$/iu);
    return m && !isMark(l) ? [m[1], m[2]] : [l];
  });
}

/* rows of the clipboard → [{ sid, name, mark }]. Without names they go down the class list as it is on the screen (sids), empty rows included */
function readPastedMarks(e, text, sids) {
  const rows = pastedRows(text);
  const letters = c => /\p{L}{2}/u.test(c) && !isMark(c);
  const named = rows.filter(r => r.some(letters)).length >= Math.max(1, rows.filter(r => r.some(c => c.trim())).length / 2);
  if (!named) {
    const list = rows.filter((r, i) => i || !r.some(letters)); // a heading above the numbers
    return list
      .slice(0, sids.length)
      .map((r, i) => ({ sid: sids[i], name: '', mark: marksOfRow(e, r) }))
      .filter(x => x.mark);
  }
  const sts = studentsOf(e.classId).filter(s => G.sits(e, s.id));
  const parts = rows.map(r => {
    const words = r.filter(letters);
    return { name: words.join(' ').trim(), cells: r.slice(r.reduce((n, c, i) => (letters(c) ? i + 1 : n), 0)) };
  });
  const ids = matchFolders(
    parts.map(p => p.name),
    sts,
  );
  return parts.map((p, i) => ({ sid: ids[i], name: p.name, mark: marksOfRow(e, p.cells) })).filter(x => x.mark && (x.name || x.sid));
}

/* does this change anything in the gradebook? */
function markDiffers(e, x) {
  const old = G.peek(e.id, x.sid);
  if (!old || old.status !== x.mark.status) return true;
  if (x.mark.status !== 'written') return false;
  if (Object.keys(x.mark.criteria || {}).length)
    return Object.entries(x.mark.criteria).some(([k, v]) => +old.criteria?.[k] !== +v || old.criteria?.[k] === '');
  return G.exactScore(e, old) !== x.mark.points;
}

function markText(e, r) {
  if (!r || r.status === 'pending') return '—';
  if (r.status !== 'written') return r.status === 'absent' ? t('Absent') : t('Ill / excused');
  const s = G.score(e, r);
  return s == null ? '—' : ptsText(s);
}

function writeMark(e, x) {
  const r = G.result(e.id, x.sid);
  r.status = x.mark.status;
  if (x.mark.status !== 'written') setNotWritten(r, x.mark.status);
  else if (Object.keys(x.mark.criteria || {}).length) {
    r.criteria = { ...r.criteria, ...x.mark.criteria }; // criteria that were not in the list stay
    if (x.mark.ticks) r.ticks = { ...r.ticks, ...x.mark.ticks };
    r.points = null;
  } else {
    Object.assign(r, { points: x.mark.points, criteria: {} });
    delete r.ticks;
  }
  if (x.comment != null) r.comment = x.comment;
}

/* the list with old → new, one tick per student; rows = [{ sid, name, mark, comment }] */
function openMarksPreview(e, rows, { title = t('Marks into the gradebook'), remark = false, onDone } = {}) {
  const seen = new Set();
  const list = rows.map(x => {
    const twice = x.sid && seen.has(x.sid);
    if (x.sid) seen.add(x.sid);
    const problem = !x.sid
      ? t('no student found')
      : twice
        ? t('twice in the list')
        : x.mark.over
          ? t('more than {n}', { n: x.mark.over })
          : '';
    return {
      ...x,
      problem,
      change: !problem && (markDiffers(e, x) || (remark && !!x.comment && x.comment !== G.peek(e.id, x.sid)?.comment)),
    };
  });
  const missing = studentsOf(e.classId).filter(s => G.sits(e, s.id) && !seen.has(s.id));
  const row = (x, i) => {
    const old = x.sid ? G.peek(e.id, x.sid) : null;
    const now = { status: x.mark.status, points: x.mark.points, criteria: { ...old?.criteria, ...x.mark.criteria } };
    if (!Object.keys(x.mark.criteria || {}).length) now.criteria = {};
    const name = x.sid ? studentOf(x.sid).name : x.name;
    return `<tr class="${x.problem ? 'faint' : ''}"><td><input type="checkbox" data-mk="${i}" aria-label="${esc(name)}" ${x.change ? 'checked' : ''} ${x.problem || !x.change ? 'disabled' : ''}></td>
      <td><strong>${esc(name)}</strong>${x.name && x.sid && normName(x.name) !== normName(name) ? `<div class="faint" style="font-size:12px">${esc(x.name)}</div>` : ''}${x.problem ? `<div style="font-size:12px;color:var(--danger-text)">${esc(x.problem)}</div>` : ''}</td>
      <td class="num faint">${markText(e, old)}</td><td class="num"><strong>${x.problem && x.mark.over ? '—' : markText(e, now)}</strong></td></tr>`;
  };
  const n = list.filter(x => x.change).length;
  const m = modal({
    title,
    sub: `${esc(e.title)} · ${esc(classOf(e.classId).name)} · /${e.maxPoints}`,
    size: 'md',
    body: `<div class="table-wrap" style="max-height:56vh;overflow:auto"><table class="table compact"><thead><tr><th></th><th>${t('Student')}</th><th class="num">${t('Now')}</th><th class="num">${t('New')}</th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div>
      ${missing.length ? `<div class="callout mt-12">${icon('users', 'sm')}<div>${t('Not in the list: {n}', { n: esc(missing.map(s => s.name).join(', ')) })}</div></div>` : ''}
      ${
        list.some(x => x.guess && x.change)
          ? `<div class="callout warn mt-12">${icon('eye', 'sm')}<div>${t('Still estimated (≈), not marked as corrected: {n}', {
              n: esc(
                list
                  .filter(x => x.guess && x.change)
                  .map(x => studentOf(x.sid).name)
                  .join(', '),
              ),
            })}</div></div>`
          : ''
      }
      ${remark && list.some(x => x.comment) ? `<label class="check-row mt-12"><input type="checkbox" data-remarks checked> ${t('Take the remarks too')}</label>` : ''}`,
    foot: `<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-ok ${n ? '' : 'disabled'}>${n ? (n === 1 ? t('Enter 1 mark') : t('Enter {n} marks', { n })) : t('Nothing to change')}</button>`,
  });
  const ok = $('[data-ok]', m.root);
  m.root.addEventListener('change', () => {
    const k = $$('[data-mk]:checked', m.root).length;
    ok.disabled = !k;
    ok.textContent = k === 1 ? t('Enter 1 mark') : t('Enter {n} marks', { n: k });
  });
  ok.onclick = () => {
    const take = $$('[data-mk]:checked', m.root).map(c => list[+c.dataset.mk]);
    const withRemarks = $('[data-remarks]', m.root)?.checked;
    m.close('ok');
    withUndo(take.length === 1 ? t('1 mark entered') : t('{n} marks entered', { n: take.length }), () => {
      take.forEach(x => writeMark(e, { ...x, comment: withRemarks && x.comment ? x.comment : null }));
      onDone?.(take);
    });
  };
  return m;
}

/* ---------- from Excel ---------- */
const pasteOrder = e =>
  studentsOf(e.classId)
    .filter(s => S.settings.examShowAll || G.sits(e, s.id))
    .map(s => s.id);

A.pasteMarks = async el => {
  const e = S.exams.find(x => x.id === el.dataset.id);
  if (!e) return;
  const bm = Array.isArray(e.bareme) ? e.bareme : [];
  const m = modal({
    title: t('Paste marks'),
    sub: `${esc(e.title)} · ${esc(classOf(e.classId).name)} · /${e.maxPoints}`,
    size: 'md',
    body: `<p class="muted" style="margin-top:0">${t('Copy the column with the marks in Excel, with or without the names, and paste it here. Without names the marks go down the class list.')}${bm.length > 1 ? ' ' + t('With {n} columns the points go to the questions of the barème.', { n: bm.length }) : ''}</p>
      <textarea rows="10" data-paste class="mono" placeholder="Weber Lea\t45\nMuller Tom\t38,5\nHoffmann Mia\tabs"></textarea>`,
    foot: `<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-ok>${t('Continue')}</button>`,
  });
  const box = $('[data-paste]', m.root);
  box.focus();
  $('[data-ok]', m.root).onclick = () => {
    const rows = readPastedMarks(e, box.value, pasteOrder(e));
    if (!rows.length) return void toast(t('No marks found in this text.'));
    m.close('ok');
    openMarksPreview(e, rows, { title: t('Paste marks') });
  };
};

/* paste into a cell of the table: several rows go down from there, a list with names opens the preview */
document.addEventListener('paste', ev => {
  const inp = ev.target.closest?.('.score-in');
  const text = ev.clipboardData?.getData('text/plain') || '';
  if (!inp || !/[\n\t]/.test(text.trim())) return;
  ev.preventDefault();
  const e = S.exams.find(x => x.id === (inp.dataset.ex || route.args[2]));
  if (!e) return;
  const rows = pastedRows(text);
  if (rows.some(r => r.some(c => /\p{L}{2}/u.test(c) && !isMark(c)))) {
    const list = readPastedMarks(e, text, pasteOrder(e));
    return void (list.length ? openMarksPreview(e, list, { title: t('Paste marks') }) : toast(t('No marks found in this text.')));
  }
  pasteDown(inp, rows, $('#view'));
});

/* like in Excel: from this cell down, and to the right when there are several columns */
function pasteDown(inp, rows, root) {
  const sids = [...new Set($$('.score-in', root).map(x => x.dataset.sid))];
  const from = sids.indexOf(inp.dataset.sid),
    col = +inp.dataset.col;
  let n = 0;
  const wrong = [];
  const todo = [];
  rows.forEach((r, i) =>
    r.forEach((v, j) => {
      const cell = $(`.score-in[data-sid="${sids[from + i]}"][data-col="${col + j}"]:not([disabled])`, root);
      if (!String(v).trim() || !sids[from + i]) return;
      if (!cell || !isMark(v)) return void wrong.push(v.trim());
      todo.push([cell, v.trim()]);
    }),
  );
  if (!todo.length) return void toast(t('No marks found in this text.'));
  withUndo(
    () =>
      (n === 1 ? t('1 mark entered') : t('{n} marks entered', { n })) +
      (wrong.length ? ' · ' + t('left out: {x}', { x: wrong.slice(0, 4).join(', ') }) : ''),
    () =>
      todo.forEach(([cell, v]) => {
        const e = S.exams.find(x => x.id === (cell.dataset.ex || route.args[2]));
        const crit = cell.dataset.crit && Array.isArray(e.bareme) ? e.bareme.find(b => b.id === cell.dataset.crit) : null;
        const max = +(crit?.max ?? e.maxPoints) || G.max();
        const p = crit ? parseScoreInput(v, max) : parseTyped(v, max);
        if (!p || markNumber(v) > (inPercent() && !crit ? 100 : max)) return void wrong.push(v);
        n++;
        writeMark(e, {
          sid: cell.dataset.sid,
          mark: crit && p.status === 'written' ? { status: 'written', criteria: { [crit.id]: p.points } } : { ...p, criteria: {} },
        });
      }),
  );
}
