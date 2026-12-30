/* Classroom tools: seating plan */
let seatSel = null; // the seat clicked first

TOOL_VIEWS.seating = (root, nav, cid) => {
  const sts = studentsOf(cid);
  const sp = (S.seating[cid] ||= { rows: 4, cols: 6, seats: {} });
  /* a seat outside the plan (fewer rows now) or of a student who left the class is free again */
  const inPlan = key => {
    const [r, c] = key.split('-').map(Number);
    return r < sp.rows && c < sp.cols;
  };
  const seated = new Set(
    Object.entries(sp.seats)
      .filter(([key]) => inPlan(key))
      .map(([, sid]) => sid),
  );
  const free = sts.filter(s => !seated.has(s.id));
  root.innerHTML =
    nav +
    `<div class="toolbar mb-16">${toolClassSelect(cid)}<label class="row">${t('Rows')}<input type="number" min="1" max="12" value="${sp.rows}" class="select-inline" style="width:70px" data-c="seatRows"></label><label class="row">${t('Columns')}<input type="number" min="1" max="12" value="${sp.cols}" class="select-inline" style="width:70px" data-c="seatCols"></label><span class="grow"></span><button class="btn" data-a="seatRandom">${icon('shuffle', 'sm')}${t('Random')}</button><button class="btn" data-a="seatClear">${t('Clear')}</button><button class="btn" data-a="seatPrint">${icon('print', 'sm')}</button></div>
    <div class="grid" style="grid-template-columns:${innerWidth <= 1000 ? 'minmax(0,1fr)' : 'minmax(0,1fr) 240px'};align-items:start">
      <div class="card pad" style="overflow:auto"><div class="board">${t('Board / teacher')}</div><div class="seat-grid" id="seatGrid" style="grid-template-columns:repeat(${sp.cols},minmax(90px,1fr))">${Array.from(
        { length: sp.rows * sp.cols },
        (_, i) => {
          const key = Math.floor(i / sp.cols) + '-' + (i % sp.cols);
          const sid = sts.some(s => s.id === sp.seats[key]) ? sp.seats[key] : '';
          return `<button class="seat ${sid ? 'filled' : ''} ${seatSel === key ? 'sel' : ''}" data-a="seatClick" data-k="${key}">${sid ? esc(studentOf(sid).name) : '<span class="faint">+</span>'}</button>`;
        },
      ).join('')}</div></div>
      <div class="card"><div class="card-head"><h3>${t('Not seated')}</h3><span class="sub">${free.length}</span></div><div class="list">${free.map(s => `<button class="list-row" data-a="seatStudent" data-id="${s.id}" style="min-height:40px"><span class="avatar sm" style="background:${hashColor(s.name)};color:#fff">${esc(initials(s.name))}</span><span class="grow title">${esc(s.name)}</span></button>`).join('') || `<div class="empty sm">${t('Everyone has a seat')}</div>`}</div></div>
    </div><div class="faint mt-12" style="font-size:12.5px">${t('Click a seat, then a student to place them. Click two seats to swap. Click a filled seat twice to free it.')}</div>`;
};

C.seatRows = el => {
  S.seating[toolClass].rows = clamp(+el.value || 1, 1, 12);
  commit();
};

C.seatCols = el => {
  S.seating[toolClass].cols = clamp(+el.value || 1, 1, 12);
  commit();
};

A.seatClick = el => {
  const sp = S.seating[toolClass];
  const k = el.dataset.k;
  if (seatSel === k) {
    if (sp.seats[k]) delete sp.seats[k];
    seatSel = null;
    commit();
    return;
  }
  if (seatSel && (sp.seats[seatSel] || sp.seats[k])) {
    const a = sp.seats[seatSel],
      b = sp.seats[k];
    if (b) sp.seats[seatSel] = b;
    else delete sp.seats[seatSel];
    if (a) sp.seats[k] = a;
    else delete sp.seats[k];
    seatSel = null;
    commit();
    return;
  }
  seatSel = k;
  rerender();
};

A.seatStudent = el => {
  const sp = S.seating[toolClass];
  let k = seatSel;
  if (!k) {
    for (let i = 0; i < sp.rows * sp.cols; i++) {
      const key = Math.floor(i / sp.cols) + '-' + (i % sp.cols);
      if (!sp.seats[key] || !S.students.some(s => s.id === sp.seats[key] && s.classId === toolClass)) {
        k = key;
        break;
      }
    }
  }
  if (!k) {
    toast(t('No free seat — add rows or columns'));
    return;
  }
  Object.keys(sp.seats).forEach(key => {
    if (sp.seats[key] === el.dataset.id) delete sp.seats[key];
  }); // never on two seats
  sp.seats[k] = el.dataset.id;
  seatSel = null;
  commit();
};

A.seatRandom = () => {
  const mix = () => {
    const sp = S.seating[toolClass];
    const sts = shuffle(studentsOf(toolClass));
    sp.seats = {};
    const keys = Array.from({ length: sp.rows * sp.cols }, (_, i) => Math.floor(i / sp.cols) + '-' + (i % sp.cols));
    sts.slice(0, keys.length).forEach((s, i) => (sp.seats[keys[i]] = s.id));
  };
  seatSel = null;
  if (Object.keys(S.seating[toolClass].seats).length) return withUndo(t('Everybody has a new seat'), mix); // a plan made by hand comes back with one tap
  mix();
  commit();
};

A.seatClear = () =>
  withUndo(t('Seating cleared'), () => {
    S.seating[toolClass].seats = {};
  });

A.seatPrint = () => {
  const sp = S.seating[toolClass];
  printHtml(
    `<h1>${esc(classOf(toolClass).name)} — ${t('Seating plan')}</h1><div style="text-align:center;padding:6px;background:#eee;border-radius:6px;margin-bottom:12px">${t('Board / teacher')}</div><table>${Array.from({ length: sp.rows }, (_, r) => `<tr>${Array.from({ length: sp.cols }, (_, c) => `<td style="height:54px;text-align:center;width:${100 / sp.cols}%">${esc(sp.seats[r + '-' + c] ? studentOf(sp.seats[r + '-' + c]).name : '')}</td>`).join('')}</tr>`).join('')}</table>`,
    'Seating',
  );
};
