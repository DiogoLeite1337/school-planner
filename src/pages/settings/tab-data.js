/* Settings · Data & backup */
SETTINGS.data = {
  html() {
    const s = S.settings;
    const total = sum(S.files.map(f => f.size || 0));
    return `${dataSafetyCard()}${devicesCard()}<div class="grid c2">
    <div><div class="card mb-16"><div class="card-head"><h3>${t('Restore & other backups')}</h3></div><div class="card-body stack">
      <label class="btn">${icon('upload', 'sm')}${t('Restore from backup…')}<input type="file" accept=".json,.spenc,application/json" hidden data-c="importBackup"></label>
      ${canFolder() ? `<button class="btn" data-a="restoreFromFolder">${icon('folder', 'sm')}${t('Restore from backup folder…')}</button>` : ''}
      <button class="btn" data-a="exportBackupLight">${icon('download', 'sm')}${t('Download backup without files (small)')}</button>
      <div class="hint">${t('Your current data is saved as a version first, so a restore can be undone.')}</div>
      ${
        linkedHandle || s._linkedName
          ? `<hr class="sep">
      <div class="field"><label>${t('Auto-save to a file on this computer')}</label>${'showSaveFilePicker' in window ? `<div class="row wrap"><button class="btn" data-a="linkFile">${icon('link', 'sm')}${linkedHandle ? t('Linked: {n}', { n: esc(linkedHandle.name) }) : s._linkedName ? t('Re-link {n}', { n: esc(s._linkedName) }) : t('Choose file…')}</button>${linkedHandle ? `<button class="btn ghost" data-a="unlinkFile">${t('Stop')}</button>` : ''}</div><div class="hint">${t('Chrome / Edge: keeps a .json copy (without uploaded files) updated while you work — e.g. in your OneDrive folder.')}</div>` : `<div class="hint">${t('Available in Chrome and Edge on a computer.')}</div>`}</div>`
          : ''
      }
    </div></div>
    <div class="card mb-16"><div class="card-head"><h3>${t('Version history')}</h3><button class="btn sm" data-a="snapNow">${icon('save', 'sm')}${t('Save a version now')}</button></div><div class="list" data-snaps><div class="empty sm">${t('Loading…')}</div></div></div></div>
    <div><div class="card mb-16"><div class="card-head"><h3>${t('Storage')}</h3><button class="btn sm" data-a="checkFiles">${t('Check files')}</button></div><div class="card-body stack" id="storageInfo">
      <div class="row between"><span class="muted">${t('Uploaded files')}</span><strong>${S.files.length} · ${formatBytes(total)}</strong></div>
      <div class="row between"><span class="muted">${t('Lessons / tests / students')}</span><strong>${S.lessons.length} / ${S.exams.length} / ${S.students.length}</strong></div>
      ${store.db ? '' : `<div class="row between"><span class="muted">${t('Storage engine')}</span><strong>localStorage (${t('limited')})</strong></div>`}
      <div class="row between" data-quota><span class="muted">${IS_APP ? t('Space used') : t('Browser quota')}</span><strong>…</strong></div>
    </div></div>
    <div class="card mb-16"><div class="card-head"><h3>${t('Calendar sync')}</h3></div><div class="card-body stack">
      <button class="btn" data-a="importCal">${icon('upload', 'sm')}${t('Import calendar (.ics / .csv)')}</button>
      <button class="btn" data-a="exportCal">${icon('download', 'sm')}${t('Export to phone calendar (.ics)')}</button>
    </div></div>
    <div class="card"><div class="card-head"><h3 style="color:var(--danger-text)">${t('Danger zone')}</h3></div><div class="card-body stack"><button class="btn danger" data-a="resetAll">${icon('trash', 'sm')}${IS_APP ? t('Delete all data on this device') : t('Delete all data in this browser')}</button></div></div></div></div>
    ${IS_APP ? '' : `<p class="faint mt-16" style="font-size:12px">${APP_NAME} v${APP_VERSION}</p>`}`;
  },
  after(root) {
    store
      .get('kv', 'snapIndex')
      .then(idx => {
        const box = $('[data-snaps]', root);
        if (!box) return;
        idx = idx || [];
        box.innerHTML = idx.length
          ? idx
              .map(
                x =>
                  `<div class="list-row"><div class="grow"><div class="title">${fmtDate(dayOf(x.at), { weekday: 'short', day: 'numeric', month: 'short' })} ${clockOf(x.at)} <span class="badge">${esc(x.label === 'auto' ? t('daily') : x.label)}</span></div><div class="sub">${t('{l} lessons · {s} students · {e} tests', { l: x.lessons ?? '?', s: x.students ?? '?', e: x.exams ?? '?' })} · ${formatBytes(x.size || 0)}</div></div><button class="btn sm" data-a="snapRestore" data-k="${esc(x.key)}">${t('Restore')}</button></div>`,
              )
              .join('')
          : `<div class="empty sm">${t('The first version is saved automatically today.')}</div>`;
      })
      .catch(() => {});
    if (navigator.storage?.estimate)
      navigator.storage.estimate().then(e => {
        const q = $('[data-quota] strong', root);
        if (q) q.textContent = `${formatBytes(e.usage || 0)} / ${formatBytes(e.quota || 0)}`;
      });
  },
};

A.snapNow = async () => {
  await maybeSnapshot(t('manual'));
  toast(t('Version saved'));
  rerender();
};

A.snapRestore = async el => {
  if (
    !(await confirmBox(t('Restore this version? Your current data is saved as a version first, so you can go back.'), {
      title: t('Restore version'),
      ok: t('Restore'),
      danger: false,
    }))
  )
    return;
  await restoreSnapshot(el.dataset.k);
};

A.exportBackupLight = () => exportBackup(false);

C.importBackup = el => {
  const f = el.files[0];
  el.value = '';
  if (f) importBackupFile(f);
};

A.importCal = importCalendarPicker;

A.exportCal = exportIcsDialog;

A.linkFile = async () => {
  try {
    let h = null;
    const stored = await store.get('kv', 'backupHandle').catch(() => null);
    if (stored && (await stored.requestPermission({ mode: 'readwrite' })) === 'granted') h = stored;
    else
      h = await window.showSaveFilePicker({
        suggestedName: 'planner-autosave.json',
        types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }],
      });
    linkedHandle = h;
    await store.put('kv', 'backupHandle', h);
    delete S.settings._linkedName;
    scheduleLinkedBackup();
    commit();
    toast(t('Auto-save file linked'));
  } catch (e) {
    if (e.name !== 'AbortError') toast(t('Could not link the file'));
  }
};

A.unlinkFile = async () => {
  linkedHandle = null;
  await store.del('kv', 'backupHandle');
  delete S.settings._linkedName;
  commit();
};

A.resetAll = async () => {
  if (
    !(await confirmBox(t('This deletes every class, lesson, mark and file stored in this browser. Download a backup first!'), {
      title: t('Delete all data?'),
      ok: t('Delete everything'),
    }))
  )
    return;
  const txt = await promptBox(t('Type DELETE to confirm'), '');
  if (txt !== 'DELETE') return;
  for (const k of await store.keys('files')) await store.del('files', k);
  /* the sync folder is disconnected too: an emptied planner must never be copied over the other devices' data */
  await store.del('kv', 'backupDir').catch(() => {});
  await store.del('kv', 'backupDirPath').catch(() => {});
  backupDir = null;
  backupDirPending = null;
  ['sp-sync-hash', 'sp-sync-folder', 'sp-sync-at'].forEach(k => {
    try {
      localStorage.removeItem(k);
    } catch {}
  });
  S = normalize(freshState());
  syncReindex();
  await persistNow();
  location.hash = '#/today';
  location.reload();
};
