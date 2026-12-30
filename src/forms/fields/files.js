/* Field: attached files */
FIELD_TYPES.files = {
  html: () =>
    `<div class="stack gap-4" data-list></div><label class="drop mt-8">${icon('upload')}<div>${TOUCH_ONLY ? t('Tap to choose files') : t('Drop files here or click to browse')}</div><small>${t('PDF, Word, Excel, PowerPoint, Markdown, images, code…')}</small><input type="file" multiple></label>${TOUCH_ONLY ? `<button type="button" class="btn sm mt-8" data-photo>${icon('camera', 'sm')}${t('Take photo')}</button>` : ''}`,
  mount(el, f, v) {
    let keep = (v[f.k] || []).slice();
    const add = [];
    const list = $('[data-list]', el),
      drop = $('.drop', el),
      inp = $('input[type=file]', el);
    const draw = () => {
      const metas = [...keep.map(id => S.files.find(x => x.id === id)).filter(Boolean), ...add];
      list.innerHTML = metas
        .map(
          m =>
            `<div class="file-chip">${fileIcon(m.name, m.type)}<div class="grow"><div class="name ellipsis">${esc(m.name)}</div><div class="meta">${formatBytes(m.size || 0)}</div></div>${keep.includes(m.id) ? `<button type="button" class="icon-btn sm" data-view="${m.id}" title="${t('Open')}">${icon('eye', 'sm')}</button>` : ''}<button type="button" class="icon-btn sm" data-rm="${m.id}">${icon('x', 'sm')}</button></div>`,
        )
        .join('');
    };
    const store1 = async files => {
      for (const file of files) {
        try {
          const fid = await saveBlob(file);
          add.push({ id: fid, name: file.name, type: file.type || guessMime(file.name), size: file.size, added: new Date().toISOString() });
        } catch {
          toast(t('Could not store {name}', { name: file.name }));
        }
      }
      draw();
    };
    const take = files => (el._pending = Promise.resolve(el._pending).then(() => store1(files))); // Save waits for this
    inp.onchange = () => {
      take([...inp.files]);
      inp.value = '';
    };
    const photo = $('[data-photo]', el);
    if (photo) photo.onclick = () => takePhoto(f => take([f]));
    fileDropZone(drop, take);
    list.addEventListener('click', e => {
      const rm = e.target.closest('[data-rm]');
      if (rm) {
        const id = rm.dataset.rm;
        keep = keep.filter(x => x !== id);
        const i = add.findIndex(x => x.id === id);
        if (i >= 0) add.splice(i, 1);
        draw();
      }
      const vw = e.target.closest('[data-view]');
      if (vw) openViewer(vw.dataset.view);
    });
    el._get = () => ({ keep, add });
    draw();
  },
  read: el => el._get(),
};

function applyAttachments(owner, classId, val) {
  if (!val) return;
  const before = filesOf(owner).map(f => f.id);
  before.filter(id => !val.keep.includes(id)).forEach(id => removeFile(id));
  val.add.forEach(m => S.files.push({ ...m, owner, classId: classId || '', folder: '' }));
  S.files
    .filter(f => f.owner === owner)
    .forEach(f => {
      if (classId) f.classId = classId;
    });
}
