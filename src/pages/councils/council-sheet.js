/* Class councils: form and sheet */
A.councilSheet = el => openCouncilSheet(el.dataset.id);

function openCouncilForm(id, preset = {}) {
  const k = id ? S.customDays.find(d => d.id === id) : null;
  formModal({
    title: k ? esc(councilTitle(k)) : t('New class council'),
    fields: [
      { k: 'classId', label: t('Class'), type: 'select', opts: () => classOpts(false), req: true },
      { k: 'start', label: t('Date'), type: 'date', req: true },
      { k: 'time', label: t('Start'), type: 'time' },
      { k: 'endTime', label: t('End'), type: 'time', hint: t('Empty = {n} min', { n: +S.settings.councilMinutes || 30 }) },
      { k: 'room', label: t('Room') },
      { k: 'notes', label: t('Notes'), type: 'textarea', rows: 3, span: true },
    ],
    value: k
      ? { ...k }
      : {
          classId: preset.classId || teachingClasses()[0]?.id || '',
          start: preset.start || todayISO(),
          time: '',
          endTime: '',
          room: '',
          notes: '',
        },
    onDelete: k
      ? () => {
          withUndo(t('Deleted'), () => {
            S.customDays = S.customDays.filter(d => d.id !== k.id);
          });
        }
      : null,
    onSave(d) {
      if (d.time && d.endTime && mins(d.endTime) <= mins(d.time)) {
        toast(t('End time must be after start time.'));
        return false;
      }
      const name = [t('Class council') + ' ' + classOf(d.classId).name, d.time, d.room].filter(Boolean).join(' · ');
      if (k) Object.assign(k, d, { name, end: d.start });
      else S.customDays.push({ id: uid(), kind: 'council', type: 'event', name, end: d.start, remarks: {}, ...d });
      commit();
      toast(t('Saved'));
    },
  });
}

/* the council sheet: every student with marks, average, absences — and your remark / flag for the meeting */
function openCouncilSheet(id) {
  const k = S.customDays.find(d => d.id === id);
  if (!k) return;
  k.remarks ||= {};
  const per = periodOf(k.start, k.classId),
    y = getActiveYear(),
    sts = studentsOf(k.classId),
    exams = G.examsFor(k.classId, '', per);
  const bank = (S.settings.commentBank || DEFAULT_COMMENTS()).slice(0, 14);
  const body = `<div class="faint mb-8" style="font-size:12.5px">${t('Click a phrase to add it to the remark you are typing:')}</div><div class="chip-strip mb-12">${bank.map(p => `<button type="button" class="chip xs" data-phrase="${esc(p)}">${esc(p)}</button>`).join('')}</div>
    <div class="table-wrap"><table class="table compact council-sheet"><thead><tr><th>${t('Student')}</th>${exams.map(e => `<th class="num" title="${esc(e.title)}">${esc(e.title.slice(0, 14))}</th>`).join('')}<th class="num">${t('Average')}</th><th class="num">${t('Abs.')}</th><th style="width:38%">${t('Remark for the council')}</th><th title="${t('Discuss')}">⚑</th></tr></thead><tbody>
    ${sts
      .map(s => {
        const g = G.periodGrade(k.classId, s.id, '', per);
        const ab = absenceCount(s.id, y?.start, k.start);
        const r = k.remarks[s.id] || {};
        return `<tr class="${g && !g.pass ? 'fail' : ''}"><td><strong>${esc(s.name)}</strong></td>${exams
          .map(e => {
            const rr = G.peek(e.id, s.id);
            return `<td class="num ex">${!G.sits(e, s.id) ? '—' : esc(String(statusText(rr) || (rr?.status === 'written' ? (G.score(e, rr) ?? '') : '')))}</td>`;
          })
          .join(
            '',
          )}<td class="num"><strong style="${g && !g.pass ? 'color:var(--danger-text)' : ''}">${g ? G.fmt(g.final) : '—'}</strong></td><td class="num abs" data-l="${esc(t('Abs.'))}">${ab.absent || ''}</td>
        <td><input class="remark-in" data-sid="${s.id}" value="${esc(r.text || '')}" placeholder="${g && !g.pass ? t('Why, and what could help?') : ''}"></td><td><input type="checkbox" data-flag="${s.id}" ${r.flag ? 'checked' : ''} title="${t('Discuss at the council')}"></td></tr>`;
      })
      .join('')}
    </tbody></table></div>
    <div class="field mt-12"><label>${t('General notes for this class')}</label><textarea rows="3" data-knotes>${esc(k.notes || '')}</textarea></div>`;
  let last = null,
    dirty = false;
  const m = modal({
    title: esc(`${councilTitle(k)} · ${per}`),
    sub: esc([fmtLong(k.start), k.time, k.room].filter(Boolean).join(' · ')),
    size: 'xl',
    body,
    sticky: true,
    guard: () => dirty,
    foot: `<button class="btn" data-rep>${icon('download', 'sm')}${t('Report')}</button><span class="spacer"></span><button class="btn" data-close>${t('Close')}</button><button class="btn primary" data-save>${t('Save')}</button>`,
  });
  const save = () => {
    $$('.remark-in', m.root).forEach(i => {
      const sid = i.dataset.sid;
      const f = $(`[data-flag="${sid}"]`, m.root).checked;
      if (i.value.trim() || f) k.remarks[sid] = { text: i.value.trim(), flag: f };
      else delete k.remarks[sid];
    });
    k.notes = $('[data-knotes]', m.root).value;
    dirty = false;
    commit();
  };
  ['input', 'change'].forEach(ev =>
    m.body.addEventListener(ev, () => {
      dirty = true;
    }),
  );
  $$('.remark-in', m.root).forEach(i => i.addEventListener('focus', () => (last = i)));
  $$('[data-phrase]', m.root).forEach(
    b =>
      (b.onclick = () => {
        const i = last || $('.remark-in', m.root);
        if (!i) return;
        i.value = (i.value.trim() ? i.value.trim().replace(/[.;,]?$/, '; ') : '') + b.dataset.phrase;
        dirty = true;
        i.focus();
      }),
  );
  $('[data-save]', m.root).onclick = () => {
    save();
    m.close('saved');
    toast(t('Saved'));
  };
  $('[data-rep]', m.root).onclick = e => {
    save();
    reportMenu(e.currentTarget, () => councilReport(k));
  };
}

const DEFAULT_COMMENTS = () => [
  t('works regularly'),
  t('good progress'),
  t('lacks regular work'),
  t('homework often missing'),
  t('participates well'),
  t('needs to participate more'),
  t('difficulties with the basics'),
  t('many absences'),
  t('disturbs the lessons'),
  t('can do better'),
  t('very good results'),
  t('support recommended'),
  t('motivated'),
  t('careless mistakes'),
];
