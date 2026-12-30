/* Files that are dropped, from the browser or from the desktop.

   Files in and out — the same everywhere: browser, desktop app (Linux, Windows, macOS), Android
   - every file drop zone registers with fileDropZone(el, fn). In browsers, Windows and macOS the normal
     HTML drop delivers the files. On Linux, WebKitGTK hands dropped files over empty (WebKit bugs 320301 /
     323277), so the Linux app takes file drops natively (src-tauri/tauri.linux.conf.json); this file reads
     the dropped paths (folders included) and gives them to the zone or lesson / class / folder under the pointer.
   - desktop app: every <input type=file> opens the system file dialog (files or a folder), links with
     download= and all exports use the system save dialog.
   - Android: the system file picker; file types Android does not know (.umz, .sb3, .spenc) are not greyed out,
     and the “Choose folder” buttons are hidden (Android has no folder upload). */
const DROP_ZONES = new WeakMap();

const safely = fn =>
  Promise.resolve()
    .then(fn)
    .catch(err => actionFailed(err, 'files'));

let nativeDrag = false,
  lastOver = null;

/* a drop zone: fn(files) gets File objects (relPath = path inside a dropped folder) */
function fileDropZone(el, fn, { onOver } = {}) {
  if (!el) return;
  DROP_ZONES.set(el, fn);
  el.setAttribute('data-dropzone', '');
  /* a zone that is not a <label>: a tap on its free area opens its first file field (its buttons are labels of their own) */
  if (el.tagName === 'DIV') {
    el.addEventListener('click', e => {
      if (e.target.closest('label,button,a,input,textarea,select')) return;
      $('input[type=file]', el)?.click();
    });
    el.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target === el) {
        e.preventDefault();
        $('input[type=file]', el)?.click();
      }
    });
  }
  const on = v => {
    el.classList.toggle('over', v);
    onOver?.(v);
  };
  ['dragenter', 'dragover'].forEach(ev =>
    el.addEventListener(ev, e => {
      if (!dragHasFiles(e)) return;
      e.preventDefault();
      try {
        e.dataTransfer.dropEffect = 'copy';
      } catch {}
      on(true);
    }),
  );
  el.addEventListener('dragleave', e => {
    if (!el.contains(e.relatedTarget)) on(false);
  });
  el.addEventListener('drop', async e => {
    if (!dragHasFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    on(false);
    endDnd();
    const files = await droppedFiles(e.dataTransfer);
    if (files.length) fn(files); // Linux: empty here — the native drop below delivers them
  });
}

const dragHasFiles = e =>
  [...(e.dataTransfer?.types || [])].some(x => x === 'Files' || x === 'text/uri-list' || x === 'application/x-moz-file');

/* files of an HTML drop, folders included (keeps the path inside the folder) */
async function droppedFiles(dt) {
  if (!dt) return [];
  const entries = [...(dt.items || [])]
    .map(i => {
      try {
        return i.kind === 'file' && i.webkitGetAsEntry ? i.webkitGetAsEntry() : null;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  if (!entries.length) return [...(dt.files || [])];
  const out = [];
  const walk = async (en, path) => {
    if (en.isFile) {
      try {
        const f = await new Promise((res, rej) => en.file(res, rej));
        f.relPath = path + f.name;
        out.push(f);
      } catch {}
    } else if (en.isDirectory) {
      const rd = en.createReader();
      let b;
      do {
        b = await new Promise((res, rej) => rd.readEntries(res, rej));
        for (const c of b) await walk(c, path + en.name + '/');
      } while (b.length);
    }
  };
  for (const en of entries) await walk(en, '');
  return out.length ? out : [...(dt.files || [])];
}

/* ---------- app: paths → File objects (folders walked, hidden files skipped) ---------- */
async function filesFromPaths(paths, { max = 2000 } = {}) {
  const out = [];
  const join = (dir, name) => dir.replace(/[\\/]+$/, '') + (dir.includes('\\') && !dir.includes('/') ? '\\' : '/') + name;
  const base = p =>
    String(p)
      .replace(/[\\/]+$/, '')
      .split(/[\\/]/)
      .pop();
  const read = async (path, rel) => {
    const name = base(path);
    const b64 = await tinvoke('fs_read_b64', { path });
    const blob = await (await fetch('data:application/octet-stream;base64,' + b64)).blob();
    const f = new File([blob], name, { type: guessMime(name) });
    f.relPath = rel + name;
    f.nativePath = path;
    out.push(f);
  };
  const add = async (path, rel) => {
    if (out.length >= max) return;
    let st = null;
    try {
      st = await tinvoke('fs_stat', { path });
    } catch {}
    if (!st) return;
    if (st.dir) {
      const list = await tinvoke('fs_list', { path });
      for (const e of list) {
        if (e.name.startsWith('.') || e.name === '__MACOSX') continue;
        await add(join(path, e.name), rel + base(path) + '/');
      }
    } else await read(path, rel);
  };
  for (const p of paths) {
    try {
      await add(String(p), '');
    } catch (e) {
      toast(t('Could not open {n}: {e}', { n: base(p), e: errMsg(e) }));
    }
  }
  return out;
}

/* ---------- drops: where the pointer is ---------- */
document.addEventListener(
  'dragover',
  e => {
    lastOver = { x: e.clientX, y: e.clientY, at: Date.now() };
  },
  true,
);

function dropElementAt(pos) {
  if (lastOver && Date.now() - lastOver.at < 1500) {
    const el = document.elementFromPoint(lastOver.x, lastOver.y);
    if (el) return el;
  }
  if (!pos) return null;
  const z = typeof uiZoom === 'function' ? uiZoom() : 1; // GTK gives window coordinates; the page is zoomed by the webview
  return document.elementFromPoint(pos.x / z, pos.y / z);
}

async function deliverFiles(files, el) {
  if (!files.length) return;
  for (let x = el; x; x = x.parentElement) {
    const fn = DROP_ZONES.get(x);
    if (fn) return fn(files);
  }
  const tgt = !modalStack.length && el ? dropTarget(el, { external: 'files' }) : null;
  if (tgt) {
    try {
      await handleDrop(tgt.dataset.drop, { files, text: '' });
    } catch (err) {
      console.error(err);
      toast(t('Could not store {name}', { name: files[0]?.name || '' }));
    }
    return;
  }
  // not on a target: the drop zone of this page or dialog (Code review, Scratch, Import …), else Files
  const scope = modalStack.length ? modalStack[modalStack.length - 1].root : document;
  const zone = [...scope.querySelectorAll('[data-dropzone]')].find(z => DROP_ZONES.has(z) && z.offsetParent);
  if (zone) return DROP_ZONES.get(zone)(files);
  if (!modalStack.length) {
    const a = await addFiles(files, dropCtxFromRoute());
    commit();
    toast(t('{n} files saved', { n: a.length }), { action: t('Open'), onAction: () => go('files') });
  }
}

async function nativeDrop(paths, pos) {
  const el = dropElementAt(pos);
  endDnd();
  if (!paths?.length) return;
  const slow = setTimeout(() => toast(t('Reading {n} items…', { n: paths.length }), { id: 'drop-read', ms: 20000 }), 400);
  const files = await filesFromPaths(paths);
  clearTimeout(slow);
  $$('.toast[data-id="drop-read"]').forEach(x => x.remove());
  await deliverFiles(files, el);
}

if (IS_APP_DESKTOP)
  (async () => {
    try {
      const wv = TAURI.webview?.getCurrentWebview?.();
      if (!wv?.onDragDropEvent) return;
      await wv.onDragDropEvent(ev => {
        const p = ev.payload || {};
        if (p.type === 'enter') {
          nativeDrag = true;
          startDnd({ external: 'files' });
        } else if (p.type === 'over') {
          nativeDrag = true;
          if (!document.body.classList.contains('dnd-on')) startDnd({ external: 'files' });
          const el = dropElementAt(p.position);
          const tgt = el && !modalStack.length ? dropTarget(el, { external: 'files' }) : null;
          $$('.drop-over').forEach(x => x !== tgt && x.classList.remove('drop-over'));
          tgt?.classList.add('drop-over');
          $$('[data-dropzone].over').forEach(z => z.classList.toggle('over', !!el && z.contains(el)));
          if (el) el.closest('[data-dropzone]')?.classList.add('over');
        } else if (p.type === 'drop') {
          nativeDrag = false;
          $$('[data-dropzone].over').forEach(z => z.classList.remove('over'));
          safely(() => nativeDrop(p.paths, p.position));
        } else {
          nativeDrag = false;
          $$('[data-dropzone].over').forEach(z => z.classList.remove('over'));
          endDnd();
        }
      });
    } catch (e) {
      console.warn('drag and drop', e);
    }
  })();
