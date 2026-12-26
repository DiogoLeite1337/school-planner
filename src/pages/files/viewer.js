/* Preview of a file: the window. What it shows depends on the kind of file (fileKind): VIEWERS.sheet, VIEWERS.text …
   w = { f, k, ext, opts, blob, url, unsaved, m, bar, vb, setBar } */
const VIEWERS = {};

async function openViewer(fid, opts = {}) {
  recordRecent('file', fid);
  const f = S.files.find(x => x.id === fid);
  if (!f) {
    toast(t('File not found'));
    return;
  }
  const blob = await getBlob(fid);
  if (!blob) {
    toast(t('The file content is missing (maybe from an import without files).'));
    return;
  }
  return showFile(f, blob, opts);
}

/* opts.look: only to look at (a file that is not stored) */
async function showFile(f, blob, opts = {}) {
  const k = fileKind(f.name, f.type);
  /* what a viewer gets; the text editor changes blob, url and unsaved */
  const w = { f, k, ext: extOf(f.name), opts, blob, url: URL.createObjectURL(blob), unsaved: () => false };
  const m = modal({
    title: `<span class="row" style="min-width:0">${fileIcon(f.name, f.type)}<span class="ellipsis">${esc(f.name)}</span></span>`,
    sub: `${formatBytes(blob.size)}${f.classId ? ' · ' + classTag(f.classId) : ''}${f.owner ? ' · ' + esc(ownerLabel(f.owner)) : ''}`,
    size: 'xl',
    body: `<div class="viewer"><div class="viewer-bar" data-bar></div><div class="viewer-body" data-vb><div class="empty">${t('Loading…')}</div></div></div>`,
    headExtra: `${IS_APP_DESKTOP && f.id ? `<button class="icon-btn" data-outside title="${t('Open in the default program')}" aria-label="${t('Open in the default program')}">${icon('ext')}</button>` : ''}<a class="icon-btn" href="${w.url}" download="${esc(f.name)}" title="${t('Download')}">${icon('download')}</a>${['pdf', 'image', 'video', 'audio'].includes(k) && w.ext !== 'svg' && !IS_APP ? `<a class="icon-btn" href="${w.url}" target="_blank" rel="noopener" title="${t('Open in new tab')}">${icon('ext')}</a>` : ''}`,
    guard: () => w.unsaved(),
    onClose: () => setTimeout(() => URL.revokeObjectURL(w.url), 1000),
  });
  const out = $('[data-outside]', m.root);
  if (out) out.onclick = () => openOutside(f.id);
  m.body.style.padding = '0';
  m.el.style.maxHeight = 'calc(94dvh / var(--zoom, 1))';
  const bar = $('[data-bar]', m.root),
    vb = $('[data-vb]', m.root);
  const setBar = html => {
    bar.innerHTML = html;
    bar.classList.toggle('hidden', !html);
  };
  setBar('');
  Object.assign(w, { m, bar, vb, setBar });
  try {
    await (VIEWERS[k] || VIEWERS.other)(w);
  } catch (e) {
    console.error(e);
    vb.innerHTML = emptyState(
      'alert',
      t('Could not open this file'),
      esc(errMsg(e) || ''),
      `<a class="btn" href="${w.url}" download="${esc(f.name)}">${icon('download', 'sm')}${t('Download')}</a>`,
    );
  }
}

function chooseClass(title, cb) {
  formModal({
    title,
    size: 'sm',
    fields: [{ k: 'classId', label: t('Class'), type: 'select', opts: () => classOpts(false), req: true }],
    value: { classId: gb.classId || teachingClasses()[0]?.id },
    submit: t('Continue'),
    onSave: d => {
      cb(d.classId);
    },
  });
}

async function importStudentsFromStored(fid) {
  const f = S.files.find(x => x.id === fid);
  const b = await getBlob(fid);
  chooseClass(t('Import students into…'), cid => importStudentsFromFile(new File([b], f.name, { type: f.type }), cid));
}
