/* Going back to a copy of the folder; checking the documents */
/* Restore everything from a backup folder — the latest copy or any day of the history, plain or encrypted */
async function restoreFromDir(dir, opts = {}) {
  if (opts.silent && modalStack.length) return 'busy';
  const cands = [];
  for (const n of ['planner-data.spenc', 'planner-data.json']) {
    try {
      const f = await (await dir.getFileHandle(n)).getFile();
      cands.push({ label: t('Latest copy'), when: f.lastModified, h: await dir.getFileHandle(n), name: n });
    } catch {}
  }
  try {
    const hist = await dir.getDirectoryHandle('history');
    for await (const [n, h] of hist.entries()) {
      const m = n.match(/^planner-data-(\d{4}-\d\d-\d\d)(?:-(\w+))?\.(json|spenc)$/);
      if (m)
        cands.push({
          label: fmtLong(m[1]) + (m[2] && m[2] !== deviceId() ? ' · ' + t('other computer') : ''),
          date: m[1] + (m[2] || ''),
          h,
          name: n,
        });
    }
  } catch {}
  if (!cands.length) return toast(t('No planner-data in this folder'));
  const latest = cands.filter(c => !c.date).sort((a, b) => b.when - a.when)[0];
  const days = cands.filter(c => c.date).sort((a, b) => b.date.localeCompare(a.date));
  const list = [...(latest ? [latest] : []), ...days];
  const pick =
    opts.latest && latest
      ? latest
      : await new Promise(res => {
          let done = false;
          const m = modal({
            title: t('Restore from backup folder'),
            sub: esc(dir.name),
            size: 'sm',
            body: `<p class="muted" style="font-size:13px">${t('Choose which copy to restore. Your current data is kept in the version history first.')}</p><div class="list">${list.map((c, i) => `<button class="list-row" data-i="${i}">${icon(c.name.endsWith('.spenc') ? 'lock' : 'database', 'sm')}<span class="grow">${esc(c.label)}${!c.date && c.when ? ` · ${new Date(c.when).toTimeString().slice(0, 5)}` : ''}</span>${c.name.endsWith('.spenc') ? `<span class="badge">${t('encrypted')}</span>` : ''}</button>`).join('')}</div>`,
            onClose: () => {
              if (!done) res(null);
            },
          });
          $$('[data-i]', m.root).forEach(
            b =>
              (b.onclick = () => {
                done = true;
                m.close('ok');
                res(list[+b.dataset.i]);
              }),
          );
        });
  if (!pick) return;
  let text = await (await pick.h.getFile()).text(),
    key = null;
  try {
    const d0 = JSON.parse(text);
    if (isEncrypted(d0)) {
      if (opts.auto && !(cryptKey && S.settings.crypt?.salt === d0.kdf.salt)) {
        folderHold = { when: d0.changed || d0.created || new Date().toISOString(), device: d0.device || '', password: true };
        updateSafetyDot();
        return 'password';
      }
      const r = await decryptContainer(d0, { title: t('Backup password') });
      if (!r) return;
      text = r.text;
      key = r.key;
    }
  } catch {
    return toast(t('This is not a valid backup file'));
  }
  const d = JSON.parse(text);
  if (!d || d.app !== 'ifen-planner' || !d.state) return toast(t('This is not a valid backup file'));
  const next = normalize(d.state);
  let fd = null;
  try {
    fd = await dir.getDirectoryHandle('files');
  } catch {}
  const blobs = new Map();
  if (fd)
    for await (const [name, h] of fd.entries()) {
      const id = name.split('__')[0];
      if (next.files.some(f => f.id === id) && (!name.endsWith('.enc') || key)) blobs.set(id, h);
    }
  const back = !opts.silent && syncedBefore() && !freshData(); // an older copy on a device that syncs
  if (
    !opts.silent &&
    !(await confirmBox(
      t('Replace all current data with the backup from {d} ({n} files)? Your current data is kept in the version history.', {
        d: fmtDate(dayOf(d.exported)),
        n: blobs.size,
      }) + (back ? ' ' + t('Your other devices take it over too.') : ''),
      { title: t('Restore from backup folder'), ok: t('Replace data'), danger: true },
    ))
  )
    return;
  await maybeSnapshot(t('before import'));
  for (const [id, h] of blobs) {
    const f = await h.getFile();
    const meta = next.files.find(x => x.id === id);
    await store.put('files', id, h.name.endsWith('.enc') ? await decryptBlob(f, key, meta?.type || '') : f);
  }
  folderHold = null;
  if (back) goBackTo(next);
  else {
    try {
      localStorage.setItem('sp-last-change', d.changed || d.exported || new Date().toISOString());
    } catch {}
    S = next;
    syncReindex();
  }
  if (key && S.settings.crypt && !cryptOn()) {
    cryptKey = key;
    await store.put('kv', 'cryptKey', key);
  }
  await cryptSelfCheck();
  applyTheme();
  if (!back) {
    syncHash.set(stateHash());
    if (!pick.date) folderSeen.set(d.hash || '');
  }
  commit();
  if (!opts.silent) toast(t('Backup restored'));
  if (cryptLocked()) A.unlockBackups();
  return 'ok';
}

A.restoreFromFolder = async () => {
  if (!canFolder()) return toast(t('Available in Chrome and Edge on a computer.'));
  let dir;
  try {
    dir = P.nativeFolder()
      ? await P.pickFolder(t('Restore from backup folder'))
      : await window.showDirectoryPicker({ id: 'ifen-planner-backup', mode: 'read' });
  } catch {
    return;
  }
  if (!dir) return;
  try {
    await restoreFromDir(dir);
  } catch (e) {
    console.error(e);
    toast(t('Could not restore: {e}', { e: errMsg(e) }));
  }
};

/* Check that every file still has its content; recover from the folder if possible */
A.checkFiles = async () => {
  const missing = [];
  for (const f of S.files) {
    const b = await store.get('files', f.id).catch(() => null);
    if (!b) missing.push(f);
  }
  let recovered = 0;
  if (missing.length && backupDir) {
    try {
      const fd = await backupDir.getDirectoryHandle('files');
      for (const f of missing.slice()) {
        try {
          const b = await readFolderBlob(fd, f, cryptKey);
          if (!b) continue;
          await store.put('files', f.id, b);
          missing.splice(missing.indexOf(f), 1);
          recovered++;
        } catch {}
      }
    } catch {}
  }
  if (!missing.length)
    return toast(
      recovered
        ? t('{n} files recovered from the backup folder. All files are complete.', { n: recovered })
        : t('All {n} files are complete.', { n: S.files.length }),
      { ms: 5000 },
    );
  const m = modal({
    title: t('Files without content'),
    size: 'sm',
    body: `<p class="muted">${t('These files are listed but their content is no longer in this browser. Restore a backup to get them back, or remove the entries.')}</p><div class="list">${missing.map(f => `<div class="list-row">${icon('file', 'sm')}<span class="grow ellipsis">${esc(f.name)}</span></div>`).join('')}</div>`,
    foot: `<span class="spacer"></span><button class="btn" data-close>${t('Close')}</button><button class="btn danger" data-rm>${t('Remove entries')}</button>`,
  });
  $('[data-rm]', m.root).onclick = () => {
    m.close();
    withUndo(t('{n} entries removed', { n: missing.length }), () => {
      const ids = new Set(missing.map(f => f.id));
      S.files = S.files.filter(f => !ids.has(f.id));
    });
  };
};
