/* Year plans: importing */
A.planImport = el => {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.md,.markdown,.txt,.xlsx,.xls,.xlsm,.ods,.csv,.tsv';
  inp.onchange = async () => {
    const f = inp.files[0];
    if (!f) return;
    const [meta] = await addFiles([f], { classId: el.dataset.id, folder: 'Year plans' });
    importPlanFile(f, f.name, meta?.id, el.dataset.id);
  };
  inp.click();
};

A.planPaste = el =>
  formModal({
    title: t('Paste a year plan'),
    sub: t('Markdown, a table copied from Excel or Word, or simple lines like “15/09/2026 — Introduction”.'),
    size: 'wide',
    fields: [{ k: 'text', label: t('Plan'), type: 'textarea', rows: 14, span: true }],
    submit: t('Continue'),
    value: {},
    onSave(d) {
      const txt = d.text.includes('\t')
        ? d.text
            .split('\n')
            .map(l => '| ' + l.split('\t').join(' | ') + ' |')
            .join('\n')
        : d.text;
      setTimeout(() => importPlanFromText(txt, t('Pasted plan'), '', el.dataset.id), 30);
    },
  });

A.planGenerate = el => {
  const cid = el.dataset.id;
  const y = getActiveYear();
  const from = todayISO() > y.start ? todayISO() : y.start;
  if (!S.timetable.some(s => s.classId === cid)) {
    toast(t('Add {c} to your timetable first', { c: classOf(cid).name }));
    go('timetable');
    return;
  }
  const occ = lessonDates(cid, y.start, y.end);
  const seen = new Set();
  const items = occ
    .filter(o => !seen.has(o.date) && seen.add(o.date))
    .map(o => ({
      id: uid(),
      date: o.date,
      topic: o.topic || '',
      kind: 'lesson',
      hours: lessonsUnits(o),
      done: o.date < from && o.status === 'done',
      section: '',
      notes: '',
    }));
  S.plans.push({ id: uid(), classId: cid, title: t('Year plan') + ' ' + y.name, items, created: new Date().toISOString() });
  commit();
  toast(t('{n} lesson dates added — now fill in the topics.', { n: items.length }));
};

function importPlanFromText(text, name, fileId, cid) {
  const items = parsePlanText(text);
  planImportPreview(
    items,
    items.length
      ? t('{n} dated lines found.', { n: items.length })
      : t('No dates found. Lines need a date like 15/09/2026 or a table with a date column.'),
    name,
    fileId,
    cid,
    text,
  );
}

async function importPlanFromStored(fid) {
  const f = S.files.find(x => x.id === fid);
  const b = f && (await getBlob(fid));
  if (!b) return void toast(t('File not found'));
  return importPlanFile(b, f.name, fid, f.classId);
}

async function importPlanFile(blob, name, fileId, cid) {
  try {
    if (!['xlsx', 'xls', 'xlsm', 'ods', 'csv', 'tsv'].includes(extOf(name)))
      return importPlanFromText(await blobText(blob), name, fileId, cid);
    const r = await readPlanFile(new File([blob], name));
    planImportPreview(r.items, r.info, name, fileId, cid);
  } catch (e) {
    toast(errMsg(e));
  }
}

function planImportPreview(items, info, name, fileId, cid, md = '') {
  const undated = items.filter(i => !i.date).length;
  const preview = `<div class="callout ${items.length ? 'info' : 'warn'} mb-12">${icon(items.length ? 'checkcircle' : 'alert', 'sm')}<div>${esc(info)}${undated ? ' ' + t('{n} topics have no date.', { n: undated }) : ''}</div></div>${
    items.length
      ? `<div class="table-wrap" style="max-height:300px"><table class="table"><thead><tr><th>${t('Date')}</th><th>${t('Topic')}</th><th>${t('Type')}</th><th>✓</th></tr></thead><tbody>${items
          .slice(0, 60)
          .map(
            i =>
              `<tr><td class="nowrap">${i.date ? fmtShort(i.date) : '—'}</td><td>${esc(i.topic)}</td><td>${kindBadge(i.kind)}</td><td>${i.done ? '✓' : ''}</td></tr>`,
          )
          .join('')}</tbody></table></div>${items.length > 60 ? `<div class="faint mt-8">+${items.length - 60}</div>` : ''}`
      : ''
  }`;
  const has = c => !!planFor(c);
  /* the class comes from the page it was opened on, else from the file name or the first heading (“Jahresplan 3GIG.md”, “# 1TPEL”) —
     never silently the first class in the list */
  const guess = cid || classInText(name)?.cls?.id || classInText((String(md).match(/^#{1,3}\s+(.+)$/m) || [])[1])?.cls?.id || '';
  const title0 = name.replace(/\.\w+$/, '');
  const ex0 = guess ? planFor(guess) : null;
  formModal({
    title: t('Import year plan'),
    sub: esc(name),
    size: 'wide',
    submit: t('Import'),
    fields: [
      { k: 'classId', label: t('Class'), type: 'select', opts: () => classOpts(guess ? false : t('Choose the class…')), req: true },
      {
        k: 'mode',
        label: t('If the class already has a plan'),
        type: 'select',
        opts: [
          ['replace', t('Replace it')],
          ['append', t('Add to it')],
        ],
        show: d => has(d.classId),
      },
      {
        k: 'warn',
        type: 'info',
        show: d => has(d.classId) && d.mode === 'replace',
        html: `<div class="callout warn">${icon('alert', 'sm')}<div>${t('This class already has a year plan. It will be replaced — you can undo it right after.')}</div></div>`,
      },
      {
        k: 'schedule',
        label: t('Put undated topics onto my next lessons (from the timetable)'),
        type: 'check',
        span: true,
        show: () => undated > 0,
      },
      { k: 'from', label: t('Starting from'), type: 'date', show: d => d.schedule && undated > 0 },
      { k: 'pv', type: 'info', html: preview },
    ],
    value: {
      classId: guess,
      mode: ex0 && ex0.title !== title0 ? 'append' : 'replace',
      schedule: undated > 0 && !items.some(i => i.date),
      from: todayISO(),
    },
    onSave(d) {
      if (!items.length) {
        toast(t('Nothing to import'));
        return false;
      }
      if (!d.classId) {
        toast(t('Choose the class first'));
        return false;
      }
      syncStamp();
      const replaced = !!planFor(d.classId) && d.mode !== 'append';
      let plan = planFor(d.classId);
      if (plan && d.mode === 'append') plan.items.push(...items);
      else {
        if (plan) S.plans = S.plans.filter(p => p !== plan);
        plan = {
          id: uid(),
          classId: d.classId,
          title: name.replace(/\.\w+$/, ''),
          items,
          md,
          sourceFileId: fileId || '',
          created: new Date().toISOString(),
        };
        S.plans.push(plan);
      }
      if (d.schedule) scheduleUndated(plan, d.from || todayISO());
      commit();
      go('plans/' + d.classId);
      toastUndo(replaced ? t('Year plan replaced') : t('Year plan imported'), { ms: 12000 });
    },
  });
}

function scheduleUndated(plan, from) {
  const y = getActiveYear();
  const used = new Set(plan.items.filter(i => i.date).map(i => i.date));
  const dates = [...new Set(lessonDates(plan.classId, from, y.end).map(o => o.date))].filter(d => !used.has(d));
  let k = 0;
  plan.items
    .filter(i => !i.date)
    .forEach(i => {
      if (k < dates.length) i.date = dates[k++];
    });
  return k;
}
