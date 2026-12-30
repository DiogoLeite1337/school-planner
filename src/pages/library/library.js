/* Templates: every test, sheet and barème that is used again, by class. The rules are in domain/library.js */
let libF = { classId: '', kind: '', q: '' };

/* names of classes, also those that do not exist yet */
const libTags = x =>
  libClasses(x).map(c => classTag(c.id)).join('') + libOpenNames(x).map(n => `<span class="badge" title="${t('No class with this name yet')}">${esc(n)}</span>`).join(''); // prettier-ignore

function libList() {
  const q = libF.q.toLowerCase().trim();
  return S.library
    .filter(x => {
      if (libF.kind && x.kind !== libF.kind) return false;
      if (libF.classId === '-') {
        if (libClasses(x).length) return false;
      } else if (libF.classId && !libClasses(x).some(c => c.id === libF.classId)) return false;
      return !q || [x.title, x.note, ...libFiles(x).map(f => f.name), ...libClasses(x).map(c => c.name)].join(' ').toLowerCase().includes(q);
    })
    .sort(by(x => LIB_KINDS().findIndex(k => k[0] === x.kind) + x.title.toLowerCase())); // prettier-ignore
}

function libCard(x) {
  const [, label, ic] = libKind(x.kind),
    files = libFiles(x),
    types = [...new Set(files.filter(f => (f.role || 'extra') !== 'extra').map(f => extOf(f.name)))],
    last = x.used?.at(-1),
    pts = x.bareme?.length ? baremeSum(x) : +x.maxPoints;
  return `<div class="card lib-card" data-drop="tpl:${x.id}" data-entry="tpl:${x.id}"><a class="lib-main" href="#/library/${x.id}">
      <span class="lib-kind">${icon(ic, 'sm')}${esc(label)}${x.lang ? ` · ${x.lang.toUpperCase()}` : ''}${pts ? ` · ${t('{n} points', { n: ptsText(pts) })}` : ''}</span>
      <strong>${esc(x.title)}</strong>
      <span class="row wrap gap-4">${libTags(x) || `<span class="faint">${t('No class')}</span>`}</span></a>
    <div class="lib-foot"><span class="lib-types">${types.map(e => fileIcon('x.' + e)).join('')}</span><span class="faint grow ellipsis">${last ? esc(t('Last: {x}', { x: `${last.className || classOf(last.classId).name}, ${fmtDate(last.on, { month: 'short', year: 'numeric' })}` })) : ''}</span>
      <button class="btn sm" data-a="libUse" data-id="${x.id}">${icon('plus', 'sm')}${t('Use')}</button></div></div>`;
}

PAGES.library = {
  title: () => t('Templates'),
  back: args => (args[0] ? (args[1] ? `library/${args[0]}` : 'library') : null),
  render(root, [id, tab]) {
    if (id) {
      const x = libById(id);
      if (!x) {
        root.innerHTML = emptyState(
          'layers',
          t('This template is no longer there'),
          '',
          `<a class="btn" href="#/library">${t('Back')}</a>`,
        );
        return;
      }
      return tab === 'bareme' ? renderBaremePage(root, x) : renderTemplate(root, x);
    }
    const tc = teachingClasses(),
      list = libList(),
      free = S.library.some(x => !libClasses(x).length);
    const chip = (v, label, color) =>
      `<button class="chip ${libF.classId === v ? 'on' : ''}" data-a="libClass" data-v="${v}">${color ? `<span class="dot" style="background:${esc(color)}"></span>` : ''}${esc(label)}</button>`;
    const buttons = `<button class="btn" data-a="libMore">${icon('download', 'sm')}<span class="hide-xs">${t('Import / export')}</span></button><button class="btn primary" data-a="libNew">${icon('plus', 'sm')}${t('Template')}</button>`;
    root.innerHTML = `<div class="page-head"><div><p class="intro">${t('Tests, sheets and barèmes you use again. Next year you change a few numbers and have a new test.')}</p></div><div class="toolbar">${buttons}</div></div>
      ${
        S.library.length
          ? `<div class="toolbar mb-12"><div class="chip-row grow">${chip('', t('All'))}${tc.map(c => chip(c.id, c.name, c.color)).join('')}${free ? chip('-', t('No class')) : ''}</div></div>
      <div class="toolbar mb-16"><div class="search-input lib-search">${icon('search', 'sm')}<input type="search" placeholder="${t('Search')}" value="${esc(libF.q)}" data-i="libQ" data-key="libQ"></div>
        <select class="select-inline" data-c="libKind" aria-label="${t('Kind')}"><option value="">${t('Everything')}</option>${LIB_KINDS()
          .filter(k => S.library.some(x => x.kind === k[0]))
          .map(([k, l]) => `<option value="${k}" ${libF.kind === k ? 'selected' : ''}>${esc(l)}</option>`)
          .join('')}</select></div>
      ${list.length ? `<div class="lib-grid">${list.map(libCard).join('')}</div>` : `<div class="card">${emptyState('search', t('Nothing found'))}</div>`}`
          : `<div class="card">${emptyState('layers', t('No templates yet'), t('Add a test with its correction key and barème, or a pack of templates (.zip). In a test: “Save as template”.'), `<div class="row wrap" style="justify-content:center"><button class="btn primary" data-a="libNew">${icon('plus', 'sm')}${t('Template')}</button><button class="btn" data-a="libImport">${icon('upload', 'sm')}${t('Import a pack…')}</button></div>`)}</div>`
      }`;
  },
};

A.libClass = el => {
  libF.classId = el.dataset.v;
  rerender();
};
C.libKind = el => {
  libF.kind = el.value;
  rerender();
};
I.libQ = debounce(el => {
  libF.q = el.value;
  rerender();
}, 150);

/* ---------- new, from files ---------- */
A.libNew = () => openTemplateForm(null);

function openTemplateForm(id, preset = {}) {
  const x = id ? libById(id) : null;
  const v = x || { title: '', kind: 'test', lang: '', note: '', maxPoints: '', classIds: libF.classId && libF.classId !== '-' ? [libF.classId] : [], ...preset }; // prettier-ignore
  formModal({
    title: x ? t('Edit template') : t('New template'),
    fields: [
      { k: 'title', label: t('Title'), req: true, span: true, ph: t('e.g. Test 2 — loops') },
      { k: 'kind', label: t('Kind'), type: 'select', opts: LIB_KINDS() },
      { k: 'lang', label: t('Language'), type: 'select', opts: [['', t('Like the class')], ['de', 'Deutsch'], ['fr', 'Français'], ['en', 'English']] },
      { k: 'classes', label: t('For which classes'), type: 'classes', span: true },
      ...(x?.bareme?.length ? [] : [{ k: 'maxPoints', label: t('Max points'), type: 'number', min: 0, step: 'any' }]),
      { k: 'note', label: t('Content / chapters'), type: 'textarea', rows: 2, span: true },
      ...(x ? [] : [{ k: 'files', label: t('Test paper, correction key…'), type: 'files', span: true }]),
    ],
    value: { ...v, classes: x ? libClasses(x).map(c => c.id) : v.classIds, files: [] },
    onSave(d) {
      const { files, classes, ...rest } = d,
        now = new Date().toISOString();
      const y = x || { id: uid(), added: now, bareme: [], baremeRules: [], used: [] };
      Object.assign(y, rest, { classIds: classes, wanted: x ? libOpenNames(x) : [], maxPoints: +d.maxPoints || +y.maxPoints || 0, modified: now });
      if (!x) {
        S.library.push(y);
        applyAttachments('tpl:' + y.id, '', files);
        libFiles(y).forEach(f => (f.role = libRole(f.name)));
      }
      commit();
      /* this form closes first; then a barème among the files brings its points */
      if (!x)
        setTimeout(async () => {
          go('library/' + y.id);
          const b = libFiles(y).find(f => f.role === 'bareme' && BAREME_FILES.includes(extOf(f.name)));
          if (b) baremeFromFile(y, new File([await getBlob(b.id)], b.name, { type: b.type }));
        }, 0);
      toast(t('Saved'));
    },
  });
} // prettier-ignore

/* Field: some classes as chips */
FIELD_TYPES.classes = {
  html: () =>
    `<div class="row wrap gap-4">${teachingClasses()
      .map(c => `<button type="button" class="chip" data-cls="${c.id}" aria-pressed="false"><span class="dot" style="background:${esc(c.color)}"></span>${esc(c.name)}</button>`)
      .join('') || `<span class="faint">${t('No classes yet')}</span>`}</div>`,
  mount(el, f, v) {
    const on = new Set(v[f.k] || []);
    const draw = () =>
      $$('[data-cls]', el).forEach(b => {
        b.classList.toggle('on', on.has(b.dataset.cls));
        b.setAttribute('aria-pressed', on.has(b.dataset.cls));
      });
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-cls]');
      if (!b) return;
      on.has(b.dataset.cls) ? on.delete(b.dataset.cls) : on.add(b.dataset.cls);
      draw();
    });
    el._get = () => [...on];
    draw();
  },
  read: el => el._get(),
}; // prettier-ignore

/* ---------- packs ---------- */
A.libImport = () => {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.zip';
  inp.onchange = () => inp.files[0] && libImportFile(inp.files[0]);
  inp.click();
};

async function libImportFile(file) {
  let pack = null;
  try {
    pack = await libReadPack(file);
  } catch (e) {
    console.warn(e);
  }
  if (!pack) {
    toast(t('This is not a pack of templates.'));
    return 0;
  }
  const there = pack.templates.filter(x => x.id && libById(x.id)).length;
  let replace = false;
  if (there) {
    replace = await confirmBox(t('{n} of these templates are already here. Replace them with those of the pack? Your own changes to them are lost.', { n: there }), { title: t('Import a pack…'), ok: t('Replace') }); // prettier-ignore
    if (!replace && there === pack.templates.length && !pack.reference) return 0;
  }
  await maybeSnapshot(t('before import'));
  const n = await libTakePack(pack, { replace });
  commit();
  go('library');
  toast(t('{n} templates imported', { n }));
  return n;
}

const libSavePack = async (list, o) => {
  if (!list.length) return void toast(t('No templates yet'));
  await downloadBlob(await libPack(list, o), `${t('Templates')} ${todayISO()}.zip`);
};

A.libMore = el =>
  popMenu(el, [
    { label: t('Import a pack…'), sub: t('templates in one .zip'), icon: 'upload', act: A.libImport },
    { label: t('Export all'), sub: t('for another computer or a colleague; no students, no marks'), icon: 'download', act: () => libSavePack(S.library, { reference: true }) },
    ...(libF.classId || libF.kind || libF.q ? [{ label: t('Export the {n} shown', { n: libList().length }), icon: 'download', act: () => libSavePack(libList()) }] : []),
  ]); // prettier-ignore
