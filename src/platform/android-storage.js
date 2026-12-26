/* Android: file access and the folder picker */
const andWaits = new Map();
let andSeq = 0;

window.__spAndroidReply = (id, v) => {
  const w = andWaits.get(id);
  if (w) {
    andWaits.delete(id);
    w(v);
  }
};

function androidCall(method) {
  return new Promise(res => {
    const id = 'a' + ++andSeq;
    andWaits.set(id, res);
    try {
      window.SPAndroid[method](id);
    } catch (e) {
      andWaits.delete(id);
      res({ error: errMsg(e) });
      return;
    }
    // an answer lost with the activity (rare): the page stops waiting after 10 minutes
    setTimeout(
      () => {
        if (andWaits.has(id)) {
          andWaits.delete(id);
          res({ cancelled: true });
        }
      },
      10 * 60 * 1000,
    );
  });
}

function androidStorage() {
  try {
    return JSON.parse(window.SPAndroid.storageState());
  } catch {
    return { granted: false };
  }
}

/* asks for “All files access” (Android 11+) or the storage permission, after one short explanation */
async function androidAskStorage({ explain = true } = {}) {
  if (!AND_BRIDGE) return false;
  if (androidStorage().granted) return true;
  const st = androidStorage();
  if (
    explain &&
    !(await confirmBox(
      st.allFiles
        ? t(
            'To read and write your sync folder, School Planner needs access to the files on this phone. Android opens a settings page next: switch on “Allow access to manage all files” for School Planner, then come back.',
          )
        : t(
            'To read and write your sync folder, School Planner needs access to the files on this phone. Tap “Allow” on the next question.',
          ),
      { title: t('Access to the sync folder'), ok: t('Continue'), danger: false },
    ))
  )
    return false;
  const r = await androidCall('requestStorage');
  return !!(r?.granted || androidStorage().granted);
}

async function androidPickFolder() {
  if (!(await androidAskStorage())) {
    toast(t('Without file access School Planner cannot use a folder on this phone.'), { ms: 8000 });
    return null;
  }
  const r = await androidCall('pickFolder');
  if (!r || r.cancelled) return null;
  if (r.error === 'not-local') {
    toast(t('Choose a folder on the phone’s storage or SD card (the one Syncthing syncs) — cloud folders cannot be used.'), { ms: 10000 });
    return null;
  }
  if (r.error || !r.path) {
    toast(t('Could not use this folder') + (r.error ? ' (' + r.error + ')' : ''), { ms: 8000 });
    return null;
  }
  // a quick test write: a folder that looks fine but cannot be written is found now, not at the first save
  const test = tauriJoin(r.path, '.syncthing.sp-write-test.tmp');
  try {
    await tinvoke('fs_mkdir', { path: r.path });
    await tinvoke('fs_write_text', { path: test, text: 'ok' });
    await tinvoke('fs_remove', { path: test });
  } catch (e) {
    toast(t('School Planner cannot write to “{n}”: {e}', { n: r.path, e: errMsg(e) }), { ms: 10000 });
    return null;
  }
  return tauriDir(r.path);
}
