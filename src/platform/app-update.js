/* New versions: installed on computers, downloaded on Android */
async function appCheckUpdate({ quiet = false } = {}) {
  if (IS_ANDROID) return androidCheckUpdate({ quiet });
  if (!IS_APP_DESKTOP || !TAURI.updater) {
    if (!quiet) toast(t('Updates are installed with the app on this device.'));
    return;
  }
  try {
    const u = await TAURI.updater.check();
    try {
      localStorage.setItem('sp-update-check', todayISO());
    } catch {}
    if (!u) {
      appUpdateReady = null;
      if (!quiet) toast(t('School Planner is up to date ({v}).', { v: await P.version() }));
      return;
    }
    const go = async () => {
      toast(t('Downloading version {v}…', { v: u.version }), { ms: 120000, id: 'update' });
      try {
        await u.downloadAndInstall();
        await TAURI.process.relaunch();
      } catch (e) {
        toast(t('Could not install the update: {e}', { e: String(e?.message || e) }), { ms: 12000, id: 'update' });
      }
    };
    const fresh = appUpdateReady?.version !== u.version;
    appUpdateReady = { version: u.version, notes: u.body || '', install: go };
    if (fresh) rerender();
    if (quiet) {
      // stays until clicked or closed, plus a system notification the first time this version is seen
      toast(t('Version {v} of School Planner is ready.', { v: u.version }), {
        action: t('Install and restart'),
        ms: 10 * 60 * 1000,
        onAction: go,
        id: 'update',
      });
      let seen = '';
      try {
        seen = localStorage.getItem('sp-update-notified') || '';
      } catch {}
      if (seen !== u.version) {
        try {
          localStorage.setItem('sp-update-notified', u.version);
        } catch {}
        if (await P.notifyAllowed(false))
          P.notify(t('Update School Planner'), t('Version {v} of School Planner is ready.', { v: u.version }));
      }
    } else if (
      await confirmBox(`${t('Version {v} is available.', { v: u.version })}${u.body ? '\n\n' + u.body.slice(0, 600) : ''}`, {
        title: t('Update School Planner'),
        ok: t('Install and restart'),
        danger: false,
      })
    )
      await go();
  } catch (e) {
    if (!quiet) toast(t('Could not check for updates: {e}', { e: String(e?.message || e) }));
  }
}

let appUpdateReady = null;
A.appUpdate = () => appCheckUpdate();
A.appInstallUpdate = () => (appUpdateReady ? appUpdateReady.install() : appCheckUpdate());

/* ---------- Android: the app cannot replace itself, so it looks for a newer release and downloads the APK ---------- */
const RELEASE_BASE = 'https://github.com/DiogoLeite1337/school-planner/releases/latest/download/';

const verNum = v =>
  String(v || '')
    .split('.')
    .map(n => parseInt(n, 10) || 0)
    .reduce((a, n, i) => a + n * [1e6, 1e3, 1][i], 0);

async function androidCheckUpdate({ quiet = false } = {}) {
  try {
    const latest = JSON.parse(await P.fetchText(RELEASE_BASE + 'latest.json'));
    try {
      localStorage.setItem('sp-update-check', todayISO());
    } catch {}
    const v = String(latest.version || '').replace(/^v/, ''),
      mine = await P.version();
    if (!v || verNum(v) <= verNum(mine)) {
      appUpdateReady = null;
      if (!quiet) toast(t('School Planner is up to date ({v}).', { v: mine }));
      return;
    }
    const url = `${RELEASE_BASE}School.Planner_${v}_android.apk`;
    const go = () => {
      P.openUrl(url);
      toast(t('The download starts in the browser. Open the file when it is done and tap “Update” — your data stays.'), {
        ms: 12000,
        id: 'update',
      });
    };
    const fresh = appUpdateReady?.version !== v;
    appUpdateReady = { version: v, notes: latest.notes || '', install: go };
    if (fresh) rerender();
    if (quiet)
      toast(t('Version {v} of School Planner is ready.', { v }), { action: t('Download'), ms: 5 * 60 * 1000, onAction: go, id: 'update' });
    else if (
      await confirmBox(`${t('Version {v} is available.', { v })}${latest.notes ? '\n\n' + String(latest.notes).slice(0, 600) : ''}`, {
        title: t('Update School Planner'),
        ok: t('Download'),
        danger: false,
      })
    )
      go();
  } catch (e) {
    if (!quiet) toast(t('Could not check for updates: {e}', { e: String(e?.message || e) }));
  }
}

function appBoot() {
  if (IS_ANDROID) {
    // once a day, a little after the start (phones are often offline: quiet)
    let last = '';
    try {
      last = localStorage.getItem('sp-update-check') || '';
    } catch {}
    if (last !== todayISO()) setTimeout(() => androidCheckUpdate({ quiet: true }), 10000);
    return;
  }
  if (!IS_APP_DESKTOP) return;
  // every start (after 8 s) and every 4 hours while the app stays open
  setTimeout(() => appCheckUpdate({ quiet: true }), 8000);
  setInterval(() => appCheckUpdate({ quiet: true }), 4 * 3600 * 1000);
}
