/* WebUntis and MyIFEN together; the last problem of each.

   Both calendars (WebUntis and MyIFEN) in one place: one button updates both, and a calendar that is missing
   or could not be read says so on the calendar pages instead of just leaving a gap. */
const CALS = {
  untis: {
    name: 'WebUntis',
    url: () => S.settings.untisIcsUrl,
    at: () => S.settings.untisSyncedAt,
    run: () => untisUpdate(),
    take: text => untisTake(text),
    again: () => untisSync(),
    link: () => openUntisLinkForm(),
  },
  ifen: {
    name: 'MyIFEN',
    url: () => S.settings.ifenIcsUrl,
    at: () => S.settings.ifenSyncedAt,
    run: () => ifenUpdate(),
    take: text => ifenTake(text),
    again: () => ifenSync(),
    link: () => openIfenLinkForm(),
  },
};

/* the last problem of each calendar on this device. In a browser both servers refuse the page itself, which is normal and not reported. */
const calError = {
  all() {
    try {
      return JSON.parse(localStorage.getItem('sp-cal-error') || '{}') || {};
    } catch {
      return {};
    }
  },
  set(k, msg, tried) {
    if (!IS_APP || (msg && navigator.onLine === false && !tried)) return;
    const o = calError.all();
    if (!msg && !o[k]) return;
    if (msg) o[k] = { msg, tried: !!tried };
    else delete o[k];
    try {
      localStorage.setItem('sp-cal-error', JSON.stringify(o));
    } catch {}
  },
};

async function calText(url) {
  const text = await P.fetchText(url);
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error(t('the link does not give a calendar'));
  return text;
}

/* run one update and remember how it went */
async function calRun(k, quiet = false) {
  try {
    const n = await CALS[k].run();
    calError.set(k, '');
    return n;
  } catch (e) {
    calError.set(k, errMsg(e), !quiet);
    throw e;
  }
}
