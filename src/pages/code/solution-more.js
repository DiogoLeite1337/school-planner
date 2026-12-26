/* Code review: solution, menu, overview, export */
A.crSolution = el => {
  const r = curReview();
  if (!r.solutionFileId) {
    crPickSolution(r);
    return;
  }
  popMenu(el, [
    { title: r.solutionName || t('Solution') },
    { label: t('Replace…'), icon: 'upload', act: () => crPickSolution(r) },
    {
      label: t('Remove the solution'),
      icon: 'trash',
      act: async () => {
        await removeFile(r.solutionFileId);
        r.solutionFileId = '';
        r.solutionName = '';
        r.side = false;
        commit();
      },
    },
  ]);
};

/* a zip without any program is no solution */
async function solutionHasCode(files) {
  for (const f of files)
    try {
      if ((await readProjects(f, f.name)).projects.some(p => p.files.some(x => !x.broken))) return true;
    } catch {} // not a zip
  return false;
}

/* then = what goes on when the solution is there and read */
function crPickSolution(r, then) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.multiple = true;
  inp.accept = r.kind === 'scratch' ? '.sb3,.zip' : '.zip,.umz,.java';
  inp.onchange = async () => {
    const fs = [...inp.files];
    if (!fs.length) return;
    if (r.kind === 'scratch' && !(await Promise.all(fs.map(f => hasScratch(f, f.name)))).some(Boolean))
      return void toast(t('No Scratch project (.sb3) in this file.'));
    if (r.kind !== 'scratch' && !(await solutionHasCode(fs))) return void toast(t('No source files found'));
    await saveSolution(r, fs);
    commit();
    if (then) {
      await openReview(r);
      return then();
    }
    toast(t('Solution added — every project is now compared with it.'));
  };
  inp.click();
}

A.crMore = el => {
  const r = curReview(),
    code = r.kind !== 'scratch';
  popMenu(
    el,
    [
      code && {
        label: t('Code of {n} with my comments', { n: projName(r, CR.projects.find(p => p.name === crSel) || CR.projects[0]) }),
        icon: 'code',
        act: () => crSaveCode(CR.projects.filter(p => p.name === crSel)),
      },
      code && { label: t('Code of everybody with my comments'), icon: 'download', act: () => crSaveCode(CR.projects) },
      { label: t('Excel list'), icon: 'download', act: () => A.crExport() },
      ...(code && isMobile()
        ? [
            { label: t('Bigger code'), icon: 'plus', act: () => codeStep(1) },
            { label: t('Smaller code'), icon: 'minus', act: () => codeStep(-1) },
          ]
        : []),
      {
        label: t('Rename'),
        icon: 'edit',
        act: async () => {
          const v = await promptBox(t('Title'), r.title);
          if (v) {
            r.title = v;
            commit();
          }
        },
      },
      r.assignmentId
        ? { label: t('Update the hand-in list'), icon: 'inbox', act: () => crHandins(r) }
        : { label: t('Link a hand-in first (top left)'), icon: 'inbox', act: () => {} },
      {
        label: t('Copy remarks (all students)'),
        icon: 'copy',
        act: () => {
          const txt = CR.projects
            .map(p => {
              const s = projState(r, p.name);
              return `${s.studentId ? studentOf(s.studentId).name : p.name}: ${s.remark || '—'}${s.points !== '' && s.points != null ? ' (' + s.points + ' P)' : ''}`;
            })
            .join('\n');
          copyText(txt);
        },
      },
      code && {
        label: t('Ignore code most students share (starter files): {s}', { s: r.useBase ? t('on') : t('off') }),
        icon: 'layers',
        act: () => {
          r.useBase = !r.useBase;
          commit();
        },
      },
      '-',
      {
        label: t('Delete this review'),
        icon: 'trash',
        danger: true,
        act: () => A.crDelete(),
      },
    ].filter(Boolean),
  );
};

A.crDelete = async () => {
  const r = curReview();
  if (!(await confirmBox(t('Delete this review with its comments and its file? The files that are kept with the students stay.')))) return;
  await removeFile(r.fileId);
  if (r.solutionFileId) await removeFile(r.solutionFileId);
  S.reviews = S.reviews.filter(x => x.id !== r.id);
  commit();
  go('code');
};

/* the day of the correction says nothing about the day of the hand-in: “late” is up to the teacher */
function crHandins(r) {
  const a = S.assignments.find(x => x.id === r.assignmentId);
  if (!a) return;
  let n = 0;
  CR.projects.forEach(p => {
    const sid = projState(r, p.name).studentId;
    if (sid && !['submitted', 'late'].includes(a.submissions[sid]?.status)) {
      a.submissions[sid] = { status: 'submitted', date: dayOf(r.created) };
      n++;
    }
  });
  groupStudents(a.classId, a.classId === r.classId ? r.group || '' : '').forEach(s => {
    if (!a.submissions[s.id]?.status) a.submissions[s.id] = { status: 'missing', date: todayISO() };
  });
  commit();
  toast(t('{n} hand-ins marked; the others are marked missing.', { n }));
}

A.crOverview = () => {
  const r = curReview();
  const rows = CR.projects
    .map((p, i) => {
      const s = projState(r, p.name);
      const iss = projIssues(r, p);
      const sm = CR.sim[i];
      return `<tr class="click" data-a="crPickClose" data-p="${esc(p.name)}"><td><strong>${esc(s.studentId ? studentOf(s.studentId).name : '—')}</strong><div class="faint" style="font-size:12px">${esc(p.name)}</div></td><td class="num">${p.files.length}</td><td>${iss.filter(x => x.lvl === 'bad').length ? `<span class="badge danger">${iss.filter(x => x.lvl === 'bad').length}</span>` : ''} ${iss.filter(x => x.lvl === 'warn').length ? `<span class="badge warn">${iss.filter(x => x.lvl === 'warn').length}</span>` : ''}</td><td>${sm.j >= 0 ? `<span class="badge ${sm.flag ? 'danger' : ''}">${sm.same ? '=' : alikePercent(sm)} ${esc(CR.projects[sm.j].name)}</span>` : ''}</td><td class="num">${nComments(s) || ''}</td><td class="num">${esc(s.points ?? '')}</td><td class="center">${s.done ? icon('check', 'sm') : ''}</td></tr>`;
    })
    .join('');
  const m = modal({
    title: t('Overview'),
    sub: esc(r.title),
    size: 'xl',
    body: `<div class="table-wrap"><table class="table"><thead><tr><th>${t('Student')}</th><th class="num">${t('Files')}</th><th>${t('Problems')}</th><th>${t('Similar to')}</th><th class="num">${t('Comments')}</th><th class="num">${t('Points')}</th><th class="center">${t('Corrected')}</th></tr></thead><tbody>${rows}</tbody></table></div>`,
  });
  void m;
};

A.crPickClose = el => {
  modalStack.slice().forEach(m => m.close());
  crSel = el.dataset.p;
  crFile = '';
  rerender();
};

A.crExport = async () => {
  const r = curReview();
  const rows = [[t('Student'), t('Project'), t('Points'), t('Remark'), t('Comments'), t('Problems'), t('Similar to'), t('Corrected')]];
  CR.projects.forEach((p, i) => {
    const s = projState(r, p.name);
    const sm = CR.sim[i];
    rows.push([
      s.studentId ? studentOf(s.studentId).name : '',
      p.name,
      s.points ?? '',
      s.remark || '',
      p.files.flatMap(f => crEntries(s, f.path).map(e => `${f.name}:${e.n} ${crEntryText(e)}`)).join(' | '),
      projIssues(r, p)
        .filter(x => x.lvl !== 'info')
        .map(x => x.text)
        .join(' | '),
      sm.flag ? `${sm.same ? '=' : alikePercent(sm)} ${CR.projects[sm.j].name}` : '',
      s.done ? '✓' : '',
    ]);
  });
  groupStudents(r.classId, r.group || '')
    .filter(s => !CR.projects.some(p => projState(r, p.name).studentId === s.id))
    .forEach(s => rows.push([s.name, '—', '', t('No hand-in'), '', '', '', '']));
  await exportRows(rows, r.title.replace(/[^\w-]+/g, '_'), t('Review'));
};
