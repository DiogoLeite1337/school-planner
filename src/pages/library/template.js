/* One template: its files, its barème, the values that change every year */
const libTabs = (x, on) =>
  `<div class="tabs">${[
    ['', t('Files & values'), 'folder'],
    ['bareme', t('Barème'), 'sheet'],
  ]
    .map(([k, l, ic]) => `<a class="tab ${k === on ? 'on' : ''}" href="#/library/${x.id}${k && '/' + k}">${icon(ic, 'sm')}${l}</a>`)
    .join('')}</div>`;

const libHead = x =>
  `<div class="page-head"><div><h2>${esc(x.title)}</h2><p class="row wrap" style="gap:6px">${esc(libKind(x.kind)[1])}${x.lang ? ` · ${x.lang.toUpperCase()}` : ''} ${libTags(x)}</p></div>
    <div class="toolbar"><button class="btn icon-only" data-a="libMenu" data-id="${x.id}" title="${t('More')}" aria-label="${t('More')}">${icon('more', 'sm')}</button><button class="btn" data-a="libEdit" data-id="${x.id}">${icon('edit', 'sm')}<span class="hide-xs">${t('Edit')}</span></button><button class="btn primary" data-a="libUse" data-id="${x.id}">${icon('plus', 'sm')}${x.kind === 'homework' ? t('New homework from it') : x.kind === 'test' ? t('New test from it') : t('Use')}</button></div></div>`;

function renderTemplate(root, x) {
  const files = libFiles(x),
    pts = x.bareme?.length ? baremeSum(x) : +x.maxPoints;
  const docTime = f => f.modified || f.added || '';
  const row = f => {
    const src = libSource(f, files),
      old = src && src.modified && docTime(src) > docTime(f);
    return `<div class="list-row lib-file">${fileIcon(f.name, f.type)}<button class="grow lib-open" data-a="viewFile" data-id="${f.id}"><span class="title ellipsis">${esc(f.name)}</span><span class="sub">${formatBytes(f.size || 0)}${old ? ` · <span style="color:var(--warn-text)">${t('older than {f}', { f: esc(src.name) })}</span>` : ''}</span></button>
      <select class="select-inline" data-c="libRole" data-id="${f.id}" aria-label="${t('Kind')}">${LIB_ROLES().map(([k, l]) => `<option value="${k}" ${(f.role || 'extra') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      ${canEditWords(f.name) ? `<button class="btn sm" data-a="libWords" data-id="${f.id}">${icon('edit', 'sm')}<span class="hide-xs">${t('Text')}</span></button>` : ''}
      <button class="icon-btn sm" data-a="libFileMenu" data-id="${f.id}" title="${t('More')}" aria-label="${t('More')}">${icon('more', 'sm')}</button></div>`;
  }; // prettier-ignore
  const used = (x.used || []).slice().reverse();
  root.innerHTML = `${libHead(x)}${libTabs(x, '')}
    <div class="lib-cols"><div>
      <div class="card mb-16"><div class="card-head"><h3>${t('Files')}</h3><button class="btn sm" data-a="libAddFiles" data-id="${x.id}">${icon('upload', 'sm')}${t('Add')}</button></div>
        ${files.length ? `<div class="list">${files.map(row).join('')}</div>` : `<div class="card-body faint">${t('No files yet')}</div>`}</div>
      <div class="card"><div class="card-head"><h3>${t('Values that change')}</h3><button class="btn sm" data-a="libNumbers" data-id="${x.id}">${icon('plus', 'sm')}${t('Value')}</button></div><div class="card-body" data-values><span class="faint">${t('Reading…')}</span></div></div>
    </div><div>
      <a class="card pad mb-16 lib-bareme" href="#/library/${x.id}/bareme"><span class="grow"><strong>${t('Barème')}</strong><span class="faint">${x.bareme?.length ? t('{n} criteria', { n: x.bareme.length }) : t('No barème yet')}</span></span>${pts ? `<strong>${ptsText(pts)}</strong>` : ''}${icon('right', 'sm')}</a>
      ${x.note ? `<div class="card pad mb-16"><strong>${t('Content / chapters')}</strong><div class="mt-8" style="white-space:pre-wrap">${esc(x.note)}</div></div>` : ''}
      ${
        used.length
          ? `<div class="card"><div class="card-head"><h3>${t('Used')}</h3></div><div class="list">${used
              .map(u => {
                const e = u.examId && S.exams.find(y => y.id === u.examId),
                  inner = `<div class="grow"><div class="title ellipsis">${esc(u.title)}</div><div class="sub">${esc(u.className || classOf(u.classId).name)} · ${fmtDate(u.on, { day: 'numeric', month: 'short', year: 'numeric' })}</div></div>`;
                return e ? `<a class="list-row" href="#/grades/${e.classId}/exam/${e.id}">${inner}${icon('right', 'sm')}</a>` : `<div class="list-row">${inner}</div>`;
              })
              .join('')}</div></div>`
          : ''
      }</div></div>`; // prettier-ignore
  drawValues(root, x);
}

/* the fields of all files; another usual value goes into the files at once */
async function drawValues(root, x) {
  const { fields } = await libFields(x),
    box = $('[data-values]', root);
  if (!box) return;
  box.innerHTML = fields.length
    ? `<div class="lib-values">${fields.map(f => `<label><span>${esc(f.name.replace(/_/g, ' '))}</span><input value="${esc(f.value)}" data-c="libValue" data-id="${x.id}" data-name="${esc(f.name)}" data-key="lv:${esc(f.name)}" autocomplete="off"></label>`).join('')}</div>`
    : `<p class="muted" style="margin:0">${t('Choose a number or a name of the paper with “Value”: you are asked for it each time you use the template, and it changes in all files.')}</p>`;
}

/* → { fields, texts: [parts of every file, and the barème] } */
async function libFields(x) {
  const parts = [];
  for (const f of libFiles(x)) if (!libStale(f, libFiles(x))) parts.push(...((await libParts(f)) || []).map(p => ({ ...p, file: f.name })));
  parts.push(...baremeTexts(x));
  return { fields: tvFields(parts.map(p => p.text)), parts };
}

/* the same change in all files of a template and in its barème; change(part) → [{ at, len, text }] */
async function libChangeAll(x, change) {
  let n = 0;
  for (const f of libFiles(x)) {
    const b = hasParts(f.name) && (await getBlob(f.id)),
      p = b && (await openParts(b, f.name));
    if (!p) continue;
    let mine = 0;
    p.parts.forEach((part, i) => {
      const c = change(part);
      if (!c.length) return;
      p.set(i, applyChanges(part.text, c), c);
      mine += c.length;
    });
    if (mine) await storeFile(f, await p.blob());
    n += mine;
  }
  const say = s => {
    if (!s) return s;
    const c = change({ text: s });
    n += c.length;
    return applyChanges(s, c);
  };
  (x.bareme || []).forEach(b => {
    b.label = say(b.label);
    if (b.q) b.q = say(b.q);
    if (b.answer) b.answer = say(b.answer);
    b.rules?.forEach(r => (r.text = say(r.text)));
  });
  x.modified = new Date().toISOString();
  return n;
}

/* another content for a stored file */
async function storeFile(f, blob) {
  await store.put('files', f.id, blob);
  f.size = blob.size;
  f.modified = new Date().toISOString();
}

C.libValue = async el => {
  const x = libById(el.dataset.id),
    name = el.dataset.name,
    value = el.value.replace(/[{}]/g, '').trim();
  await libChangeAll(
    x,
    p =>
    [...p.text.matchAll(TV_ANY)].filter(m => m[2] === name && m[3] != null).map(m => ({ at: m.index, len: m[0].length, text: `{{${name}=${value}}}` })), // prettier-ignore
  );
  commit();
};

C.libRole = el => {
  S.files.find(f => f.id === el.dataset.id).role = el.value;
  commit();
};

A.libEdit = el => openTemplateForm(el.dataset.id);
A.libWords = el => openWords(el.dataset.id);

A.libAddFiles = el => {
  const x = libById(el.dataset.id);
  pickAndUpload({ owner: 'tpl:' + x.id }, added => {
    added.forEach(f => (f.role = libRole(f.name)));
    commit();
  });
};

A.libFileMenu = el => {
  const f = S.files.find(x => x.id === el.dataset.id);
  popMenu(el, [
    { label: t('Open'), icon: 'eye', act: () => openViewer(f.id) },
    ...(IS_APP_DESKTOP ? [{ label: t('Open in the default program'), icon: 'ext', act: () => openOutside(f.id) }] : []),
    { label: t('Download'), icon: 'download', act: async () => downloadBlob(await getBlob(f.id), f.name) },
    {
      label: t('Replace with another file…'),
      sub: t('e.g. after changing it in Word'),
      icon: 'upload',
      act: () => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.onchange = async () => {
          const n = inp.files[0];
          if (!n) return;
          await storeFile(f, new Blob([await n.arrayBuffer()], { type: n.type || guessMime(n.name) }));
          if (extOf(n.name) !== extOf(f.name)) f.name = n.name;
          commit();
          toast(t('Saved'));
        };
        inp.click();
      },
    },
    {
      label: t('Rename'),
      icon: 'edit',
      act: async () => {
        const n = await promptBox(t('File name'), f.name);
        if (n) {
          f.name = n;
          commit();
        }
      },
    },
    '-',
    { label: t('Delete'), icon: 'trash', danger: true, act: () => withUndo(t('File deleted'), () => (S.files = S.files.filter(x => x !== f))) },
  ]);
}; // prettier-ignore

A.libMenu = el => {
  const x = libById(el.dataset.id);
  popMenu(el, [
    {
      label: t('Duplicate'),
      icon: 'copy',
      act: async () => {
        const now = new Date().toISOString(),
          y = { ...deepClone(x), id: uid(), title: t('{x} (copy)', { x: x.title }), bareme: copyBareme(x.bareme), used: [], added: now, modified: now }; // prettier-ignore
        for (const f of libFiles(x)) {
          const b = await getBlob(f.id);
          if (b) await addFiles([new File([b], f.name, { type: f.type })], { owner: 'tpl:' + y.id, role: f.role });
        }
        S.library.push(y);
        commit();
        go('library/' + y.id);
      },
    },
    { label: t('Export (.zip)'), icon: 'download', act: () => libSavePack([x]) },
    '-',
    {
      label: t('Delete'),
      icon: 'trash',
      danger: true,
      act: async () => {
        if (!(await confirmBox(t('Delete {name}?', { name: x.title })))) return;
        withUndo(t('Template deleted'), () => {
          S.library = S.library.filter(y => y !== x);
          S.files = S.files.filter(f => f.owner !== 'tpl:' + x.id);
        });
        go('library');
      },
    },
  ]);
};

/* ---------- a number or a word of the paper becomes a value with a name ---------- */
A.libNumbers = async el => {
  const x = libById(el.dataset.id),
    { fields, parts } = await libFields(x),
    list = tvNumbers(parts);
  const m = modal({
    title: t('A value that changes'),
    sub: t('It gets a name. When you use the template you type the new value once; it changes everywhere.'),
    size: 'sm',
    body: `<div class="stack gap-12"><div class="field" style="margin:0"><label>${t('Text in the paper')}</label><input data-what autocomplete="off" placeholder="45,00 €"></div>
      ${list.length ? `<div class="row wrap gap-4 lib-found">${list.slice(0, 60).map(n => `<button type="button" class="chip xs" data-n="${esc(n.what)}" title="${esc(n.near)}">${esc(n.what)}</button>`).join('')}</div>` : ''}
      <div class="faint" data-say></div>
      <div class="field" style="margin:0"><label>${t('Name')}</label><input data-name autocomplete="off" placeholder="${t('e.g. price')}"></div></div>`,
    foot: `<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-ok disabled>${t('Save')}</button>`,
  }); // prettier-ignore
  const what = $('[data-what]', m.root),
    name = $('[data-name]', m.root),
    ok = $('[data-ok]', m.root);
  const places = () => parts.filter(p => !p.num && !p.only).map(p => [p, tvFind(p.text, what.value.trim())]).filter(y => y[1].length); // prettier-ignore
  const check = () => {
    const at = what.value.trim() ? places() : [],
      n = sum(at.map(y => y[1].length)),
      nm = name.value.trim();
    $('[data-say]', m.root).innerHTML = !what.value.trim() ? '' : n ? `${t('{n} places', { n })}<br>${at.slice(0, 3).map(([p, [i]]) => `… ${esc(p.text.slice(Math.max(0, i - 30), i))}<strong>${esc(what.value.trim())}</strong>${esc(p.text.slice(i + what.value.trim().length, i + 40))} …`).join('<br>')}` : t('Not found in the files'); // prettier-ignore
    ok.disabled = !n || !/^[\p{L}_][\p{L}\p{N}_]*$/u.test(nm) || !!TV_PLANNER[nm.toLowerCase()] || fields.some(f => f.name === nm);
  };
  $$('[data-n]', m.root).forEach(
    b =>
      (b.onclick = () => {
        what.value = b.dataset.n;
        name.focus();
        check();
      }),
  );
  name.addEventListener('input', () => {
    if (/\s/.test(name.value)) name.value = name.value.replace(/\s+/g, '_');
  });
  m.root.addEventListener('input', check);
  ok.onclick = async () => {
    const w = what.value.trim(),
      nm = name.value.trim();
    let first = true;
    ok.disabled = true;
    await libChangeAll(x, p => {
      if (p.num || p.only) return [];
      const taken = [...p.text.matchAll(TV_ANY)].map(y => [y.index, y.index + y[0].length]);
      return tvFind(p.text, w)
        .filter(at => !taken.some(([a, z]) => at >= a && at < z))
        .map(at => {
          const text = first ? `{{${nm}=${w}}}` : `{{${nm}}}`;
          first = false;
          return { at, len: w.length, text };
        });
    });
    commit();
    m.close('ok');
  };
  if (!TOUCH_ONLY) what.focus();
};
