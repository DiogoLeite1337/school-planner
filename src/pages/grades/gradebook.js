/* Gradebook */
let gb = { classId: '', subjectId: '', period: '' };
const RATINGS = ['', 'très bien', 'bien', 'satisfaisant', 'insuffisant', 'mauvais'];

function parseScoreInput(v, max) {
  const s = String(v).trim().toLowerCase().replace(',', '.');
  if (s === '') return { status: 'pending', points: null };
  if (/^(a|abs|absent|x)$/.test(s)) return { status: 'absent', points: null };
  if (/^(i|ill|m|mal|malade|k|krank|e|exc|excused|excusé)$/.test(s)) return { status: 'ill', points: null };
  /* “12/20” or “75%” are converted to this test's points */
  const fr = s.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/),
    pc = s.match(/^(\d+(?:\.\d+)?)\s*%$/);
  const n = fr ? (+fr[1] / +fr[2]) * max : pc ? (+pc[1] / 100) * max : /^\d*\.?\d+$|^\d+\.$/.test(s) ? parseFloat(s) : NaN;
  if (isNaN(n) || !isFinite(n)) return null;
  return { status: 'written', points: clamp(roundStep(n), 0, max) };
}

/* typed into a cell: while marks are shown as percent, a plain number is one */
function parseTyped(v, max) {
  const s = String(v).trim(),
    p = parseScoreInput(inPercent() && /^\d+([.,]\d+)?$/.test(s) ? s + '%' : s, max);
  if (
    p?.points != null &&
    parseScoreInput(s.replace(/%$/, ''), 1e6)?.points > (inPercent() || /%$/.test(s) ? 100 : max) &&
    !s.includes('/')
  )
    toast(inPercent() ? t('100 % at most.') : t('This test has {n} points at most.', { n: ptsText(max) }));
  return p;
}

/* what stands in a cell of the gradebook */
const scoreCellText = (ex, sid) => {
  const v = scoreCellValue(ex, sid);
  return typeof v === 'number' ? showMark(v, ex.maxPoints) : v;
};

function scoreCellValue(ex, sid) {
  const r = G.peek(ex.id, sid);
  if (!r) return '';
  if (r.status === 'absent') return 'abs';
  if (r.status === 'ill') return t('ill');
  if (r.status === 'written') {
    const sc = G.score(ex, r);
    return sc == null ? '' : sc;
  }
  return '';
}

function gbContext(args) {
  const tc = teachingClasses();
  const cid =
    args[0] && S.classes.some(c => c.id === args[0])
      ? args[0]
      : gb.classId && S.classes.some(c => c.id === gb.classId)
        ? gb.classId
        : tc[0]?.id;
  gb.classId = cid || '';
  const keys = cid ? periodKeys(periodTypeOf(cid)) : [];
  if (!keys.includes(gb.period) && gb.period !== 'ALL') gb.period = cid ? currentPeriod(cid) : '';
  return cid;
}

PAGES.grades = {
  title: () => t('Gradebook'),
  back: args => (args[1] !== 'exam' ? null : args[3] ? `grades/${args[0]}/exam/${args[2]}` : 'grades/' + args[0]),
  render(root, args) {
    const cid = gbContext(args);
    if (!cid) {
      root.innerHTML = `<div class="card">${emptyState('award', t('No classes yet'), t('Create a class and add students to start marking.'), `<button class="btn primary" data-a="newClass">${icon('plus', 'sm')}${t('New class')}</button>`)}</div>`;
      return;
    }
    if (args[1] === 'exam' && args[2]) {
      recordRecent('exam', args[2]);
      const e = examById(args[2]);
      if (e && args[3] === 'bareme') return renderBaremePage(root, e);
      if (e && args[3] === 'mark') return renderMarkPage(root, e, args[4]);
      return renderExamView(root, cid, args[2]);
    }
    const c = classOf(cid);
    const per = gb.period;
    const sts = studentsOf(cid);
    const exams = G.examsFor(cid, gb.subjectId, per);
    const showB = !!S.settings.gbBulletin && per !== 'ALL';
    const scale = G.max();
    const grades = sts.map(s => ({ s, g: G.periodGrade(cid, s.id, gb.subjectId, per) }));
    const withG = grades.filter(x => x.g);
    const classAvg = withG.length ? sum(withG.map(x => x.g.final)) / withG.length : null;
    const reqN = c.mandatoryExams || 0;
    const nPer = per === 'ALL' ? exams.length : exams.length;
    const corrOpen = exams.filter(e => e.date && e.date <= todayISO() && G.stats(e).pending > 0);
    root.innerHTML =
      classSwitch(cid, id => `#/grades/${id}`) +
      `
      <div class="toolbar mb-16 gb-bar">
        <div class="seg">${[...periodKeys(c.periodType), 'ALL'].map(k => `<button class="${per === k ? 'on' : ''}" data-a="gbPeriod" data-v="${k}">${k === 'ALL' ? t('Year') : k}</button>`).join('')}</div>
        ${
          isMobile()
            ? `<span class="grow"></span><button class="btn ${gb.subjectId ? 'on' : ''}" data-a="gbView" aria-label="${t('View and export')}">${icon('filter', 'sm')}</button><button class="btn primary" data-a="gbNewExam">${icon('plus', 'sm')}${t('Test')}</button>`
            : `${S.subjects.length > 1 ? `<select class="select-inline" data-c="gbSubject"><option value="">${t('All subjects')}</option>${S.subjects.map(s => `<option value="${s.id}" ${gb.subjectId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>` : ''}
        <span class="grow"></span>${markViewSeg()}
        <button class="btn" data-a="gbMore">${icon('download', 'sm')}<span class="hide-xs">${t('Export')}</span></button>
        <button class="btn primary" data-a="gbNewExam">${icon('plus', 'sm')}${t('Test')}</button>`
        }
      </div>
      <div class="grid c4 mb-16 kpi-line">
        <div class="card kpi"><span class="label">${t('Class average')}</span><span class="value" data-cavg style="${classAvg != null && classAvg < G.passMark(scale) ? 'color:var(--danger-text)' : ''}">${showAvg(classAvg)}</span><span class="meta">${inPercent() ? '' : '/ ' + scale}</span></div>
        <div class="card kpi"><span class="label">${t('Below pass mark')}</span><span class="value" data-below>${withG.filter(x => !x.g.pass).length}</span><span class="meta">${t('of {n} students', { n: withG.length })}</span></div>
        <div class="card kpi"><span class="label">${t('Tests')} ${per === 'ALL' ? '' : per}</span><span class="value" style="${reqN && per !== 'ALL' && nPer < reqN ? 'color:var(--warn-text)' : ''}">${nPer}${reqN && per !== 'ALL' ? ' / ' + reqN : ''}</span><span class="meta">${reqN && per !== 'ALL' ? (nPer >= reqN ? t('requirement met') : t('{n} still required', { n: reqN - nPer })) : t('this period')}</span></div>
        <div class="card kpi"><span class="label">${t('To correct')}</span><span class="value">${corrOpen.length}</span><span class="meta">${corrOpen[0] ? esc(corrOpen[0].title) : t('all marked')}</span></div>
      </div>
      ${
        !sts.length
          ? `<div class="card">${emptyState('users', t('No students in {c}', { c: esc(c.name) }), '', `<a class="btn primary" href="#/class/${cid}/students">${t('Add students')}</a>`)}</div>`
          : !exams.length
            ? `<div class="card">${emptyState('award', t('No tests in this period'), t('Create a test — you can split it into questions (barème) and mark each one.'), `<button class="btn primary" data-a="gbNewExam">${icon('plus', 'sm')}${t('Test')}</button>`)}</div>`
            : `
      <div class="table-wrap"><table class="table gb">
        <thead><tr><th class="sticky-col">${t('Student')}</th>${exams.map(e => `<th class="exam" data-a="gbOpenExam" data-id="${e.id}" title="${t('Open marking')}"><div class="ellipsis" style="max-width:130px;margin:auto">${esc(e.title)}</div><small>${e.date ? fmtShort(e.date) : '—'} · /${ptsText(+e.maxPoints || G.max())}${G.weight(e) > 1 ? ' ×' + G.weight(e) : ''}</small></th>`).join('')}<th class="center">${t('Average')}<small style="display:block;font-weight:500;color:var(--text-3)">${markUnit(scale)}</small></th>${showB ? `<th class="center">${t('Adj.')}</th><th class="center">${t('Bulletin')}</th><th>${t('Application')}</th><th>${t('Conduct')}</th>` : ''}</tr></thead>
        <tbody>${grades
          .map(
            ({ s, g }) =>
              `<tr><td class="sticky-col"><button class="btn ghost sm" style="padding:0 4px;font-weight:600" data-a="openStudent" data-id="${s.id}">${esc(s.name)}</button></td>${exams
                .map((e, j) => {
                  if (!G.sits(e, s.id)) return `<td class="score na">—</td>`;
                  const multi = G.usesBareme(e);
                  const val = scoreCellValue(e, s.id);
                  const sc = typeof val === 'number' ? val : null;
                  const fail = sc != null && sc < G.passMark(e.maxPoints);
                  return `<td class="score">${multi ? `<button class="btn sm ghost" style="min-width:58px;${fail ? 'color:var(--danger-text)' : ''}" data-a="gbOpenExam" data-id="${e.id}" title="${t('Marked per criterion')}">${val === '' ? '<span class="faint">·</span>' : esc(scoreCellText(e, s.id))}</button>` : `<input class="score-in ${fail ? 'fail' : ''} ${typeof val === 'string' && val ? 'st' : ''}" value="${esc(scoreCellText(e, s.id))}" data-key="gb:${e.id}:${s.id}" data-ex="${e.id}" data-sid="${s.id}" data-col="${j}" inputmode="decimal" aria-label="${esc(s.name + ' ' + e.title)}">`}</td>`;
                })
                .join(
                  '',
                )}<td class="avg ${g ? (g.pass ? 'pass' : 'fail') : ''}" data-avg="${s.id}">${showAvg(g ? (showB ? g.raw : g.final) : null)}</td>${
                showB
                  ? (() => {
                      const a = G.peekAdj(cid, s.id, gb.subjectId, per) || {};
                      return `<td class="center"><input class="cell" type="number" step="1" min="-10" max="10" value="${esc(a.value || '')}" data-adj="${s.id}" style="width:56px" data-key="adj:${s.id}"></td><td class="avg ${g ? (g.pass ? 'pass' : 'fail') : ''}" data-bul="${s.id}">${g ? g.bulletin : '—'}</td><td><select class="cell" data-rate="application" data-sid="${s.id}">${RATINGS.map(r => `<option ${a.application === r ? 'selected' : ''} value="${r}">${r || '—'}</option>`).join('')}</select></td><td><select class="cell" data-rate="conduite" data-sid="${s.id}">${RATINGS.map(r => `<option ${a.conduite === r ? 'selected' : ''} value="${r}">${r || '—'}</option>`).join('')}</select></td>`;
                    })()
                  : ''
              }</tr>`,
          )
          .join('')}</tbody>
        <tfoot><tr><td class="sticky-col">${t('Average')}</td>${exams
          .map(e => {
            const st = G.stats(e);
            return `<td class="center" data-eavg="${e.id}">${showMark(st.mean == null ? null : round1(st.mean), e.maxPoints)}</td>`;
          })
          .join('')}<td class="center" data-cavg>${showAvg(classAvg)}</td>${showB ? '<td colspan="4"></td>' : ''}</tr></tfoot>
      </table></div>
      <div class="row wrap mt-12 faint" style="font-size:12.5px;gap:14px"><span>${t('Type a score, or “a” = absent (counts 0), “i” = ill / excused (left out). Enter jumps down.')}</span><span>${t('Pass mark')}: ${G.passMark(scale)} / ${scale}</span><label class="check-row" style="min-height:0"><input type="checkbox" ${showB ? 'checked' : ''} data-c="gbBulletin" ${per === 'ALL' ? 'disabled' : ''}> ${t('Bulletin columns (adjustment, application, conduct)')}</label>
        <select class="select-inline input-sm" data-c="gbAvgMode" style="height:30px">${[
          ['equal', t('Each test counts equally')],
          ['points', t('Weighted by total points')],
          ['coefficient', t('Weighted by coefficient')],
        ]
          .map(([k, l]) => `<option value="${k}" ${S.settings.gradeAverage === k ? 'selected' : ''}>${l}</option>`)
          .join('')}</select></div>`
      }`;
    bindGbInputs(root, cid);
    keepHead(root);
  },
};

function bindGbInputs(root, cid) {
  const updRow = sid => {
    const g = G.periodGrade(cid, sid, gb.subjectId, gb.period);
    const showB = !!S.settings.gbBulletin && gb.period !== 'ALL';
    const a = $(`[data-avg="${sid}"]`, root);
    if (a) {
      a.textContent = showAvg(g ? (showB ? g.raw : g.final) : null);
      a.className = 'avg ' + (g ? (g.pass ? 'pass' : 'fail') : '');
    }
    const b = $(`[data-bul="${sid}"]`, root);
    if (b) {
      b.textContent = g ? g.bulletin : '—';
      b.className = 'avg ' + (g ? (g.pass ? 'pass' : 'fail') : '');
    }
    const all = studentsOf(cid)
        .map(s => G.periodGrade(cid, s.id, gb.subjectId, gb.period))
        .filter(Boolean),
      mean = all.length ? sum(all.map(x => x.final)) / all.length : null;
    $$('[data-cavg]', root).forEach(x => {
      x.textContent = showAvg(mean);
      x.style.color = x.closest('.kpi') && mean != null && mean < G.passMark(G.max()) ? 'var(--danger-text)' : '';
    });
    setText($('[data-below]', root), all.filter(x => !x.pass).length);
  };
  $$('.score-in', root).forEach(inp => {
    const save = () => {
      const e = S.exams.find(x => x.id === inp.dataset.ex);
      const p = parseTyped(inp.value, +e.maxPoints || G.max());
      if (!p) {
        inp.value = scoreCellText(e, inp.dataset.sid);
        toast(t('Enter a number, “a” (absent) or “i” (ill)'));
        return;
      }
      const r = G.result(e.id, inp.dataset.sid);
      r.status = p.status;
      r.points = p.points;
      r.criteria = {};
      delete r.ticks;
      inp.value = scoreCellText(e, inp.dataset.sid);
      inp.classList.toggle('fail', p.points != null && p.points < G.passMark(e.maxPoints));
      inp.classList.toggle('st', p.status === 'absent' || p.status === 'ill');
      commit({ render: false });
      updRow(inp.dataset.sid);
      const ea = $(`[data-eavg="${e.id}"]`, root);
      if (ea) {
        const st = G.stats(e);
        ea.textContent = showMark(st.mean == null ? null : round1(st.mean), e.maxPoints);
      }
    };
    inp.addEventListener('change', save);
    inp.addEventListener('focus', () => inp.select());
    inp.addEventListener('keydown', ev => markKeys(ev, '.score-in'));
  });
  $$('[data-adj]', root).forEach(inp =>
    inp.addEventListener('change', () => {
      const a = G.adjustment(cid, inp.dataset.adj, gb.subjectId, gb.period);
      a.value = clamp(Math.round(+inp.value || 0), -10, 10);
      commit({ render: false });
      updRow(inp.dataset.adj);
    }),
  );
  $$('[data-rate]', root).forEach(sel =>
    sel.addEventListener('change', () => {
      const a = G.adjustment(cid, sel.dataset.sid, gb.subjectId, gb.period);
      a[sel.dataset.rate] = sel.value;
      commit({ render: false });
    }),
  );
}

C.gbSubject = el => {
  gb.subjectId = el.value;
  rerender();
};

/* phone: what stands in the toolbar of the computer is one menu here */
A.gbView = el =>
  popMenu(el, [
    { title: t('Show marks as') },
    { label: t('Points'), icon: 'calc', on: !inPercent(), act: () => A.markView({ dataset: { v: 'points' } }) },
    { label: t('Percent'), icon: 'chart', on: inPercent(), act: () => A.markView({ dataset: { v: 'percent' } }) },
    ...(S.subjects.length > 1
      ? [
          { title: t('Subject') },
          { label: t('All subjects'), icon: 'layers', on: !gb.subjectId, act: () => C.gbSubject({ value: '' }) },
          ...S.subjects.map(s => ({ label: s.name, icon: 'book', on: gb.subjectId === s.id, act: () => C.gbSubject({ value: s.id }) })),
        ]
      : []),
    '-',
    { label: t('Export') + ' …', icon: 'download', act: () => setTimeout(() => A.gbMore(el), 0) },
  ]);

A.gbPeriod = el => {
  gb.period = el.dataset.v;
  rerender();
};

C.gbBulletin = el => {
  S.settings.gbBulletin = el.checked;
  commit();
};

C.gbAvgMode = el => {
  S.settings.gradeAverage = el.value;
  commit();
};

A.gbNewExam = el => newTestMenu(el, { classId: gb.classId });
A.gbOpenExam = el => go(`grades/${gb.classId}/exam/${el.dataset.id}`);

A.gbMore = el =>
  popMenu(el, [
    { label: t('Excel (.xlsx) — this view'), icon: 'sheet', act: () => exportGradebook('xlsx') },
    { label: t('CSV — this view'), icon: 'file', act: () => exportGradebook('csv') },
    { label: t('Print / PDF'), icon: 'print', act: () => exportGradebook('print') },
    { label: t('Fill in the school workbook…'), icon: 'sheet', act: () => openWorkbookFill() },
    '-',
    { title: t('Report with statistics') },
    ...REPORT_FORMATS()
      .filter(([f]) => f !== 'print')
      .map(([f, l, ic]) => ({
        label: l,
        icon: ic,
        act: () => exportReport(REPORTS.gradebook.build({ classId: gb.classId, period: gb.period || currentPeriod(gb.classId) }), f),
      })),
    { label: t('Student reports (one page each)'), icon: 'user', act: () => go(`reports/student/${gb.classId}/${gb.period || ''}`) },
  ]);

function gradebookRows() {
  const cid = gb.classId,
    per = gb.period;
  const exams = G.examsFor(cid, gb.subjectId, per);
  const showB = !!S.settings.gbBulletin && per !== 'ALL';
  const head = [
    t('Student'),
    ...exams.map(e => `${e.title} (/${e.maxPoints})`),
    t('Average') + ' /' + G.max(),
    ...(showB ? [t('Adj.'), t('Bulletin'), t('Application'), t('Conduct')] : []),
  ];
  const rows = studentsOf(cid).map(s => {
    const g = G.periodGrade(cid, s.id, gb.subjectId, per);
    const a = G.peekAdj(cid, s.id, gb.subjectId, per) || {};
    return [
      s.name,
      ...exams.map(e => (G.sits(e, s.id) ? scoreCellValue(e, s.id) : '—')),
      g ? G.rounded(showB ? g.raw : g.final) : '',
      ...(showB ? [a.value || 0, g ? g.bulletin : '', a.application || '', a.conduite || ''] : []),
    ];
  });
  return { head, rows, exams };
}

async function exportGradebook(kind) {
  const c = classOf(gb.classId);
  const { head, rows } = gradebookRows();
  const name = `${c.name}-${gb.period === 'ALL' ? t('Year') : gb.period}-${t('grades')}`;
  if (kind === 'print') {
    printHtml(
      `<h1>${esc(c.name)} — ${gb.period === 'ALL' ? t('Year') : gb.period}</h1><p style="color:#555">${t('Gradebook')} · ${fmtLong(todayISO())} · ${t('Pass mark')} ${G.passMark(G.max())}/${G.max()}</p><table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((v, i) => `<td class="${i ? 'num' : ''} ${i === head.length - 1 - (S.settings.gbBulletin && gb.period !== 'ALL' ? 4 : 0) && v !== '' && +v < G.passMark(G.max()) ? 'fail' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`,
      name,
    );
    return;
  }
  await exportRows([head, ...rows], name, c.name, { forceCsv: kind === 'csv' });
}
