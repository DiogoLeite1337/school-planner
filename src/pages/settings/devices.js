/* Settings: the app and the other devices */
const RELEASES_URL = 'https://github.com/DiogoLeite1337/school-planner/releases/latest';

function devicesCard() {
  const row = (ic, title, text, btns) => setRow(null, title, text, btns, ic);
  if (!IS_APP)
    return `<div class="card mb-16"><div class="card-head"><h3>${icon('download', 'sm')}${t('School Planner app')}</h3></div><div class="card-body set-list">
    ${row('download', t('Get the app'), t('Windows, Linux and Android. Calendars update by themselves, the sync folder needs no clicks, and your phone connects with a code. Your data moves with a backup or the backup folder.'), `<a class="btn sm primary" href="${RELEASES_URL}" target="_blank" rel="noopener">${icon('ext', 'sm')}${t('Download')}</a>`)}</div></div>`;
  const upd = appUpdateReady
    ? row(
        'refresh',
        t('Version {v} is available.', { v: appUpdateReady.version }),
        IS_ANDROID
          ? t('Downloads the new app; Android asks to update it. Your data stays.')
          : t('Installs in a few seconds and restarts the app. Your data stays.'),
        `<button class="btn sm primary" data-a="appInstallUpdate">${IS_ANDROID ? t('Download') : t('Install and restart')}</button>`,
      )
    : row(
        'refresh',
        t('Updates'),
        IS_ANDROID
          ? t('Checked once a day. You install a new version with one tap.')
          : t('Checked at every start and every few hours. New versions install with one click and keep your data.'),
        `<button class="btn sm" data-a="appUpdate">${t('Check now')}</button>`,
      );
  const pair = row(
    'phone',
    t('Phone ↔ computer'),
    IS_ANDROID
      ? t('Same Wi-Fi, for a quick sync without a folder: show the code here and type it on the computer (Connect to a device).')
      : t('Same Wi-Fi, for a quick sync without a folder: show the code on the phone and type it here.'),
    IS_ANDROID
      ? `<button class="btn sm primary" data-a="transferHost">${icon('qr', 'sm')}${t('Show code')}</button><button class="btn sm ghost" data-a="transferJoin">${t('Connect to a device')}</button>`
      : `<button class="btn sm primary" data-a="transferJoin">${icon('phone', 'sm')}${t('Connect to a device')}</button><button class="btn sm ghost" data-a="transferHost">${t('Show code')}</button>`,
  );
  return `<div class="card mb-16"><div class="card-head"><h3>${icon('download', 'sm')}${t('School Planner app')}</h3><span class="sub" data-appver>${esc(APP_VERSION)}</span></div><div class="card-body set-list">${upd}${pair}</div></div>`;
}
