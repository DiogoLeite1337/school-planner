/* P: what differs between browser, computer app and Android.

   Platform layer — the one place that knows whether the planner runs in a browser or in the
   School Planner app (Tauri: Windows, Linux, Android). Everything else calls P.*.
   Browser: same behaviour as before. App: native files, dialogs, calendar fetching without CORS,
   print views in the system browser, notifications, a sync folder without permission prompts, updates. */
const TAURI = window.__TAURI__ || null;
const IS_APP = !!TAURI?.core;
const IS_ANDROID = IS_APP && /Android/i.test(navigator.userAgent);
const IS_APP_DESKTOP = IS_APP && !IS_ANDROID;

/* phones and tablets without a mouse: no keyboard shortcuts, no “Ctrl …” hints */
const TOUCH_ONLY = IS_ANDROID || (typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches);

document.documentElement.classList.toggle('touch-only', TOUCH_ONLY);
document.documentElement.classList.toggle('is-android', IS_ANDROID);
const tinvoke = (cmd, args) => TAURI.core.invoke(cmd, args);

/* Android: window.SPAndroid (MainActivity.kt) — storage permission and the system folder picker */
const AND_BRIDGE = IS_ANDROID && !!window.SPAndroid?.pickFolder;

const NATIVE_FOLDER = IS_APP_DESKTOP || AND_BRIDGE;

/* Android draws the page behind the status bar, the camera hole and the navigation bar; their sizes arrive here (screen pixels)
   and become --inset-t/r/b/l, from which styles.css makes --safe-t/r/b/l */
function setInsets(o) {
  const d = window.devicePixelRatio || 1;
  for (const [k, v] of [
    ['t', o.top],
    ['r', o.right],
    ['b', o.bottom],
    ['l', o.left],
  ])
    document.documentElement.style.setProperty('--inset-' + k, Math.round(((+v || 0) / d) * 10) / 10 + 'px');
}

function readInsets() {
  try {
    if (window.SPAndroid?.insets) setInsets(JSON.parse(window.SPAndroid.insets()));
  } catch {}
}

window.__spInsets = setInsets;
readInsets();

if (IS_ANDROID) {
  window.addEventListener('resize', readInsets);
  document.addEventListener('visibilitychange', readInsets);
}

/* size of one edge in layout pixels (for menus placed by script) */
const safeEdge = k => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--inset-' + k)) || 0;

function blobToB64(blob) {
  return blob.arrayBuffer().then(b => bytesToB64(new Uint8Array(b)));
}

const P = {
  app: IS_APP,
  android: IS_ANDROID,
  /* calendars (WebUntis, MyIFEN): in the app straight from the server — no browser block */
  async fetchText(url) {
    url = String(url)
      .trim()
      .replace(/^webcal:/i, 'https:');
    if (IS_APP) return await tinvoke('fetch_text', { url });
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  },
  /* save a file: browser download, or the system “Save as” dialog in the app */
  async saveBlob(blob, name) {
    if (!IS_APP) return false;
    const ext = (name.match(/\.([a-z0-9]+)$/i) || [])[1];
    const path = await TAURI.dialog.save({
      defaultPath: name,
      filters: ext ? [{ name: ext.toUpperCase(), extensions: [ext] }] : undefined,
    });
    if (!path) return true; // cancelled
    await TAURI.fs.writeFile(path, new Uint8Array(await blob.arrayBuffer()));
    const short = String(path).split(/[\\/]/).pop();
    if (IS_APP_DESKTOP)
      toast(t('Saved: {n}', { n: short }), {
        action: t('Show in folder'),
        onAction: () => tinvoke('show_in_folder', { path: String(path) }).catch(e => toast(errMsg(e))),
      });
    else toast(t('Saved: {n}', { n: short }));
    return true;
  },
  openUrl(url) {
    if (IS_APP_DESKTOP) return tinvoke('open_url', { url }).catch(() => toast(url));
    if (IS_APP) return TAURI.opener.openUrl(url).catch(() => toast(url));
    window.open(url, '_blank', 'noopener');
  },
  /* print views: the app opens them in the system browser, where printing and “Save as PDF” always work */
  async openHtml(html, name = 'print') {
    if (IS_ANDROID) {
      if (window.SPAndroid?.printHtml) {
        window.SPAndroid.printHtml(html, name);
        return;
      }
      const blob = new Blob([html], { type: 'text/html' });
      return P.saveBlob(blob, name.replace(/[^\w\- ]+/g, '') + '.html');
    }
    return tinvoke('open_html', { name, html });
  },
  async notifyAllowed(ask = false) {
    if (IS_APP) {
      const n = TAURI.notification;
      if (await n.isPermissionGranted()) return true;
      if (!ask) return false;
      return (await n.requestPermission()) === 'granted';
    }
    if (!('Notification' in window)) return false;
    if (Notification.permission === 'granted') return true;
    if (!ask) return false;
    return (await Notification.requestPermission()) === 'granted';
  },
  notify: (title, body, key) => remindNow({ title, body, key }),
  canNotify: () => IS_APP || 'Notification' in window,
  /* a folder on this computer (sync / backup) — in the app also on Android (the Syncthing folder on the phone) */
  canPickFolder: () => NATIVE_FOLDER || 'showDirectoryPicker' in window,
  nativeFolder: () => NATIVE_FOLDER,
  async pickFolder(title) {
    if (IS_ANDROID) return androidPickFolder();
    const p = await TAURI.dialog.open({ directory: true, multiple: false, title });
    return p ? tauriDir(String(p)) : null;
  },
  async version() {
    if (!IS_APP) return APP_VERSION;
    try {
      return await TAURI.app.getVersion();
    } catch {
      return APP_VERSION;
    }
  },
};
