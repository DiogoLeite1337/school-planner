/* Notifications: handing them to the system, clicks, running in the background */
const remindDone = {
  all() {
    try {
      return JSON.parse(localStorage.getItem('sp-reminded') || '{}') || {};
    } catch {
      return {};
    }
  },
  add(keys) {
    const o = remindDone.all(),
      old = Date.now() - 40 * 864e5;
    keys.forEach(k => {
      o[k] = Date.now();
    });
    Object.keys(o).forEach(k => {
      if (o[k] < old) delete o[k];
    });
    try {
      localStorage.setItem('sp-reminded', JSON.stringify(o));
    } catch {}
  },
};

window.__spFired = keys => remindDone.add(keys);
let remindLast = '';

/* hand the plan over; only when something in it changed */
function remindSend(force = false) {
  if (!S) return;
  remindTakeActs(); // first what was tapped, then the new plan
  linksSend();
  try {
    let plan = remindPlan();
    const c = remindCfg();
    if (REMIND_NATIVE) {
      const cal =
        c.on && c.cal
          ? Object.keys(CALS)
              .filter(k => CALS[k].url())
              .map(k => ({ k, name: CALS[k].name, url: CALS[k].url(), days: CAL_AHEAD[k] }))
          : [];
      const msg = JSON.stringify({
        items: plan,
        cal,
        tz: schoolTZ(),
        text: calWords(),
        widget: widgetData(),
        channels: { due: t('Due dates and appointments'), lesson: t('Next lesson'), cal: t('Changes in WebUntis and MyIFEN') },
      });
      if (force || msg !== remindLast) {
        window.SPAndroid.remindPlan(msg);
        remindLast = msg;
      }
      return;
    }
    const done = remindDone.all();
    plan = plan.filter(x => !done[x.key]);
    if (IS_APP_DESKTOP) {
      const msg = JSON.stringify(plan);
      if (!force && msg === remindLast) return;
      remindLast = msg;
      tinvoke('remind_plan', { items: plan }).catch(e => console.warn('reminders', e));
      if (force) remindBackground();
      return;
    }
    if (!c.on || !('Notification' in window) || Notification.permission !== 'granted') return;
    const due = plan.filter(x => x.at <= Date.now());
    due.forEach(x => remindNow(x));
    if (due.length) remindDone.add(due.map(x => x.key));
  } catch (e) {
    console.warn('reminders', e);
  }
}

/* one notification at once */
function remindNow({ title, body = '', open = '', ch = 'due', key = '', acts = [] }) {
  try {
    if (REMIND_NATIVE) return window.SPAndroid.remindNow(JSON.stringify({ title, body, open, ch, acts }));
    if (IS_APP) return tinvoke('remind_now', { title, body, open, acts }).catch(() => {});
    if ('Notification' in window && Notification.permission === 'granted') {
      const n = new Notification(title, { body, tag: key || title });
      n.onclick = () => {
        window.focus();
        n.close();
        remindOpen(open);
      };
    }
  } catch (e) {
    console.warn('notification', e);
  }
}

const remindLater = debounce(() => remindSend(), 2500);
listeners.add(remindLater);

/* ---------- a click on a notification ---------- */
function remindOpen(open) {
  if (!open || !S) return;
  const [kind, a, ...rest] = String(open).split(':'),
    b = rest.join(':');
  if (modalStack.some(m => m.guard?.())) return; // something is being typed: the window comes to the front, the text stays
  modalStack.slice().forEach(m => m.close());
  closeMenu();
  if (kind === 'go') go(a);
  else if (kind === 'new') openTaskForm(null);
  else if (kind === 'teach')
    a === 'now' ? teachNow() : findOccurrence(String(open).slice(6)) ? startTeach(String(open).slice(6)) : go('today');
  else if (kind === 'ref') A.openRef({ dataset: { kind: a, id: b } });
  else if (kind === 'council') A.openCouncil?.({ dataset: { id: a } });
  else if (kind === 'lesson') {
    const id = [a, ...rest].join(':');
    if (findOccurrence(id)) openLessonEditor(id);
    else go('today');
  } else if (kind === 'day' && /^\d{4}-\d\d-\d\d$/.test(a)) {
    ttView = 'week';
    ttCursor = ttDay = a;
    if (route.page === 'timetable') rerender();
    else go('timetable');
  }
}

/* asked at the start and each time the app comes to the front (the click may have been before the page was ready) */
window.__spOpened = async () => {
  remindTakeActs();
  safely(shareTake);
  try {
    const o = REMIND_NATIVE ? window.SPAndroid.remindOpened() : IS_APP_DESKTOP ? await tinvoke('remind_opened') : '';
    if (o) setTimeout(() => safely(() => remindOpen(o)), 60);
  } catch {}
};

/* ---------- computer: running on with the window closed ---------- */
function remindBackground() {
  if (!IS_APP_DESKTOP) return;
  linksLast = '';
  const c = remindCfg();
  tinvoke('background_set', {
    on: !!(c.on && c.bg),
    told: !!c.told,
    labels: {
      open: t('Open School Planner'),
      quit: t('Quit'),
      running: t('School Planner keeps running'),
      running_text: t('It can remind you now. Click the small icon near the clock, or start it again, to see it.'),
    },
  }).catch(e => console.warn('background', e));
}

window.__spHidden = () => {
  if (flags.dirty) persistNow();
  const c = remindCfg();
  if (!c.told)
    try {
      localStorage.setItem('sp-remind', JSON.stringify({ ...c, told: true }));
    } catch {}
};

window.__spQuit = async () => {
  try {
    if (flags.dirty) await persistNow();
  } finally {
    tinvoke('app_quit').catch(() => {});
  }
};

/* every 5 minutes from outside (computer app, also hidden), every minute from the page itself */
function remindTick() {
  remindSend();
  calPoll();
}

window.__spTick = remindTick;

function remindBoot() {
  remindSend(true);
  window.__spOpened();
  setInterval(remindTick, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      window.__spOpened();
      remindTick();
    } else if (REMIND_NATIVE) remindSend(); // the widget on the home screen is what comes into view now
  });
  setTimeout(calPoll, 4000);
  /* offered once per device */
  if (IS_APP && !remindCfg().on && S.settings.onboarded)
    setTimeout(() => {
      try {
        if (localStorage.getItem('sp-remind-asked')) return;
        localStorage.setItem('sp-remind-asked', '1');
      } catch {
        return;
      }
      toast(
        IS_ANDROID
          ? t('New: this phone can remind you of deadlines, lessons and changes in WebUntis, also when the app is closed.')
          : t('New: School Planner can remind you of deadlines, lessons and changes in WebUntis.'),
        { action: t('Switch on'), ms: 20000, onAction: () => A.remindOn() },
      );
    }, 15000);
}
