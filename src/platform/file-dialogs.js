/* File dialog of the system; documents in their own program */
const MIME_EXT = {
  'application/json': ['json'],
  'text/calendar': ['ics'],
  'text/csv': ['csv'],
  'text/plain': ['txt'],
  'application/pdf': ['pdf'],
  'image/*': ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'heic'],
  'video/*': ['mp4', 'webm', 'mov', 'mkv'],
  'audio/*': ['mp3', 'm4a', 'wav', 'ogg'],
  'application/zip': ['zip'],
};

async function pickWithDialog(inp) {
  const dir = inp.hasAttribute('webkitdirectory');
  const exts = [
    ...new Set(
      (inp.accept || '')
        .split(',')
        .map(x => x.trim().toLowerCase())
        .flatMap(a => (a.startsWith('.') ? [a.slice(1)] : MIME_EXT[a] || []))
        .filter(Boolean),
    ),
  ];
  let sel;
  try {
    sel = await TAURI.dialog.open({
      multiple: inp.multiple || dir,
      directory: dir,
      filters:
        !dir && exts.length
          ? [
              { name: exts.map(x => '.' + x).join(' '), extensions: [...exts, ...exts.map(x => x.toUpperCase())] },
              { name: t('All files'), extensions: ['*'] },
            ]
          : undefined,
    });
  } catch (e) {
    toast(errMsg(e));
    return;
  }
  if (!sel) return;
  const files = await filesFromPaths((Array.isArray(sel) ? sel : [sel]).map(String));
  if (!files.length) return;
  Object.defineProperty(inp, 'files', { configurable: true, get: () => files });
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
}

const nativeClick = HTMLInputElement.prototype.click;

if (IS_APP_DESKTOP && TAURI.dialog?.open) {
  // labels and buttons around a hidden file field
  document.addEventListener(
    'click',
    e => {
      const inp = e.target?.closest?.('input[type=file]');
      if (!inp || inp.disabled) return;
      e.preventDefault();
      e.stopPropagation();
      safely(() => pickWithDialog(inp));
    },
    true,
  );
  // fields made in code and clicked with .click() (they are not in the page, so no click event reaches it)
  HTMLInputElement.prototype.click = function () {
    if (this.type === 'file' && !this.isConnected) {
      safely(() => pickWithDialog(this));
      return;
    }
    return nativeClick.call(this);
  };
}

/* ---------- desktop app: a document in the program the computer has for it (Word, LibreOffice, PDF reader …) ----------
   The other program gets a copy. When it was saved there, the planner offers to take the new version over. */
const outside = new Map(); // file id → { path, mtime }

const RUNS = /\.(exe|msi|bat|cmd|com|scr|ps1|vbs|vbe|jse?|wsf|hta|lnk|reg|jar|sh|run|desktop|appimage|deb|dmg|pkg|command|app)$/i; // would be started, not shown

async function openOutside(fid) {
  const f0 = S.files.find(x => x.id === fid);
  if (f0 && RUNS.test(f0.name))
    return void toast(t('{n} is a program or script. Download it if you really want to start it.', { n: f0.name }), { ms: 7000 });
  const f = f0,
    blob = f && (await getBlob(fid));
  if (!blob) return void toast(t('File not found'));
  try {
    const path = await tinvoke('open_copy', { id: fid, name: f.name, data: await blobToB64(blob) });
    const st = await tinvoke('fs_stat', { path });
    outside.set(fid, { path, mtime: st?.mtime || 0 });
    toast(t('{n} opens in its program. Save it there, and you can take the changes over here.', { n: f.name }), { ms: 6000 });
  } catch (e) {
    toast(t('Could not open {n}: {e}', { n: f.name, e: errMsg(e) }), { ms: 8000 });
  }
}

async function outsideCheck() {
  for (const [fid, o] of outside) {
    const st = await tinvoke('fs_stat', { path: o.path }).catch(() => null);
    if (!st || st.mtime === o.mtime || !st.size) continue;
    o.mtime = st.mtime;
    const f = S.files.find(x => x.id === fid);
    if (!f) {
      outside.delete(fid);
      continue;
    }
    toast(t('“{n}” was changed in the other program.', { n: f.name }), {
      id: 'outside-' + fid,
      ms: 60000,
      action: t('Take over'),
      onAction: () =>
        safely(async () => {
          const [nf] = await filesFromPaths([o.path]);
          if (!nf) return;
          await store.put('files', fid, new Blob([await nf.arrayBuffer()], { type: f.type || guessMime(f.name) }));
          f.size = nf.size;
          f.modified = new Date().toISOString();
          commit();
          toast(t('Saved'));
        }),
    });
  }
}

if (IS_APP_DESKTOP) {
  window.addEventListener('focus', () => {
    if (outside.size) safely(outsideCheck);
  });
  setInterval(() => {
    if (outside.size && document.visibilityState === 'visible') safely(outsideCheck);
  }, 8000);
}

/* Android: a type the system does not know (.umz, .sb3) would be greyed out in the picker — let it show every file */
if (IS_ANDROID) {
  const loosen = inp => {
    if (inp?.type === 'file' && /(^|,)\s*\.[a-z0-9]/i.test(inp.accept || '') && !/image\/|video\/|audio\//.test(inp.accept))
      inp.removeAttribute('accept');
  };
  document.addEventListener('click', e => loosen(e.target?.closest?.('input[type=file]')), true);
  HTMLInputElement.prototype.click = function () {
    loosen(this);
    return nativeClick.call(this);
  };
}

/* apps: links that download a file (Files page) go through the save dialog too */
if (IS_APP)
  document.addEventListener(
    'click',
    e => {
      const a = e.target?.closest?.('a[download]');
      if (!a || !a.href) return;
      e.preventDefault();
      e.stopPropagation();
      safely(async () => {
        const b = await (await fetch(a.href)).blob();
        await downloadBlob(b, a.getAttribute('download') || 'file');
      });
    },
    true,
  );
