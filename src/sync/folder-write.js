/* Writing data, documents and daily copies into the folder; choosing the folder */
const folderFileName = f => f.id + '__' + safeName(f.name || 'file');

async function writeBlob(dir, name, blob) {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(blob);
  await w.close();
}

async function folderNames(dir) {
  const out = [];
  for await (const name of dir.keys()) out.push(name);
  return out;
}

/* Documents of the folder that nobody has any more (a deleted student, a deleted file). They stay as long as the daily copies
   (30 days), another device may still bring their entry; then they go. Looked at once a day. */
const FOLDER_KEEP_MS = 31 * 864e5;

async function tidyFolderDocs(fd, names) {
  try {
    if (localStorage.getItem('sp-folder-tidy') === todayISO()) return;
    const known = new Set(S.files.map(f => f.id));
    ((await store.get('kv', 'snapIndex')) || []).forEach(x => (x.fileIds || []).forEach(id => known.add(id)));
    const seen = (await store.get('kv', 'folderOrphans')) || {},
      now = Date.now(),
      next = {};
    for (const n of names) {
      const id = n.split('__')[0];
      if (!n.includes('__') || known.has(id)) continue; // not one of ours, or still in use
      const since = Math.min(seen[n] || now, now);
      if (now - since > FOLDER_KEEP_MS) await fd.removeEntry(n).catch(() => {});
      else next[n] = since;
    }
    await store.put('kv', 'folderOrphans', next);
    localStorage.setItem('sp-folder-tidy', todayISO());
  } catch {} // tidying up never stops the backup
}

/* Everything goes to the folder: data (every change, 5 s later), one copy per day (last 30 days), every document.
   With a backup password the folder only holds encrypted copies (.spenc / .enc) — plain copies are removed. */
async function writeFolderBackup({ force = false } = {}) {
  if (!backupDir || folderHold || cryptLocked()) return false;
  if (folderWriting) {
    folderAgain = true;
    return false;
  }
  folderWriting = true;
  try {
    /* the other device may have saved since the last look (20 s): load it or ask first — never write over it.
       force: the teacher chose “Keep this computer”. */
    if (!force) {
      const r = await checkFolderNewer({ auto: true });
      if (r === 'busy') {
        folderAgain = true;
        return false;
      }
      if (r === true || r === 'password') return false;
      if (r) rerender();
    }
    if (cryptLocked()) return false; // the password came with the data of the other device
    const enc = cryptOn(),
      here = stateHash(),
      ext = enc ? 'spenc' : 'json';
    let exists = false;
    try {
      await backupDir.getFileHandle('planner-data.' + ext);
      exists = true;
    } catch {}
    const hist = await backupDir.getDirectoryHandle('history', { create: true });
    if (!(exists && here === syncHash.get())) {
      const json = backupJson();
      const main = enc ? await encryptText(json, cryptKey, S.settings.crypt, { hash: here }) : json;
      await writeText(backupDir, 'planner-data.' + ext, main);
      await writeText(hist, `planner-data-${todayISO()}-${deviceId()}.${ext}`, main);
      syncHash.set(here);
      folderSeen.set(here);
    }
    const hn = await folderNames(hist);
    hn.filter(n => n.includes('-' + deviceId() + '.') || /^planner-data-\d{4}-\d\d-\d\d\.(json|spenc)$/.test(n))
      .filter(n => /^planner-data-\d{4}/.test(n))
      .sort()
      .slice(0, -30)
      .forEach(n => hist.removeEntry(n).catch(() => {}));
    hn.filter(n => n.startsWith('merged-'))
      .sort()
      .slice(0, -30)
      .forEach(n => hist.removeEntry(n).catch(() => {}));
    const fd = await backupDir.getDirectoryHandle('files', { create: true });
    let names = await folderNames(fd);
    if (enc) {
      /* new password → documents are encrypted again with the new key */
      let info = null;
      try {
        info = JSON.parse(await (await (await backupDir.getFileHandle('keyinfo.json')).getFile()).text());
      } catch {}
      if (!info || info.salt !== S.settings.crypt.salt) {
        for (const n of names.filter(n => n.endsWith('.enc'))) await fd.removeEntry(n).catch(() => {});
        names = names.filter(n => !n.endsWith('.enc'));
      }
      await writeText(
        backupDir,
        'keyinfo.json',
        JSON.stringify({
          format: ENC_FORMAT,
          salt: S.settings.crypt.salt,
          iter: S.settings.crypt.iter,
          hint: S.settings.crypt.hint || '',
          note: 'Not secret. Needed with your password to open the .enc documents.',
        }),
      );
      /* no readable copies left behind */
      await backupDir.removeEntry('planner-data.json').catch(() => {});
      for (const n of hn.filter(n => n.endsWith('.json'))) await hist.removeEntry(n).catch(() => {});
    } else {
      await backupDir.removeEntry('planner-data.spenc').catch(() => {});
    }
    const have = new Set(names);
    for (const f of S.files) {
      const n = folderFileName(f) + (enc ? '.enc' : '');
      if (have.has(n)) continue;
      const b = await getBlob(f.id);
      if (!b) continue;
      await writeBlob(fd, n, enc ? await encryptBlob(b) : b);
      have.add(n);
    }
    /* … nor readable documents, but only once their encrypted copy is there: one may have come from another device and exist nowhere else */
    if (enc) {
      const open = new Set(S.files.filter(f => !have.has(folderFileName(f) + '.enc')).map(folderFileName));
      for (const n of names) if (!n.endsWith('.enc') && !open.has(n)) await fd.removeEntry(n).catch(() => {});
    }
    await tidyFolderDocs(fd, names);
    await writeText(
      backupDir,
      'README.txt',
      'School Planner backup folder\n\n' +
        (enc
          ? 'planner-data.spenc = all your data, encrypted with your backup password\nfiles/*.enc = every uploaded document, encrypted\nhistory/ = one encrypted copy per day (last 30 days)\nkeyinfo.json = not secret, needed together with the password\n'
          : 'planner-data.json = all your data (classes, lessons, marks, notes, tasks...)\nfiles/ = every uploaded document\nhistory/ = one copy per day (last 30 days)\n') +
        '\nTo restore: Settings > Data & backup > Restore from backup folder (choose the latest copy or any day).\n',
    );
    try {
      localStorage.setItem(LAST_FOLDER_KEY, new Date().toISOString());
    } catch {}
    folderError = '';
    updateSafetyDot();
    return true;
  } catch (e) {
    console.warn('folder backup failed', e);
    const first = !folderError;
    folderError = errMsg(e);
    if (e.name !== 'NotAllowedError' && e.name !== 'SecurityError') {
      // disk full, folder moved or unplugged: say it once, try again every minute
      if (first)
        toast(t('The backup folder cannot be written: {e}', { e: folderError.slice(0, 90) }), {
          ms: 12000,
          action: t('Settings'),
          onAction: () => go('settings/data'),
        });
      setTimeout(() => {
        if (backupDir && folderError) scheduleFolderBackup();
      }, 60000);
    }
    if (e.name === 'NotAllowedError' || e.name === 'SecurityError') {
      backupDirPending = backupDir;
      backupDir = null;
    }
    updateSafetyDot();
    return false;
  } finally {
    folderWriting = false;
    if (folderAgain) {
      folderAgain = false;
      scheduleFolderBackup();
    }
  }
}

let folderDue = false; // a change waits for the 5-second folder write

const folderDebounced = debounce(() => {
  folderDue = false;
  writeFolderBackup();
}, 5000);

const scheduleFolderBackup = () => {
  folderDue = true;
  folderDebounced();
};

/* Phones: the app may be frozen a moment after it goes to the background, so a waiting change is written at once.
   Back in front: the other device's changes (Syncthing) are looked at right away, not after 20 s. */
document.addEventListener('visibilitychange', () => {
  if (!backupDir || folderHold) return;
  if (document.visibilityState === 'hidden') {
    if (folderDue) {
      folderDue = false;
      writeFolderBackup().catch(() => {});
    }
    return;
  }
  if (modalStack.length || folderWriting) return;
  checkFolderNewer({ auto: true })
    .then(r => {
      if (r && r !== 'busy') rerender();
      if (r === 'merged') scheduleFolderBackup();
    })
    .catch(() => {});
});

listeners.add(() => {
  if (backupDir) scheduleFolderBackup();
});

A.linkBackupDir = async () => {
  if (!canFolder()) return toast(t('Available in Chrome and Edge on a computer.'));
  try {
    const nat = P.nativeFolder();
    const h = nat
      ? await P.pickFolder(t('Choose your sync / backup folder'))
      : await window.showDirectoryPicker({ id: 'ifen-planner-backup', mode: 'readwrite' });
    if (!h) return;
    backupDir = h;
    backupDirPending = null;
    await store.put('kv', nat ? 'backupDirPath' : 'backupDir', nat ? h.tauriPath : h);
    startFolderWatch();
    {
      const r = await checkFolderNewer();
      if (r === true || r === 'password' || r === 'busy') {
        rerender();
        return;
      }
    }
    toast(t('Saving a copy to “{n}”…', { n: h.name }));
    const ok = await writeFolderBackup();
    toast(ok ? t('Backup folder ready — every change is now copied there.') : t('Could not write to this folder'));
    rerender();
  } catch (e) {
    if (e.name !== 'AbortError') toast(t('Could not use this folder'));
  }
};

A.reconnectBackupDir = async () => {
  const h = backupDirPending;
  if (!h) return A.linkBackupDir();
  try {
    if ((await h.requestPermission({ mode: 'readwrite' })) === 'granted') {
      backupDir = h;
      backupDirPending = null;
      const r = await checkFolderNewer();
      if (r === false || r === 'merged' || r === 'loaded') {
        await writeFolderBackup();
        toast(t('Backup folder reconnected'));
      }
      rerender();
    }
  } catch {
    toast(t('Could not use this folder'));
  }
};

A.unlinkBackupDir = async () => {
  if (!(await confirmBox(t('Stop copying to the backup folder? The files already there stay.'), { ok: t('Stop'), danger: false }))) return;
  backupDir = null;
  backupDirPending = null;
  folderHold = null;
  folderDue = false;
  await store.del('kv', 'backupDir');
  await store.del('kv', 'backupDirPath');
  rerender();
};

A.backupDirNow = async () => {
  const ok = await writeFolderBackup();
  toast(ok ? t('Copied to the backup folder') : t('Could not write to this folder'));
  rerender();
};

A.askPersist = async () => {
  let ok = false;
  try {
    ok = await navigator.storage.persist();
  } catch {}
  await refreshStorageInfo();
  rerender();
  toast(
    ok
      ? t('The browser will keep your data.')
      : t('The browser did not confirm it. Bookmark the page or install it as an app, then try again — and keep a backup folder.'),
    { ms: 7000 },
  );
};
