/* Start */
async function boot() {
  await store.open();
  let st;
  try {
    if (store.db) tabSeen = (await store.get('kv', 'stateBy')) || '';
    st = await store.get('kv', 'state');
  } catch (e) {
    return bootRescue(e, null);
  }
  if (!st) {
    const raw = localStorage.getItem('lessonflow');
    if (raw) {
      try {
        st = await migrateV6(JSON.parse(raw));
        flags.migrated = true;
      } catch (e) {
        console.error('migration failed', e);
      }
    }
  }
  try {
    S = normalize(st || freshState());
    syncReindex();
    applyTheme();
  } catch (e) {
    return bootRescue(e, st);
  }
  fitWindow();
  document.body.innerHTML = shellHtml();
  route = parseHash();
  markEntry();
  renderPage(true);
  if (!st || flags.migrated) persistNow();
  if (flags.migrated) toast(t('Your data from the previous version was imported.'), { ms: 6000 });
  if (store.unavailable)
    toast(
      t(
        'This browser does not let the planner store its data (private window?). Changes are kept only until you close it — export a backup.',
      ),
      { ms: 30000 },
    );
  if (navigator.storage?.persist)
    navigator.storage
      .persist()
      .catch(() => {})
      .finally(() => refreshStorageInfo().then(updateSafetyDot));
  await loadCryptKey();
  await cryptSelfCheck();
  appBoot();
  P.version().then(v => {
    const el = document.querySelector('[data-appver]');
    if (el) el.textContent = v;
  });
  await restoreBackupDir();
  setupTabSync();
  maybeSnapshot().catch(() => {});
  await restoreLinkedHandle();
  setTimeout(gcBlobs, 4000);
  window.addEventListener('scroll', () => $('#topbar')?.classList.toggle('scrolled', scrollY > 4), { passive: true });
  /* clock: every minute (and when the laptop wakes up) — new day → every page and count is refreshed, calendars resync */
  let lastDay = todayISO(),
    lastMin = -1;
  const busy = () =>
    modalStack.length ||
    openMenuEl ||
    TOUCH.dragging ||
    document.body.classList.contains('cal-dragging') ||
    document.body.classList.contains('dnd-on') ||
    ['input', 'textarea', 'select'].includes((document.activeElement?.tagName || '').toLowerCase());
  const clockTick = () => {
    const d = todayISO(),
      m = nowMins();
    if (d !== lastDay) {
      if (calCursor === lastDay) calCursor = d;
      if (ttCursor && ttCursor <= lastDay) {
        ttCursor = '';
        ttDay = '';
      }
      weekCursor = null;
      lastDay = d;
      if (!busy()) rerender();
      calPoll();
    } else if (m !== lastMin && ['today', 'calendar', 'week'].includes(route.page) && !busy()) rerender();
    lastMin = m;
  };
  setInterval(() => {
    lessonEndPrompt();
    clockTick();
  }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') clockTick();
  });
  remindBoot();
  setTimeout(() => {
    lessonEndPrompt();
    draftReminder();
    if (backupDirPending)
      toast(t('Backup folder “{n}” is paused — one click to continue.', { n: backupDirPending.name }), {
        action: t('Reconnect'),
        onAction: () => A.reconnectBackupDir(),
        ms: 12000,
      });
    else if (cryptLocked())
      toast(t('Backups waiting for your password'), { action: t('Enter password'), onAction: () => A.unlockBackups(), ms: 12000 });
    else setTimeout(backupNag, 1500);
  }, 2500);
  if (deviceOffsetMins())
    setTimeout(
      () =>
        toast(
          t('This device is set to {z} ({o} from school time). The planner still uses {s}.', {
            z: deviceTZ() || '?',
            o: (deviceOffsetMins() > 0 ? '+' : '−') + hm(Math.abs(deviceOffsetMins())),
            s: schoolTZ(),
          }),
          { ms: 9000 },
        ),
      4500,
    );
  if (!S.settings.onboarded && !S.timetable.length && !S.students.length) setTimeout(openWelcome, 400);
}

/* everything the drawn page depends on: phone or computer, and the row height of the calendar pages */
const roomKey = () =>
  (innerWidth > 820) + (['calendar', 'timetable'].includes(route.page) && innerWidth > 820 ? ':' + rowFill(10, 300, 40, 200) : '');

let lastRoom = '';
window.addEventListener('DOMContentLoaded', boot);

window.addEventListener(
  'resize',
  debounce(async () => {
    if (!S || !$('#view')) return;
    await fitWindow();
    $('#app').classList.toggle('collapsed', narrowSidebar());
    if (innerWidth > 820) renderSidebar();
    else renderBottombar();
    const k = roomKey();
    if (k !== lastRoom) {
      lastRoom = k;
      if (!modalStack.length && !['input', 'textarea', 'select'].includes((document.activeElement?.tagName || '').toLowerCase()))
        rerender();
    } // turned the phone or tablet, or resized the window: calendar and tables change their layout
  }, 150),
);
