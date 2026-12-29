/* Programme of a class: what is covered.

   Programmes: the official contents per class, what is covered, hours of the
   programme against the real lessons left, test rules, year plan from it. */
function progCoverage(c, p) {
  const cover = c.progCover || {};
  const out = {};
  const lessons = S.lessons.filter(l => l.classId === c.id && l.status !== 'cancelled');
  const plan = S.plans.find(x => x.classId === c.id);
  programmeItems(p).forEach(it => {
    if (cover[it.code]) {
      out[it.code] = { date: cover[it.code], manual: true };
      return;
    }
    const rx = new RegExp('(^|\\s)' + it.code.replace(/\./g, '\\.') + '(\\s|$|[.:)–-])');
    const l = lessons
      .filter(x => x.status === 'done' || x.date < todayISO())
      .find(x => rx.test(x.lessonRef || '') || rx.test(x.topic || ''));
    if (l) {
      out[it.code] = { date: l.date, lessonId: l.id };
      return;
    }
    const pi = plan?.items.find(x => x.done && rx.test(x.topic || ''));
    if (pi) out[it.code] = { date: pi.date, plan: true };
  });
  return out;
}

function lessonUnitsLeft(cid, from, to) {
  return sum(lessonDates(cid, from, to).map(lessonsUnits));
}

PAGES.programme = {
  title: args => (args[0] ? t('Programme') + ' · ' + classOf(args[0]).name : t('Programmes')),
  crumb: args => (args[0] ? t('Programmes') : ''),
  back: args => (args[0] ? 'programme' : null),
  render(root, [cid]) {
    const tc = teachingClasses();
    if (!cid) {
      root.innerHTML = `<div class="page-head"><div><p class="intro">${t('The programme of each class, what you have covered, and whether the hours fit the lessons you really have left.')}</p></div></div>
      <div class="grid auto">${
        tc
          .map(c => {
            const p = programmeFor(c);
            const cov = p ? progCoverage(c, p) : {};
            const n = p ? programmeItems(p).length : 0;
            const k = Object.keys(cov).length;
            return `<a class="card class-card" style="--c:${esc(c.color)}" href="#/programme/${c.id}"><div class="row"><span class="avatar" style="background:${esc(c.color)};color:#fff">${esc(initials(c.name))}</span><div class="grow"><div style="font-weight:700">${esc(c.name)}</div><div class="faint ellipsis" style="font-size:12.5px">${p ? esc(p.title) : t('No programme linked')}</div></div></div>${p ? `<div><div class="row between" style="font-size:12.5px"><span>${t('{a} of {b} contents covered', { a: k, b: n })}</span><span class="faint">${p.lessonsPerWeek} ${t('lessons/wk')}</span></div><div class="progress mt-8"><span style="width:${n ? Math.round((k / n) * 100) : 0}%"></span></div></div>` : `<span class="btn sm">${t('Choose programme')}</span>`}</a>`;
          })
          .join('') || emptyState('users', t('Create your classes first'))
      }</div>
      <div class="section-title">${t('Programmes')}</div><div class="card">${allProgrammes().length ? '' : emptyState('map', t('No programmes yet'), t('Add one from a text file: “# Title”, “## 1 Section (12 h)”, “- 1.1 Content”. A pack of templates can bring programmes too.'))}<div class="card-foot" style="justify-content:flex-start"><button class="btn sm" data-a="progAdd">${icon('upload', 'sm')}${t('Programme (.md, .txt)')}</button></div><div class="list">${allProgrammes()
        .map(
          p =>
            `<div class="list-row"><div class="grow"><div class="title">${esc(p.title)}</div><div class="sub">${t('{n} lessons/week', { n: p.lessonsPerWeek })}${programmeHours(p) ? ' · ' + t('{h} h in the programme', { h: programmeHours(p) }) : ''} · ${t('updated {d}', { d: p.updated })}</div></div></div>`,
        )
        .join('')}</div></div>`;
      return;
    }
    const c = S.classes.find(x => x.id === cid);
    if (!c) {
      root.innerHTML = emptyState('users', t('Class not found'));
      return;
    }
    const p = programmeFor(c);
    const pick = `<select class="select-inline" data-c="progPick" data-id="${c.id}"><option value="">${t('No programme')}</option>${allProgrammes()
      .map(x => `<option value="${x.id}" ${p?.id === x.id ? 'selected' : ''}>${esc(x.title)}</option>`)
      .join('')}</select>`;
    if (!p) {
      root.innerHTML =
        classSwitch(c.id, id => `#/programme/${id}`) +
        `<div class="page-head"><div class="row">${pick}</div></div><div class="card">${emptyState('map', t('No programme linked to {c}', { c: esc(c.name) }), t('Choose the programme above.'))}</div>`;
      return;
    }
    const y = getActiveYear();
    const today = todayISO();
    const cov = progCoverage(c, p);
    const pdf = S.files.find(f => f.programme === p.id || (f.classId === c.id && p.pdf.test(f.name)));
    const per = periodKeys(c.periodType);
    const curP = currentPeriod(c.id);
    const periodRows = per
      .map(k => {
        const pr = periodRange(c.id, k, y);
        if (!pr) return '';
        const left = lessonUnitsLeft(c.id, today > pr.start ? today : pr.start, pr.end);
        const all = lessonUnitsLeft(c.id, pr.start, pr.end);
        const ex = S.exams.filter(e => e.classId === c.id && e.period === k && !e.parentExamId && G.thisYear(e)).length;
        const need = p.minTests?.[c.periodType] || 0;
        const hrs = p.semester ? programmeHours(p, k) : 0;
        return `<tr ${k === curP ? 'class="on"' : ''}><td><strong>${k}</strong> <span class="faint">${fmtShort(pr.start)} – ${fmtShort(pr.end)}</span></td><td class="num">${all}</td><td class="num">${pr.end < today ? '—' : left}</td>${p.semester ? `<td class="num">${hrs || '—'}</td>` : ''}<td class="num" style="${need && ex < need && pr.end >= today ? 'color:var(--warn-text);font-weight:700' : ''}">${ex}${need ? ' / ' + need : ''}</td></tr>`;
      })
      .join('');
    const totalH = programmeHours(p);
    const yearUnits = lessonUnitsLeft(c.id, y.start, y.end);
    const comp = p.competences
      ? Object.entries(p.competences)
          .map(
            ([k, list]) =>
              `<div class="mb-12"><div class="section-title" style="margin:0 0 6px">${k}</div><table class="table compact"><tbody>${list.map(x => `<tr><td style="width:44px"><strong>${x.k}</strong></td><td>${esc(x.text)}</td><td class="num nowrap">${x.pts} P</td></tr>`).join('')}<tr><td></td><td class="faint">${t('Total')}</td><td class="num"><strong>${sum(list.map(x => x.pts))} P</strong></td></tr></tbody></table></div>`,
          )
          .join('')
      : '';
    root.innerHTML =
      classSwitch(c.id, id => `#/programme/${id}`) +
      `<div class="page-head"><div><h2>${esc(p.title)}</h2><p>${esc(p.intro || '')}</p></div><div class="toolbar">${pick}${pdf ? `<button class="btn" data-a="openFile" data-id="${pdf.id}">${icon('file', 'sm')}PDF</button>` : ''}<button class="btn primary" data-a="progPlan" data-id="${c.id}">${icon('map', 'sm')}${t('Year plan from the programme')}</button></div></div>
      <div class="grid c4 mb-16">
        <div class="card kpi"><span class="label">${t('Covered')}</span><span class="value">${Object.keys(cov).length} / ${programmeItems(p).length}</span><div class="progress mt-8"><span style="width:${Math.round((Object.keys(cov).length / Math.max(1, programmeItems(p).length)) * 100)}%"></span></div></div>
        <div class="card kpi"><span class="label">${t('Lessons per week')}</span><span class="value">${numText(round1(weeklyMinutes(c.id) / (+S.settings.period || 50)) || '—')}</span><span class="meta">${t('programme: {n}', { n: p.lessonsPerWeek })}</span></div>
        <div class="card kpi"><span class="label">${t('Lessons this year')}</span><span class="value">${yearUnits || '—'}</span><span class="meta">${totalH ? t('programme: {h} h', { h: totalH }) : t('holidays excluded')}</span></div>
        <div class="card kpi"><span class="label">${t('Tests required')}</span><span class="value">${p.minTests?.[c.periodType] ?? '—'}</span><span class="meta">${p.testsPerYear ? t('{n} per year', { n: p.testsPerYear }) : c.periodType === 'semester' ? t('per semester') : t('per trimester')}</span></div></div>
      ${weeklyMinutes(c.id) && round1(weeklyMinutes(c.id) / (+S.settings.period || 50)) !== p.lessonsPerWeek ? `<div class="callout warn mb-12">${icon('alert', 'sm')}<div>${t('Your timetable has {a} lessons a week for {c}; the programme plans {b}.', { a: round1(weeklyMinutes(c.id) / (+S.settings.period || 50)), b: p.lessonsPerWeek, c: esc(c.name) })}</div></div>` : ''}
      ${!S.timetable.some(s => s.classId === c.id) ? `<div class="callout mb-12">${icon('clock', 'sm')}<div>${t('Add {c} to your timetable to see the real number of lessons left.', { c: esc(c.name) })} <a href="#/timetable">${t('Timetable')}</a></div></div>` : ''}
      <div class="grid dash">
        <div>${p.sections
          .map(
            s =>
              `<div class="card mb-12"><div class="card-head"><h3>${esc(s.code)} · ${esc(s.title)}</h3>${s.hours ? `<span class="badge">${s.hours} h</span>` : ''}${s.period ? `<span class="badge outline">${s.period}</span>` : ''}</div><div class="list">${s.items
                .map(([code, text]) => {
                  const cv = cov[code];
                  return `<div class="list-row"><input type="checkbox" aria-label="${esc(code)} ${t('done')}" data-c="progTick" data-id="${c.id}" data-code="${esc(code)}" ${cv ? 'checked' : ''} ${cv && !cv.manual ? 'disabled' : ''}><div class="grow"><div style="font-size:13.5px"><span class="faint mono">${esc(code)}</span> ${esc(text)}</div>${cv ? `<div class="sub">${cv.lessonId ? `<a href="#" data-a="openLesson" data-id="${cv.lessonId}">${t('taught {d}', { d: fmtShort(cv.date) })}</a>` : cv.plan ? t('done in the year plan ({d})', { d: fmtShort(cv.date) }) : t('ticked {d}', { d: fmtShort(cv.date) })}</div>` : ''}</div></div>`;
                })
                .join(
                  '',
                )}</div>${s.notes?.length ? `<div class="card-foot faint" style="font-size:12.5px">${s.notes.map(n => `<div>• ${esc(n)}</div>`).join('')}</div>` : ''}</div>`,
          )
          .join('')}
          <div class="faint" style="font-size:12px">${t('A content counts as covered when you tick it, or when a past lesson has its code in “Lesson of the programme” or in the topic (e.g. “3.5 Math.random”).')}</div></div>
        <div><div class="card mb-16"><div class="card-head"><h3>${icon('calendar', 'sm')}${t('Lessons and tests per period')}</h3></div><div class="table-wrap" style="border:0"><table class="table compact"><thead><tr><th>${t('Period')}</th><th class="num">${t('Lessons')}</th><th class="num">${t('left')}</th>${p.semester ? `<th class="num">${t('h programme')}</th>` : ''}<th class="num">${t('Tests')}</th></tr></thead><tbody>${periodRows}</tbody></table></div></div>
          ${comp ? `<div class="card mb-16"><div class="card-head"><h3>${icon('target', 'sm')}${t('Competences and points')}</h3></div><div class="card-body">${comp}<div class="faint" style="font-size:12px">${t('Tests of this class are checked against this split.')}</div></div></div>` : ''}</div></div>`;
  },
};

A.progAdd = () => {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.md,.txt';
  inp.onchange = async () => {
    const f = inp.files[0],
      p = f && programmeFromText(await blobText(f), f.name);
    if (!f) return;
    if (!p) return void toast(t('No contents found: they need “## Section” and “- Content”.'));
    takeReference({ programmes: [p] });
    commit();
    toast(t('{n} contents added', { n: programmeItems(p).length }));
  };
  inp.click();
};

C.progPick = el => {
  const c = classOf(el.dataset.id);
  c.programme = el.value || 'none';
  commit();
};

C.progTick = el => {
  const c = S.classes.find(x => x.id === el.dataset.id);
  c.progCover ||= {};
  if (el.checked) c.progCover[el.dataset.code] = todayISO();
  else delete c.progCover[el.dataset.code];
  commit();
};

A.openFile = el => openViewer(el.dataset.id);

A.progPlan = async el => {
  const c = classOf(el.dataset.id);
  const p = programmeFor(c);
  const y = getActiveYear();
  const from = todayISO() > y.start ? todayISO() : y.start;
  if (!S.timetable.some(s => s.classId === c.id)) {
    toast(t('Add {c} to your timetable first', { c: c.name }));
    go('timetable');
    return;
  }
  const cov = progCoverage(c, p);
  const todo = p.sections.map(s => ({ ...s, items: s.items.filter(([code]) => !cov[code]) })).filter(s => s.items.length);
  const occ = [];
  const seen = new Set();
  lessonDates(c.id, from, y.end).forEach(o => {
    if (!seen.has(o.date)) {
      seen.add(o.date);
      occ.push(o);
    }
  });
  if (!occ.length || !todo.length) {
    toast(t('Nothing to plan — no lessons left or everything is covered.'));
    return;
  }
  const items = [];
  const assign = (secs, dates) => {
    const H = sum(secs.map(s => +s.hours || s.items.length));
    let i = 0;
    secs.forEach((s, si) => {
      const share =
        si === secs.length - 1 ? dates.length - i : Math.max(s.items.length, Math.round(((+s.hours || s.items.length) / H) * dates.length));
      const ds = dates.slice(i, i + share);
      i += ds.length;
      ds.forEach((o, k) => {
        const it = s.items[Math.min(s.items.length - 1, Math.floor((k * s.items.length) / ds.length))];
        items.push({
          id: uid(),
          date: o.date,
          topic: `${it[0]} ${it[1]}`,
          kind: 'lesson',
          hours: lessonsUnits(o),
          done: false,
          section: `${s.code} · ${s.title}`,
          notes: '',
        });
      });
    });
  };
  if (p.semester)
    periodKeys('semester').forEach(k => {
      const pr = periodRange(c.id, k, y);
      if (!pr) return;
      assign(
        todo.filter(s => s.period === k),
        occ.filter(o => o.date >= pr.start && o.date <= pr.end),
      );
    });
  else assign(todo, occ);
  const existing = S.plans.find(x => x.classId === c.id);
  const ok = await confirmBox(
    t('{n} lessons from {d} get a programme topic (hours of the programme spread over your real lessons). {e}', {
      n: items.length,
      d: fmtShort(from),
      e: existing ? t('Your existing year plan keeps its past entries; future entries are replaced.') : '',
    }),
    { title: t('Year plan from the programme'), ok: t('Create'), danger: false },
  );
  if (!ok) return;
  if (existing) {
    existing.items = [...existing.items.filter(i => !i.date || i.date < from || i.done), ...items];
    existing.items.sort(by(i => i.date || '9'));
  } else
    S.plans.push({
      id: uid(),
      classId: c.id,
      title: t('Year plan') + ' ' + y.name,
      items,
      created: new Date().toISOString(),
      fromProgramme: p.id,
    });
  commit();
  toast(t('Year plan ready — adjust it whenever you want.'));
  go('plans/' + c.id);
};
