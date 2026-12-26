/* Backup as a file; uploads */
/* One text cannot hold more than about 500 MB, and a document needs a third more room in it. The folder has no such limit. */
const ONE_FILE_MAX = 250 * 1048576;
const docsSize = () => sum(S.files.map(f => f.size || 0));
const docsFit = () => docsSize() <= ONE_FILE_MAX;

async function buildBackup(withFiles = true) {
  const out = {
    app: 'ifen-planner',
    version: 7,
    exported: new Date().toISOString(),
    device: deviceId(),
    syncAt: syncAt.get(),
    state: S,
    files: {},
  };
  if (withFiles)
    for (const f of S.files) {
      const b = await getBlob(f.id);
      if (b) out.files[f.id] = await blobToDataUrl(b);
    }
  return out;
}

async function exportBackup(withFiles = true) {
  if (cryptLocked()) await A.unlockBackups();
  if (cryptLocked()) return;
  if (withFiles && !docsFit()) {
    const ok = await confirmBox(
      t('Your documents ({s}) are too big for one file. Download the data without them? With a backup folder the documents are saved too.', { s: formatBytes(docsSize()) }), // prettier-ignore
      { title: t('Backup file'), ok: t('Without documents') },
    );
    if (!ok) return;
    withFiles = false;
  }
  const out = await buildBackup(withFiles);
  const enc = cryptOn();
  const name = `planner-backup-${todayISO()}${withFiles ? '' : '-nofiles'}${enc ? '-protected' : ''}.json`;
  downloadText(enc ? await encryptText(JSON.stringify(out)) : JSON.stringify(out), name, 'application/json');
  S.settings.lastExport = new Date().toISOString();
  commit({ render: false });
  toast(enc ? t('Password-protected backup downloaded') : t('Backup downloaded'));
}

async function importBackupFile(file) {
  let d;
  try {
    d = JSON.parse(await file.text());
  } catch {
    toast(t('This is not a valid backup file'));
    return;
  }
  return importBackupData(d);
}

/* a backup object (from a file, the backup folder or another device) replaces the data — after a confirmation */
async function importBackupData(d, { title = t('Import backup'), question = '' } = {}) {
  let encKey = null,
    encSalt = '';
  if (isEncrypted(d)) {
    const r = await decryptContainer(d, { title: t('Backup password') });
    if (!r) return false;
    encKey = r.key;
    encSalt = d.kdf.salt;
    try {
      d = JSON.parse(r.text);
    } catch {
      toast(t('This is not a valid backup file'));
      return false;
    }
  }
  let next;
  if (d.app === 'ifen-planner' && d.state) {
    next = normalize(d.state);
  } else if (Array.isArray(d.lessons) && Array.isArray(d.classes)) {
    next = normalize(await migrateV6(d));
  } else {
    toast(t('This is not a valid backup file'));
    return false;
  }
  /* a backup file on a device that syncs = going back; data that comes straight from another device is taken as it is */
  const back = !question && syncedBefore() && !freshData();
  question ||=
    t('Replace all current data with this backup? Your current data is kept in the version history.') +
    (back ? ' ' + t('Your other devices take it over too.') : '');
  const ok = await confirmBox(question, { title, ok: t('Replace data'), danger: true });
  if (!ok) return false;
  await maybeSnapshot(t('before import'));
  /* documents are stored only now, right before the data switches (never before the confirmation) */
  for (const [fid, du] of Object.entries(d.files || {})) {
    const b = dataUrlToBlob(du);
    if (b) await store.put('files', fid, b);
  }
  if (back) goBackTo(next);
  else {
    S = next;
    syncReindex();
  }
  if (encKey && S.settings.crypt?.salt === encSalt) {
    cryptKey = encKey;
    await store.put('kv', 'cryptKey', encKey);
  }
  await cryptSelfCheck();
  applyTheme();
  commit();
  toast(t('Backup imported'));
  if (cryptLocked()) A.unlockBackups();
  return true;
}

/* Linked backup file (File System Access API — Chrome/Edge) */
let linkedHandle = null,
  linkedFailed = false;

const scheduleLinkedBackup = debounce(async () => {
  if (!linkedHandle || cryptLocked()) return;
  try {
    const txt = JSON.stringify({ app: 'ifen-planner', version: 7, exported: new Date().toISOString(), state: S, files: {} });
    const w = await linkedHandle.createWritable();
    await w.write(cryptOn() ? await encryptText(txt) : txt);
    await w.close();
    S.settings.lastLinkedWrite = new Date().toISOString();
    linkedFailed = false;
  } catch (e) {
    console.warn('linked backup failed', e);
    if (!linkedFailed)
      toast(t('The linked file “{n}” cannot be written: {e}', { n: linkedHandle.name, e: errMsg(e).slice(0, 90) }), { ms: 12000 });
    linkedFailed = true;
  }
}, 4000);

async function restoreLinkedHandle() {
  try {
    const h = await store.get('kv', 'backupHandle');
    if (h && (await h.queryPermission({ mode: 'readwrite' })) === 'granted') linkedHandle = h;
    else if (h) ((linkedHandle = null), (S.settings._linkedName = h.name));
  } catch {}
}

/* ---------- Upload helper ---------- */
function pickAndUpload(meta = {}, after) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.multiple = true;
  inp.onchange = async () => {
    if (!inp.files.length) return;
    const added = await addFiles(inp.files, meta);
    commit();
    toast(t('{n} files added', { n: added.length }));
    after && after(added);
  };
  inp.click();
}
