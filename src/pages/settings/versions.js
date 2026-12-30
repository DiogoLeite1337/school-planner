/* Settings · Version history: restore, name, keep, download, delete.
   A version is a copy of the data on this device (core/file-store.js); the sync folder has daily copies of its own. */
const versionList = async () => (await store.get('kv', 'snapIndex')) || [];

const versionName = x => (x.name ? x.name : x.label === 'auto' ? t('daily') : x.label);
const versionTime = x => `${fmtDate(dayOf(x.at), { weekday: 'short', day: 'numeric', month: 'short' })} ${clockOf(x.at)}`;

let versionsShown = []; // as they stand on the page, for the menus

function versionRow(x) {
  return `<div class="list-row" data-entry="snap:${esc(x.key)}" ${swipeAttr('snap', x.key)} ${pickAttr('snap', x.key)}><div class="grow"><div class="title">${versionTime(x)} <span class="badge ${x.name ? 'accent' : ''}">${esc(versionName(x))}</span>${x.keep ? ` <span title="${t('Is never removed by itself')}" style="color:var(--accent-text)">${icon('lock', 'sm')}</span>` : ''}</div><div class="sub">${t('{l} lessons · {s} students · {e} tests', { l: x.lessons ?? '?', s: x.students ?? '?', e: x.exams ?? '?' })} · ${formatBytes(x.size || 0)}</div></div><button class="btn sm" data-a="snapRestore" data-k="${esc(x.key)}">${t('Restore')}</button><button class="icon-btn sm" data-a="entryMenu" data-entry="snap:${esc(x.key)}" aria-label="${t('Actions')}">${icon('more', 'sm')}</button></div>`;
}

async function drawVersions(root = $('#view')) {
  const box = $('[data-snaps]', root);
  if (!box) return;
  versionsShown = await versionList().catch(() => []);
  if (!box.isConnected) return;
  const n = versionsShown.length;
  $('[data-snap-tools]', root).innerHTML = n > 1 ? pickButton('snap', 'sm') : '';
  box.innerHTML = n
    ? versionsShown.map(versionRow).join('')
    : `<div class="empty sm">${t('The first version is saved automatically today.')}</div>`;
  $('[data-snap-sum]', root).textContent = n
    ? `${t('{n} versions', { n })} · ${formatBytes(sum(versionsShown.map(x => x.size || 0)))}. ${t('The planner keeps the last 14 daily and 10 other versions. Lock a version to keep it for longer.')}`
    : '';
  if (picked?.kind === 'snap') pickDraw();
}

/* one job after the other, together with the versions that are saved by themselves */
const changeVersions = fn =>
  (snapJob = snapJob
    .catch(() => {})
    .then(async () => {
      const list = await versionList(),
        next = await fn(list);
      await store.put('kv', 'snapIndex', next);
      for (const x of list) if (!next.includes(x)) await store.del('kv', x.key);
    }));

/* the newest version always stays: there is a way back at any time */
async function deleteVersions(keys) {
  const list = await versionList(),
    newest = list[0]?.key,
    gone = new Set(keys.filter(k => k !== newest && list.some(x => x.key === k)));
  if (!gone.size) return void toast(t('The newest version stays, so that there is always a way back.'), { ms: 5000 });
  const ask =
    gone.size === 1
      ? t('Delete the version of {d}? This cannot be undone. Your current data does not change.', {
          d: versionTime(list.find(x => gone.has(x.key))),
        })
      : t('Delete {n} versions? This cannot be undone. Your current data does not change.', { n: gone.size });
  if (!(await confirmBox(ask))) return;
  await changeVersions(l => l.filter(x => !gone.has(x.key)));
  toast(
    (gone.size === 1 ? t('Version deleted') : t('{n} versions deleted', { n: gone.size })) +
      (keys.includes(newest) ? ' · ' + t('the newest one stays') : ''),
  );
  await drawVersions();
}

async function restoreVersion(key) {
  if (
    !(await confirmBox(t('Restore this version? Your current data is saved as a version first, so you can go back.'), {
      title: t('Restore version'),
      ok: t('Restore'),
      danger: false,
    }))
  )
    return;
  await restoreSnapshot(key);
}

const setVersion = async (key, more) => {
  await changeVersions(l => l.map(x => (x.key === key ? Object.assign(x, more) : x)));
  await drawVersions();
};

async function downloadVersion(x) {
  const json = await store.get('kv', x.key);
  if (!json) return void toast(t('This version is no longer available'));
  const text = JSON.stringify({ app: 'ifen-planner', version: 9, exported: x.at, state: JSON.parse(json), files: {} }),
    out = cryptOn() ? await encryptText(text) : text;
  await downloadBlob(new Blob([out], { type: 'application/json' }), `planner-${x.at.slice(0, 10)}-${safeName(versionName(x))}.${cryptOn() ? 'spenc' : 'json'}`); // prettier-ignore
}

CONTEXT.snap = key => {
  const x = versionsShown.find(v => v.key === key);
  if (!x) return null;
  return [
    { title: versionTime(x) },
    { label: t('Restore'), icon: 'refresh', act: () => restoreVersion(key) },
    { label: t('Rename'), icon: 'edit', act: async () => { const n = await promptBox(t('Name of the version'), x.name || ''); if (n != null) await setVersion(key, { name: n.trim().slice(0, 60) }); } },
    { label: x.keep ? t('Do not lock any more') : t('Lock (never removed by itself)'), icon: 'lock', act: () => setVersion(key, { keep: !x.keep }) },
    { label: t('Download'), icon: 'download', act: () => downloadVersion(x) },
    pickLine('snap', key),
    ...(versionsShown[0].key === key ? [] : withDelete('', () => deleteVersions([key]))),
  ]; // prettier-ignore
};

PICK_THERE.snap = () => versionsShown.map(x => ({ id: x.key }));

A.snapNow = async () => {
  const name = await promptBox(t('Name of the version'), '', { ph: t('Optional, e.g. before the class councils') });
  if (name == null) return;
  await maybeSnapshot(t('manual'));
  if (name.trim()) await changeVersions(l => (Object.assign(l[0], { name: name.trim().slice(0, 60) }), l));
  toast(t('Version saved'));
  await drawVersions();
};

A.snapRestore = el => restoreVersion(el.dataset.k);
