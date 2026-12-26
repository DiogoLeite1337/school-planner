/* Form: hand-in, and who handed in */
function openAssignmentForm(id, preset = {}) {
  const a = id ? S.assignments.find(x => x.id === id) : null;
  if (!teachingClasses().length) {
    toast(t('Create a class first'));
    openClassForm(null);
    return;
  }
  const v = a
    ? { ...a, files: filesOf('assign:' + a.id).map(f => f.id) }
    : {
        title: '',
        classId: teachingClasses()[0].id,
        assigned: todayISO(),
        due: addDaysISO(todayISO(), 7),
        description: '',
        kind: 'homework',
        files: [],
        ...preset,
      };
  formModal({
    draftKey: 'assign:' + (id || 'new'),
    title: a ? t('Edit hand-in') : t('New hand-in'),
    sub: t('Track who handed in homework, projects or files.'),
    fields: [
      { k: 'title', label: t('Title'), req: true, span: true, ph: t('e.g. Exercise sheet 4 — loops') },
      { k: 'classId', label: t('Class'), type: 'select', opts: () => classOpts(false), req: true },
      {
        k: 'kind',
        label: t('Type'),
        type: 'select',
        opts: [
          ['homework', t('Homework')],
          ['project', t('Project')],
          ['exercise', t('Exercise')],
          ['document', t('Document / form')],
          ['other', t('Other')],
        ],
      },
      { k: 'assigned', label: t('Given on'), type: 'date' },
      { k: 'due', label: t('Due date'), type: 'date', req: true },
      { k: 'description', label: t('Instructions'), type: 'md', span: true, rows: 3 },
      { k: 'files', label: t('Attachments'), type: 'files', span: true },
    ],
    value: v,
    onDelete: a
      ? async () => {
          withUndo(t('Hand-in deleted'), () => {
            S.assignments = S.assignments.filter(x => x.id !== a.id);
          });
        }
      : null,
    onSave(d) {
      const { files, ...rest } = d;
      let x = a;
      if (!x) {
        x = { id: uid(), submissions: {}, created: new Date().toISOString() };
        S.assignments.push(x);
      }
      Object.assign(x, rest);
      applyAttachments('assign:' + x.id, x.classId, files);
      commit();
      toast(t('Hand-in saved'));
      if (!a) setTimeout(() => openAssignment(x.id), 50);
    },
  });
}

const SUB_CYCLE = ['', 'submitted', 'late', 'missing', 'excused'];

const subLabel = st =>
  ({ '': t('Pending'), submitted: t('Handed in'), late: t('Late'), missing: t('Missing'), excused: t('Excused') })[st || ''];

function openAssignment(id) {
  const a = S.assignments.find(x => x.id === id);
  if (!a) return;
  const draw = () => {
    const sts = studentsOf(a.classId);
    const c = st => sts.filter(s => (a.submissions[s.id]?.status || '') === st).length;
    return `<div class="row wrap gap-12 mb-12"><span class="badge ok">${c('submitted')} ${t('handed in')}</span><span class="badge warn">${c('late')} ${t('late')}</span><span class="badge danger">${c('missing')} ${t('missing')}</span><span class="badge info">${c('excused')} ${t('excused')}</span><span class="badge">${c('')} ${t('open')}</span></div>
    ${a.description ? `<div class="md card pad mb-12">${renderMarkdown(a.description)}</div>` : ''}
    <div class="row wrap mb-12">${handInChips('assign:' + a.id)}<button type="button" class="chip" data-a="hiUpload" data-to="assign:${a.id}">${icon('upload', 'sm')}${t('Add files of the students')}</button></div>
    <div class="muted mb-8" style="font-size:12.5px">${t('Tap a student to cycle: handed in → late → missing → excused → open.')}</div>
    ${
      sts.length
        ? `<div class="hand-grid">${sts
            .map(s => {
              const st = a.submissions[s.id]?.status || '';
              return `<button type="button" class="hand ${st}" data-sid="${s.id}"><span class="avatar sm" style="background:${hashColor(s.name)};color:#fff">${esc(initials(s.name))}</span><span class="grow"><div class="ellipsis" style="font-weight:600">${esc(s.name)}</div><div style="font-size:11.5px" class="muted">${subLabel(st)}${a.submissions[s.id]?.date ? ' · ' + fmtShort(a.submissions[s.id].date) : ''}</div></span></button>`;
            })
            .join('')}</div>`
        : `<div class="empty">${t('No students in this class yet.')}</div>`
    }`;
  };
  const m = modal({
    title: esc(a.title),
    sub: `${classTag(a.classId)} · ${t('Due')} ${fmtLong(a.due)} <span class="when ${dueClass(a.due)}">(${relDay(a.due)})</span>`,
    size: 'wide',
    body: draw(),
    foot: `<button class="btn" data-edit>${icon('edit', 'sm')}${t('Edit')}</button><button class="btn" data-missing>${icon('copy', 'sm')}<span class="hide-xs">${t('Copy missing names')}</span></button><span class="spacer"></span><button class="btn" data-allin>${t('Mark open as handed in')}</button><button class="btn primary" data-close>${t('Done')}</button>`,
  });
  const bind = () =>
    $$('[data-sid]', m.body).forEach(
      b =>
        (b.onclick = () => {
          const sid = b.dataset.sid;
          const cur = a.submissions[sid]?.status || '';
          const next = SUB_CYCLE[(SUB_CYCLE.indexOf(cur) + 1) % SUB_CYCLE.length];
          if (next) a.submissions[sid] = { status: next, date: todayISO() };
          else delete a.submissions[sid];
          commit();
          m.body.innerHTML = draw();
          bind();
        }),
    );
  bind();
  $('[data-edit]', m.root).onclick = () => {
    m.close();
    openAssignmentForm(a.id);
  };
  $('[data-allin]', m.root).onclick = () => {
    studentsOf(a.classId).forEach(s => {
      if (!a.submissions[s.id]?.status) a.submissions[s.id] = { status: a.due < todayISO() ? 'late' : 'submitted', date: todayISO() };
    });
    commit();
    m.body.innerHTML = draw();
    bind();
  };
  $('[data-missing]', m.root).onclick = () => {
    const names = studentsOf(a.classId)
      .filter(s => ['', 'missing'].includes(a.submissions[s.id]?.status || ''))
      .map(s => s.name)
      .join('\n');
    copyText(names);
  };
}

A.openAssign = el => openAssignment(el.dataset.id);
