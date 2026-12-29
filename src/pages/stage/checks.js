/* IFEN & stage: observed lessons, checks */
let stTab = 'overview';

const OBS_STEPS = () => [
  ['f11', t('F11')],
  ['lesson', t('Lesson')],
  ['feedback', t('Feedback')],
  ['actions', t('Actions')],
  ['apply', t('Applied')],
];

function obsPipeline(o) {
  const st = obsStage(o);
  const idx = { f11: 0, waiting: 1, feedback: 2, actions: 3, apply: 4, done: 5 }[st];
  const late = st === 'f11' && obsF11Due(o) && obsF11Due(o) < todayISO();
  return `<div class="pipeline">${OBS_STEPS()
    .map(
      ([k, l], i) =>
        `<span class="pipe-step ${i < idx ? 'done' : i === idx ? (late && i === 0 ? 'late' : 'now') : ''}">${i < idx ? icon('check', 'sm') : ''}${l}</span>`,
    )
    .join('')}</div>`;
}

function obsCard(o) {
  const l = obsLesson(o);
  const sc = l ? planScore(l) : null;
  const st = obsStage(o);
  const f11d = obsF11Due(o);
  const fs = F11_STATUS().find(x => x[0] === o.f11Status)?.[1] || '';
  const next = {
    f11: t('Write the F11 (due {d})', { d: f11d ? relDay(f11d) : '—' }),
    waiting: t('F11 sent — get ready for the lesson'),
    feedback: t('Write down the tutor’s feedback'),
    actions: t('Write the concrete actions'),
    apply: t('Apply the actions in your next lessons'),
    done: t('Completed'),
  }[st];
  return `<div class="card mb-12"><div class="card-head"><div style="min-width:0"><h3 class="ellipsis">${esc(o.title || t('Observed lesson'))}</h3><div class="sub">${o.classId ? classTag(o.classId) + ' · ' : ''}${o.date ? fmtLong(o.date) : t('No date')}${o.start ? ' · ' + o.start : ''}${o.person ? ' · ' + esc(o.person) : ''}</div></div><button class="btn sm" data-a="obsEdit" data-id="${o.id}">${icon('edit', 'sm')}<span class="hide-xs">${t('Feedback')}</span></button></div>
    <div class="card-body stack gap-12">${obsPipeline(o)}
      <div class="row wrap" style="font-size:13px;gap:14px"><span><span class="faint">${t('Next step')}:</span> <strong style="${st === 'f11' && f11d < todayISO() ? 'color:var(--danger-text)' : ''}">${esc(next)}</strong></span><span><span class="faint">F11:</span> ${esc(fs)}${o.f11SentAt ? ' · ' + t('sent {d}', { d: fmtShort(o.f11SentAt) }) : ''}</span>${sc ? `<span><span class="faint">${t('Plan check')}:</span> <span class="badge ${sc.ok === sc.total ? 'ok' : 'warn'}">${sc.ok}/${sc.total}</span></span>` : ''}</div>
      ${(o.actions || []).length ? `<div>${o.actions.map(a => `<div class="row" style="font-size:13px"><button class="icon-btn sm" data-a="obsToggleAction" data-id="${o.id}" data-act="${a.id}" style="color:${a.done ? 'var(--ok-text)' : 'var(--text-3)'}">${icon(a.done ? 'checkcircle' : 'circle', 'sm')}</button><span style="${a.done ? 'text-decoration:line-through;color:var(--text-3)' : ''}">${esc(a.text)}</span></div>`).join('')}</div>` : ''}
      <div class="row wrap"><button class="btn sm primary" data-a="obsF11" data-id="${o.id}">${icon('clipboard', 'sm')}${l ? t('Open F11') : t('Prepare F11')}</button><button class="btn sm" data-a="obsWord" data-id="${o.id}">${icon('download', 'sm')}${t('Word')}</button><button class="btn sm" data-a="obsPack" data-id="${o.id}" title="${t('F11, lesson plan, class list, seating plan and the lesson’s materials in one file')}">${icon('folder', 'sm')}${t('Visit pack')}</button>${o.f11Status !== 'sent' && o.f11Status !== 'ok' ? `<button class="btn sm" data-a="obsSent" data-id="${o.id}">${icon('mail', 'sm')}${t('Mark F11 as sent')}</button>` : ''}${(o.feedback || '').trim() ? `<button class="btn sm ghost" data-a="obsRules" data-id="${o.id}">${icon('layers', 'sm')}${t('Tips → my rules')}</button>` : ''}</div>
    </div></div>`;
}

/* ---------- Checks: is the IFEN / stage information still right? (scripts, no AI) ---------- */
function ifenChecks() {
  const out = [],
    today = todayISO(),
    tc = S.classes.find(c => c.training);
  const sess = tc ? S.lessons.filter(l => l.classId === tc.id && l.status !== 'cancelled') : [];
  const at = S.settings.ifenSyncedAt;
  if (!S.settings.ifenIcsUrl)
    out.push({ lv: 'warn', text: t('MyIFEN is not linked — sessions and drop boxes are not updated.'), act: 'ifenLink' });
  else if (!at || daysBetween(dayOf(at), today) > 7)
    out.push({
      lv: 'warn',
      text: at ? t('MyIFEN last updated {n} days ago.', { n: daysBetween(dayOf(at), today) }) : t('MyIFEN has never been updated.'),
      act: 'ifenSync',
    });
  if (S.settings.untisIcsUrl && (!S.settings.untisSyncedAt || daysBetween(dayOf(S.settings.untisSyncedAt), today) > 7))
    out.push({ lv: 'warn', text: t('WebUntis timetable not updated for more than a week.'), act: 'untisSync' });
  /* the same session twice */
  const seen = {};
  sess.forEach(l => {
    const k = l.date + l.start;
    if (seen[k] && (seen[k].ifenCode || '') === (l.ifenCode || ''))
      out.push({ lv: 'danger', text: t('IFEN session twice on {d} {s}.', { d: fmtShort(l.date), s: l.start }) });
    seen[k] = l;
  });
  /* sessions on days without school days do not exist at IFEN on Sundays; weekend = probably a time-zone error */
  sess
    .filter(l => weekdayOf(l.date) >= 6 && l.start)
    .forEach(l => out.push({ lv: 'warn', text: t('IFEN session on a weekend ({d}) — check the date.', { d: fmtShort(l.date) }) }));
  /* clashes with your own lessons */
  sess
    .filter(l => l.date >= today && l.date <= addDaysISO(today, 120) && l.start)
    .forEach(l => {
      occurrencesOn(l.date, { includeTraining: false })
        .filter(o => o.status !== 'cancelled' && mins(o.start) < mins(l.end) && mins(l.start) < mins(o.end))
        .forEach(o =>
          out.push({
            lv: 'warn',
            text: t('{d}: IFEN {s} overlaps your lesson {c} {a}–{b}.', {
              d: fmtShort(l.date),
              s: (l.ifenModule || '') + ' ' + l.start,
              c: classOf(o.classId).name,
              a: o.start,
              b: o.end,
            }),
            go: 'calendar',
          }),
        );
    });
  /* drop boxes where MyIFEN closes earlier than the Parcours */
  S.training
    .filter(x => x.type === 'deadline' && x.o2Due && x.o2Due > x.date && x.date >= today)
    .forEach(x =>
      out.push({
        lv: 'info',
        text: t('{w}: MyIFEN closes on {m}, the Parcours says {o} — the earlier date is used.', {
          w: x.extra || x.title,
          m: fmtShort(x.date),
          o: fmtShort(x.o2Due),
        }),
      }),
    );
  /* documents late */
  S.dossier
    .filter(d => !['sent', 'ok'].includes(d.status) && d.due && d.due < today)
    .forEach(d =>
      out.push({ lv: 'danger', text: t('Overdue: {t} (due {d}).', { t: d.title, d: fmtShort(d.due) }), go: 'training/documents' }),
    );
  /* training of your choice */
  const ch = S.training.filter(x => x.choice);
  const chH = sum(ch.map(x => +x.hours || 0));
  const tgt = +S.settings.choiceTarget || 0;
  if (tgt && ch.length && chH < tgt)
    out.push({
      lv: 'warn',
      text: t('Training of your choice: {h} h planned, {t} h required.', { h: round1(chH), t: tgt }),
      go: 'training/sessions',
    });
  /* observed lessons need an F11 */
  S.training
    .filter(x => x.type === 'observation' && x.date >= today && x.f11Status !== 'sent' && x.f11Due && x.f11Due < today)
    .forEach(x => out.push({ lv: 'danger', text: t('F11 for {t} was due {d}.', { t: x.title, d: fmtShort(x.f11Due) }) }));
  return out;
}

function ifenChecksCard() {
  const c = ifenChecks();
  const bad = c.filter(x => x.lv !== 'info');
  const row = x =>
    `<div class="check-row-i ${x.lv}">${icon(x.lv === 'danger' ? 'alert' : x.lv === 'info' ? 'info' : 'alert', 'sm')}<span class="grow">${esc(x.text)}</span>${x.act ? `<button class="btn sm" data-a="${x.act}">${x.act === 'ifenLink' ? t('Link') : t('Update')}</button>` : x.go ? `<a class="btn sm ghost" href="#/${x.go}">${t('Open')}</a>` : ''}</div>`;
  return `<div class="card mb-16"><div class="card-head"><h3>${icon(bad.length ? 'alert' : 'checkcircle', 'sm')}${t('Checks')}</h3><span class="sub">${bad.length ? t('{n} to look at', { n: bad.length }) : t('All good')}</span></div>${c.length ? `<div class="checks">${c.map(row).join('')}</div>` : `<div class="card-body faint" style="font-size:13px">${t('MyIFEN up to date, no clashes with your lessons, no late documents.')}</div>`}</div>`;
}
