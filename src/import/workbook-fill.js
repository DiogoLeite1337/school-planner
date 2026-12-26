/* Fills in the workbook of the school */
async function planWorkbookFill(buf, opts) {
  const { X, wb } = await openWorkbook(new Blob([buf]), { cellFormula: true });
  const plan = { sheets: [], skipped: [], counts: { marks: 0, comps: 0, adj: 0, abs: 0, changed: 0 } };
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (!ws || !ws['!ref']) continue;
    const range = X.utils.decode_range(ws['!ref']);
    const rows = sheetRows(X, ws);
    const g = parseGradebookSheet({ name, rows });
    if (!g.blocks.length) continue;
    const cls = matchClass(g.cls) || matchClass(name);
    if (!cls) {
      plan.skipped.push(t('{s}: no class “{c}” in the planner', { s: name, c: g.cls }));
      continue;
    }
    const ref = (i, j) => colLetter(range.s.c + j) + (range.s.r + i + 1);
    const cur = (i, j) => {
      const c = ws[ref(i, j)];
      return c ? { v: c.v, f: !!c.f } : null;
    };
    const edits = [];
    const ck = g.cls;
    const put = (i, j, v, kind) => {
      if (j < 0 || v == null || v === '') return;
      const c = cur(i, j);
      if (c?.f) return; // never over a formula
      if (c && c.v != null && c.v !== '' && (typeof v === 'number' ? Math.abs(+c.v - v) < 1e-9 : String(c.v).trim() === String(v).trim()))
        return; // already there
      edits.push({ ref: ref(i, j), value: v, was: c?.v ?? null, kind });
    };
    for (const b of g.blocks) {
      const p = b.period,
        studs = b.studs.map(s => ({ ...s, st: studentByName(cls.id, s.last, s.first, s.nth) }));
      studs
        .filter(s => !s.st)
        .forEach(s => plan.skipped.push(t('{c}: {n} is not in the planner', { c: cls.name, n: `${s.last} ${s.first}` })));
      // test columns: their own imported test first, then the planner's other tests of this period in date order
      if (opts.marks) {
        const byCol = b.tests.map(h => S.exams.find(e => e.classId === cls.id && e.importKey === `gb:${ck}:${p}:${h}`) || null);
        const extra = G.examsFor(cls.id, '', p).filter(e => !String(e.importKey || '').startsWith('gb:'));
        let k = 0;
        // a column is free when the workbook has no marks in it yet
        byCol.forEach((e, ti) => {
          if (!e && k < extra.length && !studs.some(s => s.tests[ti] != null)) byCol[ti] = extra[k++];
        });
        if (k < extra.length)
          plan.skipped.push(t('{c} {p}: {n} tests without a free “Test” column', { c: cls.name, p, n: extra.length - k }));
        byCol.forEach((e, ti) => {
          if (!e) return;
          const j = b.at.tests[ti];
          const sc = +e.maxPoints && +b.max && +e.maxPoints !== +b.max ? +b.max / +e.maxPoints : 1;
          const absent = studs.filter(s => s.st && G.peek(e.id, s.st.id)?.status === 'absent');
          if (absent.length)
            plan.skipped.push(
              t('{c} {p}, {e}: absent, the cell stays as it is: {n}', {
                c: cls.name,
                p,
                e: e.title,
                n: absent.map(s => s.st.name).join(', '),
              }),
            );
          studs.forEach(s => {
            if (!s.st || !G.sits(e, s.st.id)) return;
            const r = G.peek(e.id, s.st.id);
            if (!r || r.status !== 'written') return;
            const v = G.score(e, r);
            if (v == null || isNaN(v)) return;
            const n = edits.length;
            put(s.row, j, Math.round(v * sc * 100) / 100, 'mark');
            if (edits.length > n) plan.counts.marks++;
          });
        });
      }
      if (opts.comps && b.at.comps.length) {
        const e = S.exams.find(x => x.classId === cls.id && x.importKey === `gb:${ck}:${p}:comp`);
        if (e)
          studs.forEach(s => {
            if (!s.st) return;
            const r = G.peek(e.id, s.st.id);
            if (!r) return;
            b.at.comps.forEach((j, ci) => {
              const v = r.criteria?.['K' + (ci + 1)];
              if (v === '' || v == null || isNaN(+v)) return;
              const n = edits.length;
              put(s.row, j, +v, 'comp');
              if (edits.length > n) plan.counts.comps++;
            });
          });
      }
      if (opts.adj)
        studs.forEach(s => {
          if (!s.st) return;
          const a =
            G.peekAdj(cls.id, s.st.id, '', p) ||
            S.adjustments.find(x => x.classId === cls.id && x.studentId === s.st.id && x.period === p && G.thisYear(x));
          if (!a) return;
          const n = edits.length;
          if (b.at.app >= 0 && a.value != null && a.value !== '' && !isNaN(+a.value) && (+a.value !== 0 || cur(s.row, b.at.app)?.v != null))
            put(s.row, b.at.app, +a.value, 'adj');
          if (b.at.cond >= 0 && a.conduite) put(s.row, b.at.cond, a.conduite, 'adj');
          if (edits.length > n) plan.counts.adj++;
        });
      if (opts.abs && b.at.abs >= 0) {
        const pr = periodRange(cls.id, p);
        if (pr)
          studs.forEach(s => {
            if (!s.st) return;
            const a = absenceCount(s.st.id, pr.start, pr.end).absent;
            if (!a) return;
            const n = edits.length;
            put(s.row, b.at.abs, a, 'abs');
            if (edits.length > n) plan.counts.abs++;
          });
      }
    }
    edits.forEach(e => {
      if (e.was != null && e.was !== '') plan.counts.changed++;
    });
    if (edits.length) plan.sheets.push({ name, cls: cls.name, edits });
  }
  return plan;
}

async function applyWorkbookFill(buf, plan) {
  const ents = await unzip(buf);
  const get = n => ents.find(e => e.name === n);
  const wbXml = new TextDecoder().decode(get('xl/workbook.xml').data);
  const rels = new TextDecoder().decode(get('xl/_rels/workbook.xml.rels').data);
  const target = name => {
    const sm = [...wbXml.matchAll(/<sheet\b[^>]*>/g)]
      .map(m => m[0])
      .find(tag => xd((tag.match(/\bname="([^"]*)"/) || [])[1] || '') === name);
    if (!sm) return null;
    const rid = (sm.match(/\br:id="([^"]+)"/) || sm.match(/\bid="([^"]+)"/))[1];
    const rel = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map(m => m[0]).find(tag => tag.includes(`Id="${rid}"`));
    if (!rel) return null;
    const tg = rel.match(/Target="([^"]+)"/)[1];
    return tg.startsWith('/') ? tg.slice(1) : 'xl/' + tg.replace(/^\.\//, '');
  };
  let written = 0,
    formulas = 0;
  for (const sh of plan.sheets) {
    const path = target(sh.name);
    const ent = path && get(path);
    if (!ent) continue;
    let xml = new TextDecoder().decode(ent.data);
    for (const e of sh.edits) {
      const r = xlsxSetCell(xml, e.ref, e.value);
      if (r.done) {
        xml = r.xml;
        written++;
      } else if (r.formula) formulas++;
    }
    ent.data = enc8(xml);
  }
  // averages and results are formulas: recalculated when the file is opened
  const w = get('xl/workbook.xml');
  w.data = enc8(xlsxRecalc(wbXml));
  const files = ents
    .filter(e => !e.name.endsWith('/'))
    .sort((a, b) => (a.name === '[Content_Types].xml' ? -1 : b.name === '[Content_Types].xml' ? 1 : 0));
  const blob = await zipPack(
    files.map(e => ({ name: e.name, data: e.data })),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  return { blob, written, formulas };
}

/* ---- dialog ---- */
function openWorkbookFill() {
  const m = modal({
    title: t('Fill in the school workbook'),
    size: 'md',
    sub: t(
      'Choose your school’s gradebook workbook (the one you imported, e.g. Marks_26_27). The planner writes its marks into the right cells and keeps the layout and formulas.',
    ),
    body: `<div class="stack gap-12">
      <label class="drop" data-dropzone style="display:block;text-align:center;padding:18px;border:2px dashed var(--border-strong);border-radius:12px;cursor:pointer">${icon('sheet')}<div data-wf-name>${t('Choose the workbook (.xlsx)')}</div><input type="file" accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden data-wf-file></label>
      <div class="stack" style="gap:4px">
        <label class="check-row"><input type="checkbox" data-wf="marks" checked> ${t('Test marks')}</label>
        <label class="check-row"><input type="checkbox" data-wf="comps" checked> ${t('Competence points')}</label>
        <label class="check-row"><input type="checkbox" data-wf="adj" checked> ${t('Application and conduct')}</label>
        <label class="check-row"><input type="checkbox" data-wf="abs"> ${t('Absences (lessons marked absent in the planner)')}</label>
      </div>
      <div data-wf-out></div></div>`,
    foot: `<span class="spacer"></span><button class="btn" data-close>${t('Close')}</button><button class="btn primary" data-wf-save disabled>${icon('download', 'sm')}${t('Save filled workbook')}</button>`,
  });
  let file = null,
    buf = null,
    plan = null;
  const out = $('[data-wf-out]', m.root),
    save = $('[data-wf-save]', m.root);
  const opts = () => Object.fromEntries($$('[data-wf]', m.root).map(c => [c.dataset.wf, c.checked]));
  const refresh = async () => {
    if (!buf) return;
    out.innerHTML = `<div class="faint">${t('Reading…')}</div>`;
    try {
      plan = await planWorkbookFill(buf, opts());
    } catch (e) {
      console.error(e);
      out.innerHTML = `<div class="callout danger">${icon('alert', 'sm')}<div>${esc(t('This workbook could not be read: {e}', { e: String(e?.message || e) }))}</div></div>`;
      save.disabled = true;
      return;
    }
    const n = plan.sheets.reduce((a, s) => a + s.edits.length, 0);
    save.disabled = !n;
    out.innerHTML =
      !plan.sheets.length && !plan.skipped.length
        ? `<div class="callout warn">${icon('alert', 'sm')}<div>${t('No gradebook sheets with student lists were found in this file.')}</div></div>`
        : `${n ? `<div class="callout ok">${icon('check', 'sm')}<div><strong>${t('{n} cells to fill', { n })}</strong><div>${[plan.counts.marks && t('{n} marks', { n: plan.counts.marks }), plan.counts.comps && t('{n} competence points', { n: plan.counts.comps }), plan.counts.adj && t('{n} application / conduct', { n: plan.counts.adj }), plan.counts.abs && t('{n} absences', { n: plan.counts.abs })].filter(Boolean).join(' · ')}${plan.counts.changed ? ' · ' + t('{n} different from the file (the planner wins)', { n: plan.counts.changed }) : ''}</div></div></div>` : `<div class="callout info">${icon('check', 'sm')}<div>${t('The workbook already has everything the planner knows.')}</div></div>`}
        ${plan.sheets.length ? `<div class="table-wrap mt-8"><table class="table compact"><thead><tr><th>${t('Sheet')}</th><th>${t('Class')}</th><th class="num">${t('Cells')}</th></tr></thead><tbody>${plan.sheets.map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.cls)}</td><td class="num">${s.edits.length}</td></tr>`).join('')}</tbody></table></div>` : ''}
        ${
          plan.skipped.length
            ? `<details class="mt-8"><summary class="faint">${t('{n} notes', { n: plan.skipped.length })}</summary><ul class="faint" style="font-size:12.5px;margin:6px 0 0;padding-left:18px">${plan.skipped
                .slice(0, 60)
                .map(x => `<li>${esc(x)}</li>`)
                .join('')}</ul></details>`
            : ''
        }`;
  };
  const takeWb = async f => {
    if (!f) return; // the window for choosing was closed: the file from before stays
    if (!/\.xls[xm]$/i.test(f.name)) return void toast(t('Please choose an .xlsx file. Save an older file in Excel as .xlsx first.'));
    file = f;
    $('[data-wf-name]', m.root).textContent = file.name;
    buf = await file.arrayBuffer();
    refresh();
  };
  $('[data-wf-file]', m.root).onchange = e => takeWb(e.target.files?.[0]);
  fileDropZone($('[data-dropzone]', m.root), fs => takeWb(fs.find(f => /\.xlsx?$/i.test(f.name)) || fs[0]));
  $$('[data-wf]', m.root).forEach(c => (c.onchange = refresh));
  save.onclick = async () => {
    if (!plan || !buf) return;
    save.disabled = true;
    try {
      const r = await applyWorkbookFill(buf, plan);
      const ext = extOf(file.name) === 'xlsm' ? '.xlsm' : '.xlsx'; // with macros it has to keep its ending, else Excel refuses it
      const name = file.name.replace(/\.(xlsx|xlsm)$/i, '') + ' - ' + t('filled') + ' ' + todayISO() + ext;
      await downloadBlob(r.blob, name);
      toast(t('{n} cells filled in {f}', { n: r.written, f: name }), { ms: 6000 });
      m.close('done');
    } catch (e) {
      console.error(e);
      toast(t('Could not write the workbook: {e}', { e: String(e?.message || e) }));
      save.disabled = false;
    }
  };
}
