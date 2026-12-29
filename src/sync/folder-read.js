/* Changes of the other devices: noticed, merged, loaded */
/* Syncthing keeps both copies when both devices saved at once: “planner-data.sync-conflict-….json”.
   Their content is merged in here, then the copy moves to history/ (nothing is lost, the folder stays tidy). */
async function mergeConflictCopies() {
  const names = [];
  try {
    for await (const n of backupDir.keys()) if (/^planner-data\.sync-conflict-[^/]*\.(json|spenc)$/i.test(n)) names.push(n);
  } catch {
    return 0;
  }
  let n = 0;
  for (const name of names) {
    const copy = await readFolderCopy(backupDir, name, { auto: true });
    if (!copy || copy === 'password') continue;
    const r = await applyRemote(copy.d, { fromDir: backupDir, key: copy.key });
    try {
      const text = await (await (await backupDir.getFileHandle(name)).getFile()).text();
      const hist = await backupDir.getDirectoryHandle('history', { create: true });
      await writeText(hist, 'merged-' + name, text);
      await backupDir.removeEntry(name);
    } catch {}
    if (r.changed) n += r.stats.changesHere || 1;
  }
  return n;
}

/* the first time a device that already has its own data meets the folder: ask once (combining two planners
   that were set up separately would double the classes and students) */
function askFirstSync(m, overlap) {
  return new Promise(res => {
    let done = false;
    const when = m.changed ? fmtDate(dayOf(m.changed)) + ' ' + new Date(m.changed).toTimeString().slice(0, 5) : '';
    const md = modal({
      title: t('Sync with this folder'),
      size: 'sm',
      body: `<div class="stack">
      <p class="muted" style="font-size:13px;margin:0">${t('The folder holds planner data from another device ({d}) and this device has its own data.', { d: esc(when) })}${overlap.common < Math.min(overlap.a, overlap.b) / 2 ? ` <strong>${t('They do not seem to share classes or students — combining them could create doubles.')}</strong>` : ''}</p>
      <button class="list-row tr-choice" data-v="combine">${icon('refresh')}<div class="grow"><strong>${t('Combine both')}</strong><div class="sub">${t('Everything from both devices is kept; from now on changes are merged automatically.')}</div></div></button>
      <button class="list-row tr-choice" data-v="folder">${icon('download')}<div class="grow"><strong>${t('Use the folder’s data')}</strong><div class="sub">${t('This device gets the other device’s data (its own is kept in the version history).')}</div></div></button>
      <button class="list-row tr-choice" data-v="mine">${icon('upload')}<div class="grow"><strong>${t('Use this device’s data')}</strong><div class="sub">${t('The folder gets this device’s data; the other device takes it over.')}</div></div></button></div>`,
      foot: `<span class="spacer"></span><button class="btn" data-close>${t('Later')}</button>`,
      onClose: () => {
        if (!done) res(null);
      },
    });
    $$('[data-v]', md.root).forEach(
      b =>
        (b.onclick = () => {
          done = true;
          md.close('ok');
          res(b.dataset.v);
        }),
    );
  });
}

const syncedBefore = () => !!(folderSeen.get() || syncHash.get());

/* Look at the folder: another device's changes are merged in. Returns
   false (nothing new) · 'merged' (this device changed; write the folder) · 'busy' (a dialog is open, try later) ·
   'password' (the folder is protected and this device does not know the password yet) · true (waiting for the teacher) */
let folderQuiet = null; // { meta, gen }: compared, nothing new — true until the folder or the data here change

async function checkFolderNewer({ auto = false } = {}) {
  if (!backupDir) return false;
  if (folderHold) return true;
  if (auto && (modalStack.length || typingNow())) return 'busy';
  let merged = false;
  if (syncedBefore()) merged = (await mergeConflictCopies()) > 0;
  const m = await readFolderMeta(backupDir);
  if (!m) return merged ? 'merged' : false;
  if (!merged && folderQuiet?.meta === m && folderQuiet.gen === changeGen) return false;
  const gen = changeGen;
  const r = await compareWithFolder(m, merged, auto);
  folderQuiet = r === false ? { meta: m, gen } : null;
  return r;
}

async function compareWithFolder(m, merged, auto) {
  const here = stateHash();
  if (m.hash && m.hash === here) {
    syncHash.set(here);
    folderSeen.set(here);
    return merged ? 'merged' : false;
  }
  if (!m.device || m.device === deviceId()) return merged ? 'merged' : false; // our own copy: this device writes next
  if (m.hash && m.hash === folderSeen.get()) return merged ? 'merged' : false; // already merged in
  /* first contact */
  if (!syncedBefore()) {
    if (freshData()) {
      const r = await restoreFromDir(backupDir, { latest: true, silent: true, auto });
      if (r === 'ok') {
        syncAt.set(Date.now());
        toast(t('This device now has the data from the sync folder.'));
        return true;
      }
      return r === 'busy' ? 'busy' : r === 'password' ? 'password' : false;
    }
    const copy0 = await readFolderCopy(backupDir, m.name, { auto: false });
    if (!copy0) return false;
    const choice = await askFirstSync(m, syncOverlap(S, normalize(JSON.parse(JSON.stringify(copy0.d.state)))));
    if (!choice) {
      folderHold = { when: m.changed || new Date(m.when).toISOString(), device: m.device, first: true };
      updateSafetyDot();
      return true;
    }
    if (choice === 'mine') {
      folderSeen.set(m.hash || 'mine');
      syncAt.set(Date.now());
      return 'merged';
    }
    if (choice === 'folder') {
      const r = await restoreFromDir(backupDir, { latest: true, silent: true });
      if (r === 'ok') syncAt.set(Date.now());
      return true;
    }
    const r = await applyRemote(copy0.d, { fromDir: backupDir, key: copy0.key, preferRemote: (m.changed || '') > lastLocalChange() });
    if (copy0.key && S.settings.crypt?.salt && S.settings.crypt.salt === copy0.d.state?.settings?.crypt?.salt) {
      cryptKey = copy0.key;
      await store.put('kv', 'cryptKey', copy0.key);
    }
    folderSeen.set(m.hash);
    toast(syncSummary(r.stats, t('your other device')), { ms: 7000 });
    return 'merged';
  }
  const copy = await readFolderCopy(backupDir, m.name, { auto: true });
  if (copy === 'password') {
    folderHold = { when: m.changed || new Date(m.when).toISOString(), device: m.device, password: true };
    updateSafetyDot();
    toast(t('The sync folder is protected with a backup password. Enter it once to keep syncing.'), {
      action: t('Enter password'),
      ms: 20000,
      onAction: () => A.loadNewerFromFolder(),
    });
    return 'password';
  }
  if (!copy) return merged ? 'merged' : false;
  const r = await applyRemote(copy.d, { fromDir: backupDir, key: copy.key, preferRemote: (m.changed || '') > lastLocalChange() });
  folderSeen.set(m.hash);
  if (r.changed && r.stats.changesHere) toast(syncSummary(r.stats, t('your other device')), { ms: r.stats.both.length ? 9000 : 4000 });
  if (!r.stats.changesThere && !merged) {
    syncHash.set(stateHash());
    return r.changed ? 'loaded' : false;
  }
  return 'merged';
}

/* the other device's changes arrive while the planner is open (Syncthing, OneDrive…): look every 20 s */
let folderWatch = null;

function startFolderWatch() {
  if (folderWatch) return;
  folderWatch = setInterval(() => {
    if (backupDir && !folderHold && document.visibilityState === 'visible' && !modalStack.length && !folderWriting)
      checkFolderNewer({ auto: true })
        .then(r => {
          if (r && r !== 'busy') rerender();
          if (r === 'merged') scheduleFolderBackup();
        })
        .catch(() => {});
  }, 20000);
}

/* the planner was waiting: password needed, or the first-contact question was postponed */
A.loadNewerFromFolder = async () => {
  if (!backupDir) return;
  const h = folderHold;
  folderHold = null;
  if (h?.password) {
    const m = await readFolderMeta(backupDir);
    const copy = m && (await readFolderCopy(backupDir, m.name, { auto: false }));
    if (!copy) {
      folderHold = h;
      updateSafetyDot();
      return;
    }
    if (!syncedBefore() && freshData()) {
      await restoreFromDir(backupDir, { latest: true, silent: true });
    } else {
      const r = await applyRemote(copy.d, { fromDir: backupDir, key: copy.key, preferRemote: true });
      toast(syncSummary(r.stats, t('your other device')), { ms: 6000 });
    }
    if (copy.key && S.settings.crypt?.salt && S.settings.crypt.salt === copy.d.state?.settings?.crypt?.salt) {
      cryptKey = copy.key;
      await store.put('kv', 'cryptKey', copy.key);
      await cryptSelfCheck();
    }
    folderSeen.set(m.hash || '');
    syncAt.set(Date.now());
    scheduleFolderBackup();
    rerender();
    return;
  }
  const r = await checkFolderNewer();
  if (r === 'merged') await writeFolderBackup();
  rerender();
};

A.keepThisComputer = async () => {
  if (
    !(await confirmBox(
      t('Keep the data of this computer and overwrite the newer copy in the backup folder? The other copy stays in the folder history.'),
      { ok: t('Keep this computer'), danger: true },
    ))
  )
    return;
  folderHold = null;
  await writeFolderBackup({ force: true });
  rerender();
};
