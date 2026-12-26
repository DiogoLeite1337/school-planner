/* Settings: how safe the data is, open drafts, help for Syncthing */
/* Summary used by Settings and the save indicator */
function safetyState() {
  const last = S.settings.lastExport ? dayOf(S.settings.lastExport) : '';
  const lf = lastFolderWrite();
  return {
    idb: !!store.db,
    persisted: storageInfo.persisted,
    folder: backupDir ? 'on' : backupDirPending ? 'reconnect' : 'off',
    folderName: (backupDir || backupDirPending)?.name || '',
    lastFolder: lf,
    lastDownload: last,
    downloadOld: !last || daysBetween(last, todayISO()) > 14,
  };
}

function safeEnough() {
  const s = safetyState();
  return s.idb && !folderHold && (s.folder === 'on' || !s.downloadOld) && (!S.settings.crypt || !!cryptKey);
}

function updateSafetyDot() {
  const el = $('#saveState');
  if (!el || !S) return;
  el.classList.toggle('unsafe', !safeEnough());
  el.title = safeEnough()
    ? IS_APP
      ? t('Saved automatically on this device')
      : t('Saved automatically in this browser')
    : IS_APP
      ? t('Saved on this device — but no recent backup. See Settings → Data & backup.')
      : t('Saved in this browser — but no recent backup. See Settings → Data & backup.');
}

/* one settings row: a status (true ok · false problem · null to do) or a plain icon, title, text, buttons */
function setRow(st, title, text, actions = '', ic = null) {
  const badge = ic
    ? `<span class="set-ic">${icon(ic, 'sm')}</span>`
    : `<span class="safety-ic ${st === true ? 'ok' : st === false ? 'bad' : 'warn'}">${icon(st === true ? 'check' : 'alert', 'sm')}</span>`;
  return `<div class="safety-row">${badge}<div class="set-text"><strong>${title}</strong>${text ? `<div class="sub">${text}</div>` : ''}</div>${actions ? `<div class="set-act">${actions}</div>` : ''}</div>`;
}

function dataSafetyCard() {
  const s = safetyState();
  const row = setRow;
  const help = NATIVE_FOLDER
    ? `<button class="btn sm ghost" data-a="syncthingHelp">${icon('info', 'sm')}${t('How to set it up')}</button>`
    : '';
  const folderTitle = IS_ANDROID
    ? t('Sync folder on this phone')
    : IS_APP
      ? t('Sync & backup folder')
      : t('Backup folder on this computer');
  return `<div class="card mb-16"><div class="card-head"><h3>${icon('lock', 'sm')}${t('Data safety')}</h3><span class="sub">${safeEnough() ? `<span class="badge ok">${t('Protected')}</span>` : `<span class="badge warn">${t('Action needed')}</span>`}</span></div><div class="card-body set-list">
    ${
      IS_APP
        ? row(
            s.idb,
            t('Saved automatically on this device'),
            s.idb
              ? t('Every change is stored within a second — also files and notes. Nothing is uploaded.')
              : t('This device cannot store data permanently. Download a backup now.'),
          )
        : row(
            s.idb,
            t('Saved automatically in this browser'),
            s.idb
              ? t(
                  'Every change is stored within a second — also files and notes. Open the planner from the same place in the same browser to see it again.',
                )
              : t('This browser window cannot store data permanently (private window?). Use a normal window, and download a backup now.'),
          )
    }
    ${IS_APP || s.persisted === null || s.persisted ? '' : row(null, t('Protected from automatic cleanup'), t('The browser may clear site data when space runs low.'), `<button class="btn sm" data-a="askPersist">${t('Protect')}</button>`)}
    ${
      canFolder()
        ? row(
            s.folder === 'on' ? !folderError : s.folder === 'reconnect' ? false : null,
            folderTitle,
            s.folder === 'on'
              ? (folderError
                  ? `<strong style="color:var(--danger-text)">${t('The backup folder cannot be written: {e}', { e: esc(folderError) })}</strong> `
                  : '') +
                  t('Copying every change and every file to “{n}”.', { n: esc(s.folderName) }) +
                  (s.lastFolder
                    ? ' ' +
                      t('Last copy {d} {t}.', {
                        d: relDay(dayOf(s.lastFolder)),
                        t: new Date(s.lastFolder).toTimeString().slice(0, 5),
                      })
                    : '')
              : s.folder === 'reconnect'
                ? IS_ANDROID
                  ? t('School Planner needs file access again to use “{n}”.', { n: esc(s.folderName) })
                  : t('The browser needs your OK again to write to “{n}”.', { n: esc(s.folderName) })
                : IS_ANDROID
                  ? t(
                      'Choose the folder that Syncthing shares with your computer (e.g. SchoolPlanner on the phone storage). Changes from both devices are then merged automatically.',
                    )
                  : IS_APP
                    ? t(
                        'Choose a Syncthing or OneDrive folder — every change and every file is copied there, with one copy per day. Use the same folder on your other devices to keep them in sync.',
                      )
                    : t(
                        'Choose a folder (e.g. in OneDrive) — your data and every document are copied there automatically, with one copy per day.',
                      ),
            s.folder === 'on'
              ? `<button class="btn sm" data-a="backupDirNow">${t('Copy now')}</button><button class="btn sm ghost" data-a="unlinkBackupDir">${t('Stop')}</button>${NATIVE_FOLDER ? `<button class="icon-btn sm" data-a="syncthingHelp" aria-label="${t('How to set it up')}" title="${t('How to set it up')}">${icon('info', 'sm')}</button>` : ''}`
              : s.folder === 'reconnect'
                ? `<button class="btn sm primary" data-a="reconnectBackupDir">${t('Reconnect')}</button><button class="btn sm ghost" data-a="linkBackupDir">${t('Other folder')}</button>`
                : `<button class="btn sm primary" data-a="linkBackupDir">${icon('folder', 'sm')}${t('Choose folder')}</button>${help}`,
          )
        : row(
            null,
            t('Backup folder on this computer'),
            t('Available in Chrome and Edge on a computer. On this device, download a backup regularly.'),
          )
    }
    ${
      hasCrypto()
        ? row(
            S.settings.crypt ? (cryptKey ? true : false) : null,
            t('Password protection'),
            S.settings.crypt
              ? cryptKey
                ? t(
                    'Backups (folder and downloads) are encrypted with your password since {d}. Only someone with the password can open them.',
                    { d: fmtDate(dayOf(S.settings.crypt.since) || todayISO()) },
                  )
                : IS_APP
                  ? t('Your backups are protected, but the app needs the password once to keep writing them.')
                  : t('Your backups are protected, but this browser needs the password once to keep writing them.')
              : IS_APP
                ? t(
                    'Recommended: backups contain student names, marks and your calendar links. With a password they are encrypted (AES-256) before they leave this device.',
                  )
                : t(
                    'Recommended: backups contain student names, marks and your calendar links. With a password they are encrypted (AES-256) before they leave this browser.',
                  ),
            S.settings.crypt
              ? cryptKey
                ? `<button class="btn sm" data-a="setBackupPassword">${t('Change')}</button><button class="btn sm ghost" data-a="removeBackupPassword">${t('Remove')}</button>`
                : `<button class="btn sm primary" data-a="unlockBackups">${t('Enter password')}</button>`
              : `<button class="btn sm primary" data-a="setBackupPassword">${icon('lock', 'sm')}${t('Set a password')}</button>`,
          )
        : ''
    }
    ${row(!s.downloadOld ? true : s.folder === 'on' ? null : false, t('Backup file'), (s.lastDownload ? t('Last download {d}.', { d: fmtDate(s.lastDownload) }) : t('No backup downloaded yet.')) + ' ' + t('Everything in one file, with all documents.'), `<button class="btn sm" data-a="exportBackup">${icon('download', 'sm')}${t('Download')}</button>`)}
  </div></div>`;
}

function safetyBannerHtml() {
  if (!store.db)
    return `<div class="callout danger mb-16">${icon('alert', 'sm')}<div class="grow"><strong>${t('This window cannot keep your data')}</strong><div>${t('This browser window cannot store data permanently (private window?). Use a normal window, and download a backup now.')}</div></div><button class="btn sm" data-a="exportBackup">${t('Download')}</button></div>`;
  if (folderHold)
    return `<div class="callout warn mb-16">${icon('folder', 'sm')}<div class="grow"><strong>${t('Newer data from another computer')}</strong><div>${t('The backup folder holds data saved on another computer on {d}. Backups from here are paused until you choose.', { d: fmtDate(dayOf(folderHold.when)) + ' ' + new Date(folderHold.when).toTimeString().slice(0, 5) })}</div></div><button class="btn sm primary" data-a="loadNewerFromFolder">${t('Load it')}</button><button class="btn sm ghost" data-a="keepThisComputer">${t('Keep this computer')}</button></div>`;
  if (cryptLocked())
    return `<div class="callout warn mb-16">${icon('lock', 'sm')}<div class="grow"><strong>${t('Backups waiting for your password')}</strong><div>${IS_APP ? t('Your backups are protected, but the app needs the password once to keep writing them.') : t('Your backups are protected, but this browser needs the password once to keep writing them.')}</div></div><button class="btn sm primary" data-a="unlockBackups">${t('Enter password')}</button></div>`;
  if (backupDirPending)
    return `<div class="callout warn mb-16">${icon('folder', 'sm')}<div class="grow"><strong>${t('Backup folder paused')}</strong><div>${IS_ANDROID ? t('School Planner needs file access again to use “{n}”.', { n: esc(backupDirPending.name) }) : t('The browser needs your OK again to write to “{n}”.', { n: esc(backupDirPending.name) })}</div></div><button class="btn sm primary" data-a="reconnectBackupDir">${t('Reconnect')}</button></div>`;
  return '';
}

/* Unsaved drafts from an earlier visit */
function openDraft(key, d) {
  const [kind, ...rest] = key.split(':');
  const id = rest.join(':');
  const real = id === 'new' ? null : id;
  const map = {
    note: openNoteForm,
    task: openTaskForm,
    exam: openExamForm,
    assign: openAssignmentForm,
    training: openTrainingForm,
    obs: openObservationForm,
    dossier: openDossierForm,
  };
  if (kind === 'lesson') return openLessonEditor(real && findOccurrence(real) ? real : null, d.preset || {});
  if (kind === 'close') {
    const l = S.lessons.find(x => x.id === id);
    return l ? closeLessonForm(l) : setDraft(key, null);
  }
  map[kind] ? map[kind](real) : setDraft(key, null);
}

function draftReminder() {
  const all = getDrafts();
  const now = Date.now();
  Object.entries(all).forEach(([k, d]) => {
    if (!d?.at || now - new Date(d.at).getTime() > 21 * 864e5) setDraft(k, null);
  });
  const list = Object.entries(getDrafts());
  if (!list.length) return;
  const [k, d] = list.sort((a, b) => b[1].at.localeCompare(a[1].at))[0];
  toast(t('Unsaved changes found: {x}', { x: d.title || '' }), { action: t('Open'), ms: 15000, onAction: () => openDraft(k, d) });
}

/* ---------- How to sync phone and computers with Syncthing (shown from Settings) ---------- */
A.syncthingHelp = () => {
  const step = (n, html) => `<div class="tr-step"><b>${n}</b><span>${html}</span></div>`;
  modal({
    title: t('Sync with Syncthing'),
    size: 'md',
    body: `<div class="stack" style="gap:10px">
    <p class="muted" style="margin:0;font-size:13px">${t('Syncthing copies one folder between your devices over your own network — no cloud. School Planner writes its data into that folder and merges what the other devices wrote.')}</p>
    <strong>${t('On the computer')}</strong>
    ${step(1, t('Install Syncthing (CachyOS / Arch: <code>sudo pacman -S syncthing</code>, then <code>systemctl --user enable --now syncthing</code>) and open <code>http://127.0.0.1:8384</code>.'))}
    ${step(2, t('Add a folder, e.g. <code>~/SchoolPlanner</code> (empty). In School Planner: Settings → Data & backup → Choose folder → this folder.'))}
    <strong>${t('On the phone')}</strong>
    ${step(3, t('Install <b>Syncthing-Fork</b> (F-Droid or Google Play — the old “Syncthing” app is discontinued). Connect it with the computer (scan the computer’s device ID: Actions → Show ID).'))}
    ${step(4, t('Accept the shared folder on the phone and give it a folder on the phone storage, e.g. <code>SchoolPlanner</code>. Wait until it says “Up to date”.'))}
    ${step(5, t('In School Planner on the phone: Settings → Data & backup → Choose folder → pick the same <code>SchoolPlanner</code> folder and allow file access.'))}
    <div class="callout info">${icon('info', 'sm')}<div>${t('From then on every change is written to the folder within seconds and the other device merges it the next time it looks (every 20 s, and when you open the app). If both devices changed the same item, the newer version wins and the other one stays in the version history.')}</div></div>
    <div class="faint" style="font-size:12px">${t('Phone not syncing? In Syncthing-Fork check the run conditions (e.g. “only while charging” or “only on Wi-Fi”) and that battery optimisation is off for Syncthing-Fork.')}</div>
  </div>`,
    foot: `<span class="spacer"></span><button class="btn primary" data-close>${t('OK')}</button>`,
  });
};
