/* The page about one student */
function openStudentProfile(sid) {
  recordRecent('student', sid);
  const s = S.students.find(x => x.id === sid);
  if (!s) return;
  const c = classOf(s.classId);
  const y = getActiveYear();
  const exams = S.exams.filter(e => e.classId === s.classId && G.sits(e, s.id)).sort(by(e => e.date || '9'));
  const abs = absenceCount(s.id, y.start, y.end);
  const notes = S.notes.filter(n => n.studentId === s.id).sort(by('created', -1));
  const handins = S.assignments.filter(a => a.classId === s.classId).sort(by('due', -1));
  const per = periodKeys(c.periodType).map(k => ({ k, g: G.periodGrade(s.classId, s.id, '', k) }));
  const files = filesOf('student:' + s.id).sort(by('added', -1));
  const fileGroups = [...new Set(files.map(f => f.handin?.title || ''))].map(x => [x, files.filter(f => (f.handin?.title || '') === x)]);
  const body = `
    <div class="grid c4 mb-16">
      ${per.map(p => `<div class="card kpi"><span class="label">${p.k}</span><span class="value" style="${p.g && !p.g.pass ? 'color:var(--danger-text)' : ''}">${showAvg(p.g?.final)}</span><span class="meta">${inPercent() ? '' : '/ ' + G.max()}</span></div>`).join('')}
      <div class="card kpi"><span class="label">${t('Absences')}</span><span class="value">${abs.absent + abs.excused}</span><span class="meta">${t('{n} late', { n: abs.late })}</span></div>${(() => {
        let pl = 0,
          mi = 0;
        S.lessons.forEach(l => {
          const v = l.participation?.[s.id];
          if (!v || l.date < y.start || l.date > y.end) return;
          if (v > 0) pl += v;
          else mi -= v;
        });
        return pl || mi
          ? `<div class="card kpi"><span class="label">${t('Participation')}</span><span class="value"><span style="color:var(--ok-text)">+${pl}</span> <span style="color:var(--danger-text)">−${mi}</span></span><span class="meta">${t('from teach mode')}</span></div>`
          : '';
      })()}
    </div>
    ${s.remarks ? `<div class="callout info mb-16">${icon('alert', 'sm')}<div>${esc(s.remarks)}</div></div>` : ''}
    <div class="section-title">${t('Marks')}</div>
    ${
      exams.length
        ? `<div class="table-wrap"><table class="table"><thead><tr><th>${t('Test')}</th><th>${t('Date')}</th><th>${t('Period')}</th><th class="num">${t('Score')}</th></tr></thead><tbody>${exams
            .map(e => {
              const r = G.peek(e.id, s.id);
              const sc = r ? (r.status === 'written' ? G.score(e, r) : null) : null;
              const st = r?.status || 'pending';
              return `<tr><td>${esc(e.title)}</td><td>${fmtShort(e.date)}</td><td>${e.period || ''}</td><td class="num">${st === 'written' && sc != null ? `<strong style="${sc < G.passMark(e.maxPoints) ? 'color:var(--danger-text)' : ''}">${showMark(sc, e.maxPoints)}</strong>${inPercent() ? '' : ` / ${ptsText(e.maxPoints)}`}` : st === 'absent' ? `<span class="st-pill st-absent">${t('Absent')}</span>` : st === 'ill' ? `<span class="st-pill st-ill">${t('Ill')}</span>` : '<span class="faint">—</span>'}</td></tr>`;
            })
            .join('')}</tbody></table></div>`
        : `<div class="faint">${t('No tests yet.')}</div>`
    }
    <div class="section-title">${t('Hand-ins')}</div>
    ${
      handins.length
        ? `<div class="row wrap">${handins
            .map(a => {
              const st = a.submissions[s.id]?.status || '';
              return `<span class="badge ${st === 'submitted' ? 'ok' : st === 'late' ? 'warn' : st === 'missing' ? 'danger' : st === 'excused' ? 'info' : ''}" title="${esc(a.title)}">${esc(mdPlain(a.title, 26))}: ${subLabel(st)}</span>`;
            })
            .join('')}</div>`
        : `<div class="faint">${t('No hand-ins yet.')}</div>`
    }
    ${files.length ? `<div class="section-title">${t('Files')}</div>${fileGroups.map(([title, list]) => `<div class="stu-files">${title ? `<div class="faint">${esc(title)} · ${fmtShort(dayOf(list[0].handin.at))}</div>` : ''}<div class="row wrap">${list.map(f => `<button class="chip" data-a="viewFile" data-id="${f.id}">${icon('file', 'sm')}${esc(f.name)}</button>`).join('')}</div></div>`).join('')}` : ''}
    ${TOUCH_ONLY ? `<div class="mt-12">${photoButton('student:' + s.id)}</div>` : ''}
    <div class="section-title">${t('Notes')} <button class="btn sm ghost" data-addnote>${icon('plus', 'sm')}${t('Add')}</button></div>
    ${notes.length ? `<div class="stack">${notes.map(n => `<div class="card pad" style="padding:12px;cursor:pointer" data-note="${n.id}"><div class="row between mb-8"><strong>${esc(n.title || '')}</strong>${importanceBadge(n.importance)}</div><div class="md" style="font-size:13px">${renderMarkdown(n.text)}</div><div class="faint" style="font-size:11.5px;margin-top:6px">${fmtDate(dayOf(n.created))}</div></div>`).join('')}</div>` : `<div class="faint">${t('No notes yet.')}</div>`}`;
  const m = modal({
    title: `<span class="row"><span class="avatar" style="background:${hashColor(s.name)};color:#fff">${esc(initials(s.name))}</span>${esc(s.name)}</span>`,
    sub: classTag(s.classId) + (s.email ? ` · <a href="mailto:${esc(s.email)}">${esc(s.email)}</a>` : ''),
    size: 'wide',
    body,
    foot: `<button class="btn" data-edit>${icon('edit', 'sm')}${t('Edit')}</button><button class="btn" data-srep>${icon('download', 'sm')}${t('Report')}</button><span class="spacer"></span><button class="btn primary" data-close>${t('Close')}</button>`,
  });
  $('[data-srep]', m.root).onclick = e =>
    reportMenu(e.currentTarget, () => REPORTS.student.build({ classId: s.classId, period: currentPeriod(s.classId), studentId: s.id }));
  $('[data-edit]', m.root).onclick = () => {
    m.close();
    openStudentForm(s.id);
  };
  $('[data-addnote]', m.root).onclick = () => {
    m.close();
    openNoteForm(null, { classId: s.classId, studentId: s.id });
  };
  $$('[data-note]', m.root).forEach(
    el =>
      (el.onclick = () => {
        m.close();
        openNoteForm(el.dataset.note);
      }),
  );
}

A.openStudent = el => openStudentProfile(el.dataset.id);
