/* Stored documents (the content is kept beside the data, by id) and the daily versions of the data */
async function saveBlob(file) {
  const fid = uid();
  await store.put('files', fid, file);
  return fid;
}

async function getBlob(fid) {
  return (await store.get('files', fid)) || folderBlob(fid);
}

/* the entry of a document can arrive before the document itself (Syncthing): then it is taken from the folder when it is needed */
async function folderBlob(fid) {
  const f = S.files.find(x => x.id === fid);
  if (!f || !backupDir) return undefined;
  try {
    const b = await readFolderBlob(await backupDir.getDirectoryHandle('files'), f, cryptKey);
    if (b) await store.put('files', fid, b);
    return b || undefined;
  } catch {
    return undefined;
  }
}

async function addFiles(fileList, meta = {}) {
  const out = [];
  for (const f of [...fileList]) {
    try {
      const fid = await saveBlob(f);
      const m = {
        id: fid,
        name: f.name,
        type: f.type || guessMime(f.name),
        size: f.size,
        added: new Date().toISOString(),
        folder: '',
        classId: '',
        ...meta,
      };
      S.files.push(m);
      out.push(m);
    } catch (e) {
      console.error(e);
      toast(t('Could not store {name}', { name: f.name }));
    }
  }
  return out;
}

function filesOf(owner) {
  return S.files.filter(f => f.owner === owner);
}

/* only the entry goes: the document itself stays until the next start (gcBlobs), so undo can bring it back */
async function removeFile(fid) {
  S.files = S.files.filter(f => f.id !== fid);
}

/* Documents nobody refers to any more are deleted, but only a day after they were first seen without an entry: another tab may just be
   adding them, a backup may be on its way in, or the teacher may still undo. */
const ORPHAN_MS = 864e5;

async function gcBlobs() {
  if (modalStack.length) {
    setTimeout(gcBlobs, 60000);
    return;
  } // never while a restore / import dialog is open
  await tidySnapshots().catch(() => {});
  try {
    const keys = await store.keys('files');
    const live = new Set(S.files.map(f => f.id));
    const idx = (await store.get('kv', 'snapIndex')) || [];
    /* documents still used by a saved version stay; versions remember their document ids (older ones are read once) */
    let filled = false;
    for (const sn of idx) {
      if (!Array.isArray(sn.fileIds)) {
        try {
          const j = await store.get('kv', sn.key);
          sn.fileIds = (JSON.parse(j).files || []).map(f => f.id);
          filled = true;
        } catch {
          continue;
        }
      }
      sn.fileIds.forEach(id => live.add(id));
    }
    if (filled) {
      /* merge into the current list: a version saved meanwhile must not be dropped */ const ids = new Map(
        idx.map(x => [x.key, x.fileIds]),
      );
      const cur = (await store.get('kv', 'snapIndex')) || [];
      cur.forEach(x => {
        if (!Array.isArray(x.fileIds) && ids.get(x.key)) x.fileIds = ids.get(x.key);
      });
      await store.put('kv', 'snapIndex', cur);
    }
    if (modalStack.length) return; // a restore started meanwhile: leave everything
    const seen = (await store.get('kv', 'orphans')) || {},
      now = Date.now(),
      next = {};
    for (const k of keys) {
      if (live.has(k)) continue;
      if (seen[k] && now - seen[k] > ORPHAN_MS) await store.del('files', k);
      else next[k] = Math.min(seen[k] || now, now);
    }
    if (JSON.stringify(next) !== JSON.stringify(seen)) await store.put('kv', 'orphans', next);
  } catch {}
}

/* ---------- Version history: one version per day and one before every bigger step; 14 + 10 are kept ---------- */
let lastSnap = 0;
let snapJob = Promise.resolve(); // one after the other: two at once would lose one of them in the list

const maybeSnapshot = (label = '') => (snapJob = snapJob.catch(() => {}).then(() => takeSnapshot(label)));

/* versions that are in no list (the app was closed in the middle) */
const tidySnapshots = () =>
  (snapJob = snapJob
    .catch(() => {})
    .then(async () => {
      if (!store.db) return;
      const known = new Set(((await store.get('kv', 'snapIndex')) || []).map(x => x.key));
      for (const k of await store.keys('kv'))
        if (/^snap:/.test(k) && !known.has(k) && Date.now() - +k.split(':').pop() > 36e5) await store.del('kv', k);
    }));

async function takeSnapshot(label) {
  if (!store.db || !S) return;
  const day = todayISO();
  const idx = (await store.get('kv', 'snapIndex')) || [];
  if (!label && idx.some(x => x.day === day && x.label === 'auto')) return;
  const json = JSON.stringify(S);
  const key = 'snap:' + day + ':' + (lastSnap = Math.max(Date.now(), lastSnap + 1));
  await store.put('kv', key, json);
  idx.push({
    key,
    day,
    at: new Date().toISOString(),
    size: json.length,
    label: label || 'auto',
    lessons: S.lessons.length,
    students: S.students.length,
    exams: S.exams.length,
    fileIds: S.files.map(f => f.id),
  });
  idx.sort((a, b) => b.at.localeCompare(a.at));
  /* many versions “before sync” in one day must not push out the ones of the last days */
  let auto = 14,
    named = 10;
  const keep = idx.filter(x => x.keep || (x.label === 'auto' ? auto-- > 0 : named-- > 0)); // locked ones stay (pages/settings/versions.js)
  await store.put('kv', 'snapIndex', keep);
  for (const d of idx) if (!keep.includes(d)) await store.del('kv', d.key);
}

async function restoreSnapshot(key) {
  const json = await store.get('kv', key);
  if (!json) {
    toast(t('This version is no longer available'));
    return;
  }
  await maybeSnapshot(t('before restore'));
  goBackTo(normalize(JSON.parse(json)));
  applyTheme();
  commit();
  toast(t('Version restored'));
}
