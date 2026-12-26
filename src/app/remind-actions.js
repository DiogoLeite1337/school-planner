/* The buttons on a notification: “Done”, one day later, “In 1 hour”.

   A button is a short text that the page understands: done:task:ID · later:task:ID:2027-01-06 · snooze. The system hands it back
   (window.__spAct on the computer, SPAndroid.remindActs on the phone, there also hours later when the app was closed), and the same
   thing happens as with a swipe in the list. */

/* how a line of the to-do list is called in ROW_SWIPE */
const SWIPE_KIND = {
  task: 'task',
  examStep: 'step',
  dossier: 'doc',
  training: 'training',
  f11: 'f11',
  observation: 'f11',
  assign: 'assign',
};

const SNOOZE = () => ({ act: 'snooze', label: t('In 1 hour') });

/* buttons for one due thing; hours = how much later the phone reminds again by itself while the app is closed */
function remindActs(x, shownOn) {
  const kind = SWIPE_KIND[x.kind],
    sw = kind && ROW_SWIPE[kind](x.id);
  if (!sw) return [SNOOZE()];
  const out = [];
  if (sw.right?.cls === 'ok') out.push({ act: `done:${kind}:${x.id}`, label: sw.right.label });
  if (sw.left?.set) {
    const to = addDaysISO(x.date, 1);
    out.push({ act: `later:${kind}:${x.id}:${to}`, label: x.date === shownOn ? t('Tomorrow') : weekdayName(weekdayOf(to)), hours: 24 });
  }
  return [...out, SNOOZE()].slice(0, 3);
}

function runRemindAct(text) {
  const [what, kind, ...rest] = String(text).split(':');
  const day = what === 'later' ? rest.pop() : '';
  const sw = ROW_SWIPE[kind]?.(rest.join(':'));
  if (what === 'done' && sw?.right?.cls === 'ok') sw.right.act();
  else if (what === 'later' && sw?.left?.set && /^\d{4}-\d\d-\d\d$/.test(day))
    withUndo(t('Moved to {d}', { d: fmtDay(day) }), () => sw.left.set(day));
}

/* computer: snoozed notifications are kept here and join the plan again */
const snoozed = {
  all() {
    try {
      return (JSON.parse(localStorage.getItem('sp-snooze') || '[]') || []).filter(x => x.until > Date.now());
    } catch {
      return [];
    }
  },
  add(x) {
    const at = Date.now() + 36e5;
    try {
      localStorage.setItem('sp-snooze', JSON.stringify([...snoozed.all(), { ...x, key: 's:' + at, at, until: at + 6 * 36e5 }]));
    } catch {}
  },
};

window.__spAct = (act, item) => {
  if (!S) return;
  if (act === 'snooze') {
    snoozed.add(item);
    remindSend(true);
  } else safely(() => runRemindAct(act));
};

/* phone: what was tapped while the app was closed or in the background */
function remindTakeActs() {
  if (!REMIND_NATIVE || !window.SPAndroid.remindActs) return;
  try {
    const acts = JSON.parse(window.SPAndroid.remindActs() || '[]');
    if (!acts.length) return;
    syncStamp(); // what was done before is a step of its own
    const had = new Set([...HIST.undo, ...$$('.toast')]);
    acts.forEach(a => {
      try {
        runRemindAct(a);
      } catch (e) {
        actionFailed(e, 'notification');
      }
    });
    /* several at once: one message that takes back all of them */
    syncStamp();
    const made = HIST.undo.filter(e => !had.has(e));
    if (made.length < 2) return;
    $$('.toast').forEach(x => had.has(x) || x.remove());
    const undo = () => made.reverse().forEach(e => histUndo(e));
    toast(t('{n} changes taken over', { n: made.length }), { action: t('Undo'), onAction: undo, ms: 12000 });
  } catch (e) {
    console.warn('reminders', e);
  }
}

window.__spActed = remindTakeActs; // the app is open while a button is pressed
