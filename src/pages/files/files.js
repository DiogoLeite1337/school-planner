/* Files */
let fileQ = '',
  fileSort = 'added';

/* a long list starts with the first ones: hundreds of cards take seconds on a phone */
const FILE_CAP = 60;
let fileAllAt = ''; // the page on which everything is shown

A.fileShowAll = () => {
  fileAllAt = location.hash;
  rerender();
};

function fileGrid(list) {
  if (!list.length)
    return `<div class="card">${emptyState('folder', t('No files here'), TOUCH_ONLY ? t('Use Upload to add files.') : t('Drop files anywhere on this page or use Upload.'))}</div>`;
  const total = list.length,
    all = fileAllAt === location.hash || total <= FILE_CAP + 12;
  if (!all) list = list.slice(0, FILE_CAP);
  return `<div class="file-grid">${list
    .map(
      f => `<div class="file-card" data-a="openFileCard" data-id="${f.id}" ${pickAttr('file', f.id)} draggable="true" data-drag="file:${f.id}"><div class="row">${fileIcon(f.name, f.type)}<div class="grow"><div class="ellipsis" style="font-weight:600;font-size:13.5px" title="${esc(f.name)}">${esc(f.name)}</div><div class="faint" style="font-size:11.5px">${formatBytes(f.size || 0)} · ${fmtShort(dayOf(f.modified || f.added))}</div></div><button class="icon-btn sm" data-a="fileMenu" data-id="${f.id}" aria-label="${t('More')}">${icon('more', 'sm')}</button></div>
    ${f.label || f.classId || f.folder || f.owner ? `<div class="row wrap gap-4" style="font-size:12px">${f.classId ? classTag(f.classId) : ''}${f.folder ? `<span class="badge">${icon('folder', 'sm')}${esc(t(f.folder))}</span>` : ''}${f.owner ? `<span class="badge outline">${icon('clip', 'sm')}${esc(ownerLabel(f.owner))}</span>` : ''}${importanceBadge(f.importance)}</div>` : ''}
    ${f.label ? `<div class="faint ellipsis" style="font-size:12px">${esc(f.label)}</div>` : ''}</div>`,
    )
    .join('')}</div>${all ? '' : `<button class="btn mt-12" data-a="fileShowAll">${t('Show all {n}', { n: total })}</button>`}`;
}

function ownerLabel(owner) {
  const [k, id] = String(owner).split(':');
  if (k === 'lesson') {
    const l = S.lessons.find(x => x.id === id);
    return l ? `${t('Lesson')} ${fmtShort(l.date)}` : t('Lesson');
  }
  if (k === 'exam') {
    const e = S.exams.find(x => x.id === id);
    return e ? e.title : t('Test');
  }
  if (k === 'note') return t('Note');
  if (k === 'student') return studentOf(id).name || t('Student');
  if (k === 'assign') {
    const a = S.assignments.find(x => x.id === id);
    return a ? a.title : t('Hand-in');
  }
  if (k === 'tpl') return libById(id)?.title || t('Template');
  if (k === 'training') return S.settings.trainingLabel || t('Training');
  return '';
}

A.openFileCard = (el, e) => {
  if (e.target.closest('[data-a="fileMenu"]')) return;
  openViewer(el.dataset.id);
};

A.fileMenu = (el, e) => {
  e.stopPropagation();
  const items = fileMenuItems(S.files.find(x => x.id === el.dataset.id));
  if (items) popMenu(el, items);
};

function fileMenuItems(f) {
  if (!f) return null;
  const k = fileKind(f.name, f.type);
  return [
    { label: t('Open'), icon: 'eye', act: () => openViewer(f.id) },
    ...(IS_APP_DESKTOP ? [{ label: t('Open in the default program'), icon: 'ext', act: () => openOutside(f.id) }] : []),
    { label: t('Download'), icon: 'download', act: async () => downloadBlob(await getBlob(f.id), f.name) },
    { label: t('Details & move'), icon: 'edit', act: () => openFileMeta(f.id) },
    ...[pickLine('file', f.id)].filter(Boolean),
    ...(k === 'sheet' || k === 'md' ? ['-', { label: t('Use as year plan'), icon: 'map', act: () => importPlanFromStored(f.id) }] : []),
    ...(k === 'sheet' ? [{ label: t('Import as student list'), icon: 'users', act: () => importStudentsFromStored(f.id) }] : []),
    ...(['md', 'text', 'code'].includes(k)
      ? [
          {
            label: t('Duplicate'),
            icon: 'copy',
            act: async () => {
              const b = await getBlob(f.id);
              const nf = new File([b], f.name.replace(/(\.[^.]+)?$/, ' (copy)$1'), { type: f.type });
              await addFiles([nf], { classId: f.classId, folder: f.folder });
              commit();
            },
          },
        ]
      : []),
    '-',
    {
      label: t('Delete'),
      icon: 'trash',
      danger: true,
      act: async () => {
        if (!(await confirmBox(t('Delete {name}?', { name: f.name })))) return;
        withUndo(t('File deleted'), () => {
          S.files = S.files.filter(x => x.id !== f.id);
        });
      },
    },
  ];
}

function openFileMeta(fid) {
  const f = S.files.find(x => x.id === fid);
  if (!f) return;
  const folders = [...new Set([...S.folders, ...S.files.map(x => x.folder).filter(Boolean)])];
  formModal({
    title: t('File details'),
    fields: [
      { k: 'name', label: t('File name'), req: true, span: true },
      { k: 'label', label: t('Description'), span: true },
      { k: 'classId', label: t('Class'), type: 'select', opts: () => classOpts(t('No class'), true) },
      { k: 'folder', label: t('Folder'), list: folders, ph: t('e.g. Course material') },
      {
        k: 'importance',
        label: t('Importance'),
        type: 'select',
        opts: [
          ['', '—'],
          ['critical', t('Critical')],
          ['medium', t('Medium')],
          ['low', t('Low')],
        ],
      },
    ],
    value: { ...f },
    onSave(d) {
      Object.assign(f, d);
      if (d.folder && !S.folders.includes(d.folder)) S.folders.push(d.folder);
      commit();
    },
  });
}

PAGES.files = {
  title: () => t('Files'),
  render(root, [scope = 'all']) {
    const folders = [...new Set([...S.folders, ...S.files.map(x => x.folder).filter(Boolean)])].sort();
    let list = S.files.filter(f => !/^(system|tpl):/.test(f.owner || '')); // templates have their own page
    let title = t('All files');
    if (scope === 'recent') {
      list = list.sort(by(f => f.modified || f.added, -1)).slice(0, 30);
      title = t('Recent');
    } else if (scope === 'attachments') {
      list = list.filter(f => f.owner);
      title = t('Attachments');
    } else if (scope === 'unsorted') {
      list = list.filter(f => !f.owner && !f.folder && !f.classId);
      title = t('Unsorted');
    } else if (scope.startsWith('class:')) {
      const cid = scope.slice(6);
      list = list.filter(f => f.classId === cid);
      title = classOf(cid).name;
    } else if (scope.startsWith('folder:')) {
      const fo = scope.slice(7);
      list = list.filter(f => f.folder === fo);
      title = t(fo);
    }
    if (fileQ) list = list.filter(f => [f.name, f.label, f.folder].join(' ').toLowerCase().includes(fileQ.toLowerCase()));
    if (scope !== 'recent')
      list.sort(
        fileSort === 'name' ? by(f => f.name.toLowerCase()) : fileSort === 'size' ? by('size', -1) : by(f => f.modified || f.added, -1),
      );
    const total = sum(S.files.map(f => f.size || 0));
    const nav = [
      ['all', t('All files'), 'folder', S.files.length],
      ['recent', t('Recent'), 'clock'],
      ['attachments', t('Attachments'), 'clip', S.files.filter(f => f.owner).length],
      ['unsorted', t('Unsorted'), 'inbox', S.files.filter(f => !f.owner && !f.folder && !f.classId).length],
    ];
    const ctx = scope.startsWith('class:') ? { classId: scope.slice(6) } : scope.startsWith('folder:') ? { folder: scope.slice(7) } : {};
    root.innerHTML = `
      <div class="grid" style="grid-template-columns:${isMobile() ? 'minmax(0,1fr)' : '230px minmax(0,1fr)'};align-items:start">
        ${
          isMobile()
            ? `<select data-c="fileScope">${[...nav.map(([k, l]) => [k, l]), ...teachingClasses().map(c => ['class:' + c.id, c.name]), ...folders.map(f => ['folder:' + f, t(f)])].map(([k, l]) => `<option value="${esc(k)}" ${scope === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`
            : `
        <div class="card" style="padding:8px;position:sticky;top:calc(var(--topbar-h) + 12px)"><div class="folder-list">
          ${nav.map(([k, l, ic, n]) => `<a class="nav-item ${scope === k ? 'active' : ''}" href="#/files/${k}"${k === 'unsorted' ? ' data-drop="files:unsorted"' : ''}>${icon(ic, 'sm')}<span>${l}</span>${n ? `<span class="count">${n}</span>` : ''}</a>`).join('')}
          <div class="nav-section">${t('Classes')}</div>
          ${S.classes
            .filter(c => !c.archived)
            .map(
              c =>
                `<a class="nav-item ${scope === 'class:' + c.id ? 'active' : ''}" href="#/files/class:${c.id}" data-drop="files:class:${c.id}"><span class="dot" style="background:${esc(c.color)}"></span><span>${esc(c.name)}</span>${S.files.filter(f => f.classId === c.id).length ? `<span class="count">${S.files.filter(f => f.classId === c.id).length}</span>` : ''}</a>`,
            )
            .join('')}
          <div class="nav-section row between" style="padding-right:4px">${t('Folders')}<button class="icon-btn sm" data-a="newFolder" title="${t('New folder')}">${icon('plus', 'sm')}</button></div>
          ${folders.map(f => `<a class="nav-item ${scope === 'folder:' + f ? 'active' : ''}" href="#/files/folder:${encodeURIComponent(f)}" data-drop="files:folder:${esc(f)}" data-entry="folder:${esc(f)}">${icon('folder', 'sm')}<span class="ellipsis">${esc(t(f))}</span></a>`).join('') || `<div class="faint" style="font-size:12px;padding:4px 10px">${t('No folders yet')}</div>`}
          <div class="faint" style="font-size:11.5px;padding:12px 10px 4px">${t('{n} files · {s}', { n: S.files.length, s: formatBytes(total) })}</div>
        </div></div>`
        }
        <div>
          <div class="toolbar mb-16">${isMobile() ? '' : `<h2 style="margin:0;font-size:18px" class="grow ellipsis">${esc(title)}</h2>`}
            <div class="search-input" style="${isMobile() ? 'flex:1 1 100%;min-width:0' : 'width:220px'}">${icon('search', 'sm')}<input type="search" placeholder="${t('Search files')}" value="${esc(fileQ)}" data-i="fileQ" data-key="fileQ"></div>
            <select class="select-inline" data-c="fileSort"><option value="added" ${fileSort === 'added' ? 'selected' : ''}>${t('Newest')}</option><option value="name" ${fileSort === 'name' ? 'selected' : ''}>${t('Name')}</option><option value="size" ${fileSort === 'size' ? 'selected' : ''}>${t('Size')}</option></select>
            ${ctx.folder ? `<button class="btn" data-a="entryMenu" data-entry="folder:${esc(ctx.folder)}" title="${t('Rename or delete this folder')}">${icon('more', 'sm')}<span class="hide-xs">${t('Folder')}</span></button>` : ''}
            ${list.length ? pickButton('file') : ''}
            <button class="btn" data-a="newTextFile" data-ctx='${esc(JSON.stringify(ctx))}'>${icon('note', 'sm')}<span class="hide-xs">${t('New Markdown')}</span></button>
            <button class="btn primary" data-a="uploadCtx" data-ctx='${esc(JSON.stringify(ctx))}'>${icon('upload', 'sm')}${t('Upload')}</button></div>
          ${TOUCH_ONLY ? '' : `<div class="drop mb-16" data-dropzone style="padding:12px">${icon('upload', 'sm')} ${t('Drop files here')}<small>${t('Excel, Word, PDF, PowerPoint, Markdown, images, code — preview them right here.')}</small><input type="file" multiple data-c="dropUpload" data-ctx='${esc(JSON.stringify(ctx))}'></div>`}
          ${fileGrid(list)}
        </div>
      </div>`;
    const dz = $('[data-dropzone]', root);
    if (!dz) return;
    fileDropZone(dz, async fs => {
      const added = await addFiles(fs, ctx);
      commit();
      toast(t('{n} files added', { n: added.length }));
    });
  },
};

C.fileScope = el => go('files/' + encodeURIComponent(el.value));

C.fileSort = el => {
  fileSort = el.value;
  rerender();
};

I.fileQ = debounce(el => {
  fileQ = el.value;
  rerender();
}, 200);

A.uploadCtx = el => pickAndUpload(JSON.parse(el.dataset.ctx || '{}'));

C.dropUpload = async el => {
  const added = await addFiles(el.files, JSON.parse(el.dataset.ctx || '{}'));
  el.value = '';
  commit();
  toast(t('{n} files added', { n: added.length }));
};

A.newFolder = async () => {
  const n = await promptBox(t('Folder name'));
  if (!n) return;
  if (!S.folders.includes(n)) S.folders.push(n);
  commit();
  go('files/folder:' + encodeURIComponent(n));
};

A.newTextFile = async el => {
  const name = await promptBox(t('File name'), 'notes.md');
  if (!name) return;
  const ctx = JSON.parse(el.dataset.ctx || '{}');
  const nm = /\.\w+$/.test(name) ? name : name + '.md';
  const [m] = await addFiles([new File([`# ${nm.replace(/\.\w+$/, '')}\n\n`], nm, { type: guessMime(nm) })], ctx);
  commit();
  openViewer(m.id, { edit: true });
};
