/* Notifications: settings */
async function remindEnable() {
  let ok = false;
  try {
    ok = await P.notifyAllowed(true);
  } catch {}
  if (!ok) {
    toast(
      IS_ANDROID
        ? t(
            'Android does not allow notifications for School Planner. Allow them in the phone settings: Apps → School Planner → Notifications.',
          )
        : t('Notifications blocked by the browser'),
      { ms: 9000 },
    );
    return false;
  }
  try {
    localStorage.setItem('sp-remind-asked', '1');
  } catch {}
  return true;
}

A.remindOn = async () => {
  closeMenu();
  if (!(await remindEnable())) return rerender();
  remindSave({ on: true });
  rerender();
  toast(t('Notifications enabled'), { action: t('Settings'), onAction: () => go('settings') });
};

C.remindSwitch = async el => {
  if (el.checked) return A.remindOn();
  remindSave({ on: false });
  rerender();
};

C.remindSet = el => {
  const k = el.dataset.k;
  remindSave({ [k]: el.type === 'checkbox' ? el.checked : ['lesson', 'timed'].includes(k) ? +el.value : el.value });
};

C.remindAuto = async el => {
  const on = el.checked;
  try {
    await tinvoke('autostart_set', { on });
    if (on && !remindCfg().bg) {
      remindSave({ bg: true });
      rerender();
    }
  } catch (e) {
    el.checked = !on;
    toast(errMsg(e));
  }
};

A.remindTest = () => {
  const x = remindPlan().find(k => k.ch === 'due') || remindPlan()[0];
  remindNow(
    x
      ? { ...x, key: 'test' }
      : { title: 'School Planner', body: t('This is what a notification looks like.'), open: 'go:today', key: 'test', acts: [SNOOZE()] },
  );
};

A.widgetAdd = () => {
  if (!window.SPAndroid.widgetAdd()) toast(t('Hold a free place on the home screen → Widgets → School Planner.'), { ms: 9000 });
};

function widgetCard() {
  if (!IS_ANDROID || !window.SPAndroid?.widgetAdd) return '';
  return `<div class="card" id="widgetCard"><div class="card-head"><h3>${icon('phone', 'sm')}${t('Widget on the home screen')}</h3><button class="btn sm primary" data-a="widgetAdd">${icon('plus', 'sm')}${t('Add')}</button></div><div class="card-body"><div class="hint">${t('Shows the current or next lesson with the time left, the rest of the day and what is due. Tap the triangle to start teach mode, a circle to tick something off; the arrows show the next days. Pull its edges to make it bigger or smaller.')}</div></div></div>`;
}

function remindCard() {
  const c = remindCfg(),
    off = c.on ? '' : 'disabled';
  const time = (k, label, vals) =>
    `<div class="field"><label>${label}</label><select data-c="remindSet" data-k="${k}" ${off}>${[
      ['', t('Off')],
      ...[...new Set([...vals, c[k]])]
        .filter(Boolean)
        .sort()
        .map(v => [v, v]),
    ]
      .map(([v, l]) => `<option value="${v}" ${v === c[k] ? 'selected' : ''}>${l}</option>`)
      .join('')}</select></div>`;
  const before = (k, label, vals) =>
    `<div class="field"><label>${label}</label><select data-c="remindSet" data-k="${k}" ${off}>${vals.map(v => `<option value="${v}" ${v === c[k] ? 'selected' : ''}>${v ? t('{n} min before', { n: v }) : t('Off')}</option>`).join('')}</select></div>`;
  if (IS_APP_DESKTOP)
    setTimeout(
      () =>
        tinvoke('autostart_get')
          .then(v => {
            const el = $('[data-c=remindAuto]');
            if (el) el.checked = !!v;
          })
          .catch(() => {}),
      0,
    );
  const note = IS_ANDROID
    ? t('Works when the app is closed too. Tasks you tick on the computer are known here after the next start of the app.')
    : IS_APP
      ? t('The planner has to run for this, the window may be closed.')
      : t('Only while this page is open. The app for computer and phone can also do it in the background.');
  return `<div class="card" id="remindCard"><div class="card-head"><h3>${icon('bell', 'sm')}${t('Notifications')}</h3><button class="btn sm" data-a="remindTest" ${off}>${t('Show an example')}</button></div><div class="card-body form-grid">
    <div class="field span2"><label class="check-row"><input type="checkbox" data-c="remindSwitch" ${c.on ? 'checked' : ''}> ${t('Notifications on this device')}</label><div class="hint">${note}</div></div>
    ${time('morning', t('Due today: remind me at'), ['06:00', '06:30', '07:00', '07:30', '08:00'])}${time('evening', t('Due tomorrow: remind me at'), ['15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00'])}
    ${before('lesson', t('Next lesson'), [0, 5, 10, 15, 20, 30])}${before('timed', t('IFEN sessions, class councils, tasks with a time'), [0, 15, 30, 60, 90, 120])}
    <div class="field span2"><label class="check-row"><input type="checkbox" data-c="remindSet" data-k="cal" ${c.cal ? 'checked' : ''} ${off || !IS_APP ? 'disabled' : ''}> ${t('Changes in WebUntis and MyIFEN')}</label><div class="hint">${IS_APP ? t('Lesson cancelled, moved, other room, new lesson: checked every 2 to 4 hours.') : t('Only in the app: browsers may not read these calendars.')}</div></div>
    ${IS_APP_DESKTOP ? `<div class="field span2"><label class="check-row"><input type="checkbox" data-c="remindSet" data-k="bg" ${c.bg ? 'checked' : ''} ${off}> ${t('Keep running in the background when I close the window')}</label></div><div class="field span2"><label class="check-row"><input type="checkbox" data-c="remindAuto" ${off}> ${t('Start with the computer, in the background')}</label></div>` : ''}
    <div class="field"><label>${t('Bell in the app: days ahead')}</label><input type="number" value="${esc(S.settings.reminderDays ?? 3)}" data-c="setVal" data-k="reminderDays" data-t="number" min="0" max="30"></div>
  </div></div>`;
}
