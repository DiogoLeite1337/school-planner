/* The backup / sync folder: which one, what is in it, who wrote last.

   Data safety: backup folder on the computer (data + every file + daily history),
   storage protection, file check, restore from folder, pending drafts */
let backupDir = null,
  backupDirPending = null,
  folderWriting = false,
  folderAgain = false,
  folderError = '';

const canFolder = () => P.canPickFolder();
const LAST_FOLDER_KEY = 'ifen-planner-last-folder';

const lastFolderWrite = () => {
  try {
    return localStorage.getItem(LAST_FOLDER_KEY) || '';
  } catch {
    return '';
  }
};

let storageInfo = { persisted: null, usage: 0, quota: 0 };

async function refreshStorageInfo() {
  try {
    storageInfo.persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : null;
  } catch {}
  try {
    const e = await navigator.storage?.estimate?.();
    if (e) {
      storageInfo.usage = e.usage || 0;
      storageInfo.quota = e.quota || 0;
    }
  } catch {}
  return storageInfo;
}

async function restoreBackupDir() {
  try {
    if (P.nativeFolder()) {
      const p = await store.get('kv', 'backupDirPath');
      if (p) {
        const h = tauriDir(p);
        // Android: file access can be taken back in the phone settings → “Reconnect” asks for it again
        if ((await h.queryPermission()) !== 'granted') backupDirPending = h;
        else {
          backupDir = h;
          const r = await checkFolderNewer();
          if (r === false || r === 'merged' || r === 'loaded') scheduleFolderBackup();
        }
      }
      startFolderWatch();
      return;
    }
    const h = await store.get('kv', 'backupDir');
    if (!h) return;
    startFolderWatch();
    if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') {
      backupDir = h;
      const r = await checkFolderNewer();
      if (r === false || r === 'merged' || r === 'loaded') scheduleFolderBackup();
    } else backupDirPending = h;
  } catch {}
}

async function writeText(dir, name, text) {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(text);
  await w.close();
}

/* each browser gets its own id, so two computers sharing one OneDrive folder never overwrite each other's newer data */
function deviceId() {
  try {
    let id = localStorage.getItem('sp-device-id');
    if (!id) {
      id = Math.random().toString(36).slice(2, 8);
      localStorage.setItem('sp-device-id', id);
    }
    return id;
  } catch {
    return 'web';
  }
}

function lastLocalChange() {
  try {
    return localStorage.getItem('sp-last-change') || '';
  } catch {
    return '';
  }
}

let folderHold = null; // { when, device } while a newer copy from another computer waits for a decision

/* content fingerprint of the data: equal fingerprints = nothing to sync (no ping-pong between computers) */
function hashText(s) {
  let h1 = 0x811c9dc5,
    h2 = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822519);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

const stateHash = () => hashText(JSON.stringify(S));

const syncHash = {
  get: () => {
    try {
      return localStorage.getItem('sp-sync-hash') || '';
    } catch {
      return '';
    }
  },
  set: h => {
    try {
      localStorage.setItem('sp-sync-hash', h);
    } catch {}
  },
};

/* hash of the folder copy this device last wrote or loaded: a folder copy with this hash brings nothing new */
const folderSeen = {
  get: () => {
    try {
      return localStorage.getItem('sp-sync-folder') || '';
    } catch {
      return '';
    }
  },
  set: h => {
    try {
      localStorage.setItem('sp-sync-folder', h || '');
    } catch {}
  },
};

function backupJson() {
  return JSON.stringify({
    app: 'ifen-planner',
    version: 9,
    exported: new Date().toISOString(),
    device: deviceId(),
    changed: lastLocalChange(),
    syncAt: syncAt.get(),
    hash: stateHash(),
    filesInFolder: 'files',
    state: S,
  });
}

/* one document of the folder's files/, readable; null when it is not there or the password is not known */
async function readFolderBlob(fd, f, key) {
  const get = n => fd.getFileHandle(n).catch(() => null);
  const plain = await get(folderFileName(f));
  if (plain) return plain.getFile();
  const enc = await get(folderFileName(f) + '.enc');
  return enc && key ? decryptBlob(await enc.getFile(), key, f.type || '') : null;
}

let folderMeta = { key: '', meta: null }; // what was read last: the folder is looked at every 20 s, the big file only when it is another one

async function readFolderMeta(dir) {
  for (const n of ['planner-data.spenc', 'planner-data.json']) {
    try {
      const h = await dir.getFileHandle(n);
      const { size, lastModified } = h.info ? await h.info() : await h.getFile();
      const key = [dir.tauriPath || dir.name, n, size, lastModified].join('|');
      if (folderMeta.key === key) return folderMeta.meta;
      const head = JSON.parse(await (await h.getFile()).text());
      const meta = {
        name: n,
        device: head.device || '',
        changed: head.changed || head.created || head.exported || '',
        hash: head.hash || '',
        when: lastModified,
      };
      /* a file written a moment ago may be written again with the same time and size */
      folderMeta = Math.abs(Date.now() - lastModified) > 5000 ? { key, meta } : { key: '', meta: null };
      return meta;
    } catch {}
  }
  return null;
}

/* read another device's copy from the folder (plain or with the backup password) → { d, key } | 'password' | null */
async function readFolderCopy(dir, name, { auto = true } = {}) {
  let text;
  try {
    text = await (await (await dir.getFileHandle(name)).getFile()).text();
  } catch {
    return null;
  }
  let d0;
  try {
    d0 = JSON.parse(text);
  } catch {
    return null;
  }
  let key = null;
  if (isEncrypted(d0)) {
    if (auto && !(cryptKey && S.settings.crypt?.salt === d0.kdf.salt)) return 'password';
    const r = await decryptContainer(d0, { title: t('Backup password') });
    if (!r) return null;
    try {
      d0 = JSON.parse(r.text);
    } catch {
      return null;
    }
    key = r.key;
  }
  return d0 && d0.app === 'ifen-planner' && d0.state ? { d: d0, key } : null;
}
