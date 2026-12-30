/* Stage workbook */
const STAGE_STATUS = { 'to do': 'todo', done: 'ok', 'in progress': 'draft', check: 'check', 'not for me': 'skip', sent: 'sent' };

function shortTitle(s, n = 90) {
  const x = String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
  const m = x.match(/^(.{15,}?)\.(\s|$)/);
  const f = m && m[1].length <= n ? m[1] : x;
  if (f.length <= n) return f;
  const cut = f.slice(0, n - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), n - 20)) + '…';
}

function stageFragment(sheets) {
  const fr = newFrag('stage');
  const today = todayISO();
  const ongoing = [];
  let codiName = '',
    tutorShare = [];
  sheets.forEach(sh => {
    const rows = sh.rows;
    const title = rowText(rows[0]);
    let h = findHeader(rows, [/^deadline$/, /^task$/, /^who$/]);
    if (h >= 0) {
      // CoDi visit checklist
      const vm = title.match(/visite?\s*co ?di.*?[–-]\s*([A-ZÀ-Þ][\wÀ-ÿ]+).*?(\d{1,2})[./](\d{1,2})[./](\d{4})/i);
      if (vm) {
        codiName = vm[1];
        const vd = `${vm[4]}-${pad2(vm[3])}-${pad2(vm[2])}`;
        fr.observations.push({
          key: `codi-visit:${vd}`,
          title: t('CoDi visit ({n})', { n: vm[1] }),
          date: vd,
          person: vm[1],
          f11Due: addDaysISO(vd, -2),
          focus: t('Visit of the CoDi with your tutor, then feedback and a talk.'),
        });
      }
      const head = rows[h].map(cellStr);
      const iD = colOf(head, /^deadline$/),
        iT = colOf(head, /^task$/),
        iW = colOf(head, /^who$/),
        iF = colOf(head, /^form$/),
        iS = colOf(head, /send to|where/),
        iSrc = colOf(head, /^source$/),
        iSt = colOf(head, /^status$/),
        iN = colOf(head, /^notes$/),
        iNo = colOf(head, /^#$/);
      let section = '';
      rows.slice(h + 1).forEach(r => {
        const d = cellDate(r[iD]);
        const task = cellStr(r[iT]);
        if (!d && cellStr(r[0]) && !task) {
          section = cellStr(r[0]);
          return;
        }
        if (!d || !task) return;
        const st = STAGE_STATUS[cellStr(r[iSt]).toLowerCase()] || 'todo';
        if (st === 'skip') return;
        const notes = [
          task,
          [
            cellStr(r[iW]) && t('Who') + ': ' + cellStr(r[iW]),
            cellStr(r[iF]) && t('Form') + ': ' + cellStr(r[iF]),
            cellStr(r[iS]) && t('Where') + ': ' + cellStr(r[iS]),
            cellStr(r[iSrc]) && t('Source') + ': ' + cellStr(r[iSrc]),
          ]
            .filter(Boolean)
            .join(' · '),
          cellStr(r[iN]),
        ]
          .filter(Boolean)
          .join('\n\n');
        fr.tasks.push({
          key: `codi:${cellStr(r[iNo]) || task.slice(0, 30)}`,
          title: shortTitle(task),
          due: d,
          notes,
          category: 'training',
          priority: /key deadline/i.test(cellStr(r[iN])) ? 'high' : 'medium',
          done: st === 'ok',
          group: section,
          form: cellStr(r[iF]),
        });
      });
      return;
    }
    h = findHeader(rows, [/^date$/, /^type$/, /^what$/]);
    if (h >= 0) {
      // year timeline
      const head = rows[h].map(cellStr);
      const iD = colOf(head, /^date$/),
        iTy = colOf(head, /^type$/),
        iM = colOf(head, /^module/),
        iW = colOf(head, /^what$/),
        iDo = colOf(head, /what you have to do|to do|hand in/),
        iWh = colOf(head, /^where$/),
        iSt = colOf(head, /^status$/);
      rows.slice(h + 1).forEach(r => {
        const d = cellDate(r[iD]);
        const type = cellStr(r[iTy]).toLowerCase();
        const what = cellStr(r[iW]);
        if (!what) return;
        const st = STAGE_STATUS[cellStr(r[iSt]).toLowerCase()] || 'todo';
        if (st === 'skip' || type === 'holidays') return;
        const notes = [cellStr(r[iDo]), cellStr(r[iWh]) && t('Where') + ': ' + cellStr(r[iWh])].filter(Boolean).join('\n\n');
        const mod = cellStr(r[iM]);
        if (!d) {
          ongoing.push(`- [ ] **${mod ? mod + ' · ' : ''}${what}** — ${cellStr(r[iDo])}`);
          return;
        }
        if (type === 'session') {
          fr.training.push({
            key: `tl-session:${d}:${mod}`,
            type: 'course',
            title: `${mod} · ${what}`,
            date: d,
            start: '08:30',
            end: '11:30',
            hours: 3,
            status: d < today ? 'done' : 'planned',
            notes,
            fromTimeline: true,
            module: mod,
          });
          return;
        }
        if (type === 'visit') {
          const vd = d;
          if (!fr.observations.some(o => o.date === vd))
            fr.observations.push({
              key: `codi-visit:${vd}`,
              title: what,
              date: vd,
              person: codiName,
              f11Due: addDaysISO(vd, -2),
              focus: notes,
              approx: /\(.*(set by|april|mai|may)/i.test(what),
            });
          return;
        }
        const past = d < today;
        const status = st === 'check' ? (past ? 'sent' : 'todo') : st === 'ok' ? 'ok' : st === 'draft' ? 'draft' : 'todo';
        fr.dossier.push({
          key: `tl:${d}:${what.slice(0, 40)}`,
          title: `${mod && !what.startsWith(mod) ? mod + ' · ' : ''}${what}`,
          due: d,
          status,
          notes:
            notes +
            (st === 'check' && past ? '\n\n' + t('Imported as done because the date has passed — change it if it is not done.') : ''),
          kind: type,
        });
      });
      return;
    }
    h = findHeader(rows, [/^when$/, /^direction$/, /^what$/]);
    if (h >= 0) {
      // what to share with the tutor
      const head = rows[h].map(cellStr);
      const iWn = colOf(head, /^when$/),
        iDir = colOf(head, /^direction$/),
        iW = colOf(head, /^what$/),
        iWhy = colOf(head, /why|rule/);
      const who = (title.match(/^([A-ZÀ-Þ][\wÀ-ÿ]+(?:\s+[A-ZÀ-Þ][\wÀ-ÿ]+)?)/) || [])[1] || '';
      if (who) fr.settings.tutorName = who;
      rows.slice(h + 1).forEach(r => {
        const what = cellStr(r[iW]);
        if (!what) return;
        const d = cellDate(r[iWn]);
        const dir = cellStr(r[iDir]);
        tutorShare.push(`| ${d ? fmtShort(d) : '—'} | ${dir} | ${what.replace(/\|/g, '/')} | ${cellStr(r[iWhy]).replace(/\|/g, '/')} |`);
        if (/^[A-ZÀ-Þ][\w]+$/.test(dir) && d)
          fr.tasks.push({
            key: `tutor:${d}:${what.slice(0, 30)}`,
            title: t('Remind {p}: {w}', { p: dir, w: shortTitle(what, 70) }),
            due: d,
            notes: what + (cellStr(r[iWhy]) ? '\n\n' + cellStr(r[iWhy]) : ''),
            category: 'training',
            priority: 'low',
          });
      });
    }
  });
  if (codiName) fr.settings.codiName = codiName;
  if (ongoing.length) fr.notes.push({ key: 'stage-ongoing', title: t('Stage — all year (no fixed date)'), text: ongoing.join('\n') });
  if (tutorShare.length)
    fr.notes.push({
      key: 'stage-tutor-share',
      title: t('What to share with {p}', { p: fr.settings.tutorName || t('the tutor') }),
      text: `| ${t('When')} | ${t('Who')} | ${t('What')} | ${t('Why')} |\n|---|---|---|---|\n` + tutorShare.join('\n'),
    });
  return fr;
}
