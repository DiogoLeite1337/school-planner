/* Code review: what the buttons and fields do */
A.crMissing = () => {
  const r = curReview();
  const have = new Set(CR.projects.map(p => projState(r, p.name).studentId));
  const g = classGroups(r.classId).length ? r.group || '' : '';
  modal({
    title: t('No hand-in'),
    size: 'sm',
    body: `<div class="list">${studentsOf(r.classId)
      .filter(s => !have.has(s.id) && inGroup(s, g))
      .map(s => `<div class="list-row"><div class="title">${esc(s.name)}</div></div>`)
      .join('')}</div>`,
  });
};

A.crJump = el => {
  const { f, n } = el.dataset,
    find = () => $$('#view .cr-ln[data-n]').find(x => x.dataset.f === f && x.dataset.n === n);
  if (!find()) {
    crFile = f;
    rerender();
  }
  let ln = find();
  if (!ln) ln = $$('#view .cr-note').find(x => x.dataset.f === f && x.dataset.n === n);
  if (!ln) return; // the line can be hidden by a filter; its comment is always there
  ln.scrollIntoView({ block: 'center', behavior: noMotion() ? 'auto' : 'smooth' });
  ln.classList.add('flash');
  setTimeout(() => ln.classList.remove('flash'), 1400);
};

/* the next student starts with all files; who looks at the UML or the checks stays there */
const crFileNext = () => ([UML_TAB, CHECK_TAB, STAGE_TAB].includes(crFile) ? crFile : '');

C.crGo = el => {
  crSel = el.value;
  crFile = crFileNext();
  rerender();
};

C.crSide = el => {
  curReview().side = el.checked;
  commit();
};

/* which files count: by file name for the whole class, or one by one (Source Printer: “Choose content”) */
A.crFiles = () => {
  const r = curReview();
  const skip = new Set(r.skip || []);
  const names = new Map();
  CR.projects.forEach(p =>
    p.files.forEach(f => {
      if (!names.has(f.name)) names.set(f.name, []);
      names.get(f.name).push(skipKey(p, f));
    }),
  );
  const m = modal({
    title: t('Files to show and print'),
    size: 'wide',
    body: '<div data-cf></div>',
    foot: `<button class="btn" data-all>${t('All files')}</button><span class="spacer"></span><button class="btn primary" data-close>${t('Done')}</button>`,
  });
  const box = $('[data-cf]', m.root);
  const rows = [...names].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const draw = () => {
    const open = new Set($$('details[open]', box).map(d => d.dataset.p));
    box.innerHTML = `<div class="section-title" style="margin-top:0">${t('For the whole class')}</div><div class="row wrap gap-12">${rows
      .map(([n, k], i) => {
        const on = k.filter(x => !skip.has(x)).length;
        return `<label class="check-row"><input type="checkbox" data-n="${i}" ${on ? 'checked' : ''} data-part="${on && on < k.length ? 1 : ''}"> ${esc(n)} <span class="faint">${on}/${k.length}</span></label>`;
      })
      .join('')}</div>
      <div class="section-title">${t('One by one')}</div>${CR.projects
        .map((p, i) => {
          const on = p.files.filter(f => !skip.has(skipKey(p, f))).length;
          return `<details class="fold" data-p="${i}" ${open.has(String(i)) ? 'open' : ''}><summary><span class="fold-title ellipsis">${esc(projName(r, p))}</span><span class="fold-info" style="visibility:visible">${on}/${p.files.length}</span>${icon('right', 'sm')}</summary><div class="fold-body fold-pad stack">${p.files.map((f, j) => `<label class="check-row" style="align-items:flex-start"><input type="checkbox" data-pf="${i}:${j}" ${skip.has(skipKey(p, f)) ? '' : 'checked'}> <span style="overflow-wrap:anywhere">${esc(f.name)}<br><span class="faint" style="font-size:12px">${esc(f.path)}</span></span></label>`).join('')}</div></details>`;
        })
        .join('')}`;
    $$('[data-part="1"]', box).forEach(x => {
      x.indeterminate = true;
    });
  };
  const save = () => {
    r.skip = [...skip];
    draw();
    commit();
  };
  box.onchange = e => {
    const x = e.target;
    if (x.dataset.n) names.get(rows[+x.dataset.n][0]).forEach(k => (x.checked ? skip.delete(k) : skip.add(k)));
    else {
      const [i, j] = x.dataset.pf.split(':');
      const p = CR.projects[+i],
        k = skipKey(p, p.files[+j]);
      if (x.checked) skip.delete(k);
      else skip.add(k);
    }
    save();
  };
  $('[data-all]', m.root).onclick = () => {
    skip.clear();
    save();
  };
  draw();
};

const curReview = () => reviewOf(route.args[0]);

C.crGroup = el => {
  const r = curReview();
  r.group = el.value;
  commit();
};

C.crClass = el => {
  const r = curReview();
  r.classId = el.value;
  if (reviewExam(r) && reviewExam(r).classId !== r.classId) r.examId = ''; // a test of the class before
  r.group = r.classId ? latestGroup(r.classId) : '';
  Object.values(r.projects).forEach(p => {
    if (p.studentId && studentOf(p.studentId).classId !== r.classId) p.studentId = '';
  });
  commit();
};

C.crAssign = el => {
  const r = curReview();
  r.assignmentId = el.value;
  commit();
};

C.crExam = async el => {
  const r = curReview(),
    marked = Object.values(r.projects).some(st => Object.values(st.crit || {}).some(hasPoints));
  if (marked && reviewExam(r) && el.value !== r.examId) {
    const ok = await confirmBox(t('The points per question belong to the test “{x}”. With another test they are deleted.', { x: reviewExam(r).title }), { ok: t('Change the test') }); // prettier-ignore
    if (!ok) return rerender();
  }
  const link = id => {
    r.examId = id;
    onlyOwnCriteria(r);
    dropGuessedTotals(r);
    if (crReady(r)) ckLinkAll(r);
    const e = reviewExam(r);
    if (e && !r.classId) r.classId = e.classId;
    commit();
  };
  if (el.value === '__file') {
    rerender();
    return examFromBareme({ classId: r.classId, title: r.title, date: dayOf(r.created) }, e => link(e.id));
  }
  if (el.value !== '__new') return link(el.value);
  rerender(); // the list shows the old choice again while the form is open
  openExamForm(null, {
    classId: r.classId,
    date: dayOf(r.created),
    title: r.title,
    onSaved: e => link(e.id),
  });
};

/* points of one question, with a comma or a point, not more than the barème allows */
C.crCrit = el => {
  const r = curReview(),
    b = reviewCriteria(r).find(x => x.id === el.dataset.b);
  const v = el.value.trim();
  const p = v ? parseScoreInput(v, +b.max) : { points: '' };
  if (!p || (v && p.status !== 'written')) {
    toast(t('Enter a number'));
    return rerender();
  }
  if (v && markNumber(v) > +b.max) toast(t('This question has {n} points at most.', { n: b.max }));
  const st = projState(r, el.dataset.p);
  ckOwnPoints(st, b);
  setReviewCrit(r, st, b, typePoints(b, critState(b, asResult(st)), p.points));
  commit();
};

/* a rule of the barème tapped below the points */
A.crRule = el => {
  const r = curReview(),
    box = el.closest('[data-crit]'),
    b = reviewCriteria(r).find(x => x.id === box.dataset.crit),
    st = projState(r, box.dataset.p);
  ckOwnPoints(st, b);
  setReviewCrit(r, st, b, tickRule(b, critState(b, asResult(st)), el.dataset.r));
  commit();
};

A.crToBook = () => {
  const r = curReview(),
    e = reviewExam(r),
    rows = reviewMarks(r);
  if (!rows.length) return void toast(t('No points entered yet.'));
  openMarksPreview(e, rows, { title: t('Points into the gradebook'), remark: true });
};

C.crLevel = el => {
  const r = curReview();
  r.level = el.value === 'auto' ? 'auto' : +el.value;
  commit();
};

C.crStudent = el => {
  const r = curReview();
  projState(r, el.dataset.p).studentId = el.value;
  commit();
};

C.crDone = el => {
  const r = curReview();
  projState(r, el.dataset.p).done = el.checked;
  commit();
};

C.crPoints = el => {
  const st = projState(curReview(), el.dataset.p);
  st.points = el.value.trim();
  ckOwnPoints(st, { id: 'total' });
  commit();
};

C.crRemark = el => {
  const r = curReview();
  projState(r, el.dataset.p).remark = el.value;
  commit({ render: false });
};

A.crPick = (el, e) => {
  e?.preventDefault();
  crSel = el.dataset.p;
  crFile = crFileNext();
  rerender();
  window.scrollTo(0, 0);
};

A.crStep = el => {
  const i = CR.projects.findIndex(p => p.name === crSel) + +el.dataset.d;
  if (CR.projects[i]) {
    crSel = CR.projects[i].name;
    crFile = crFileNext();
    rerender();
    window.scrollTo(0, 0);
  }
};

A.crFile = (el, e) => {
  e.preventDefault();
  crFile = el.dataset.f;
  rerender();
};

A.crIssueToRemark = el => {
  const r = curReview();
  const st = projState(r, crSel);
  st.remark = (st.remark ? st.remark.trim() + '\n' : '') + '- ' + el.dataset.t;
  commit();
};

function quickComments() {
  const r = curReview();
  const german = (r?.classId ? classLang(r.classId) : S.settings.language) === 'de'; // the students read them
  const base = german
    ? ['Einrückung', 'Name nicht korrekt', 'fehlt', 'Attribut muss private sein', 'falscher Rückgabetyp', 'Endlosschleife']
    : [
        'Indentation',
        'Nom incorrect',
        'Manque',
        'L’attribut doit être private',
        'Mauvais type de retour',
        'Boucle infinie',
        'Utiliser l’attribut, pas le paramètre',
      ];
  return [...new Set([...(r?.lastComments || []).slice(0, 6), ...base])].slice(0, 12);
}

A.crFilters = el => {
  const r = curReview();
  const f = r.filters;
  const row = (attr, l, on) =>
    `<label class="check-row" style="padding:4px 0"><input type="checkbox" ${attr} ${on ? 'checked' : ''}> ${l}</label>`;
  popMenu(el, [], {
    html: `<div style="padding:8px 12px;min-width:230px">${FILTER_ITEMS()
      .map(([k, l]) => row(`data-flt="${k}"`, l, f[k]))
      .join(
        '',
      )}<div class="sep"></div>${row('data-wrap', t('Break long lines'), crWrap())}<div class="faint" style="font-size:11.5px;margin-top:6px">${t('Line numbers always stay those of the original file.')}</div></div>`,
  });
  if (!openMenuEl) return;
  $$('[data-flt]', openMenuEl).forEach(
    cb =>
      (cb.onchange = () => {
        f[cb.dataset.flt] = cb.checked;
        commit();
      }),
  );
  $('[data-wrap]', openMenuEl).onchange = e => {
    try {
      localStorage.setItem('sp-code-wrap', e.target.checked ? '1' : '0');
    } catch {}
    rerender();
  };
};
