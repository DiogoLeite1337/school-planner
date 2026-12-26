/* Looking at the calendars in the background; the update button and notices */

/* in the background: every 2 hours a look at both calendars. The planner is only updated when something in them changed, or once a day. */
let calPolling = false,
  calForce = false;

async function calPoll() {
  if (!S || calPolling) return;
  calFromPhone();
  const linked = Object.keys(CALS).filter(k => CALS[k].url() && !(k === 'ifen' && pageHidden('training')));
  if (!linked.length || navigator.onLine === false) return;
  let last = 0;
  try {
    last = +localStorage.getItem('sp-cal-check') || 0;
  } catch {}
  const daily = k => !CALS[k].at() || dayOf(CALS[k].at()) !== todayISO(),
    wait = IS_APP ? 2 * 36e5 : 12 * 36e5;
  if (last > Date.now()) last = 0; // the clock was wrong back then
  if (!calForce && Date.now() - last < wait && !(IS_APP && Date.now() - last > 6e5 && linked.some(daily))) return;
  /* never while something is being typed or dragged: the next tick is soon */
  if (
    modalStack.length ||
    openMenuEl ||
    TOUCH.dragging ||
    ['input', 'textarea', 'select'].includes((document.activeElement?.tagName || '').toLowerCase())
  )
    return;
  calPolling = true;
  try {
    localStorage.setItem('sp-cal-check', String(Date.now()));
  } catch {}
  try {
    for (const k of linked) {
      try {
        const text = await calText(CALS[k].url()),
          sigs = calSigs(text),
          base = calBase.get(k);
        calError.set(k, '');
        if (calForce || daily(k) || JSON.stringify(sigs) !== JSON.stringify(base)) {
          calSeen(k, text, { tell: true });
          CALS[k].take(text);
        }
      } catch (e) {
        calError.set(k, errMsg(e));
        calFailed();
      }
    }
    calForce = false;
  } finally {
    calPolling = false;
  }
}

/* after a failed update in the background: only the calendar pages show it, and only when nothing is being typed */
function calFailed() {
  if (['calendar', 'timetable'].includes(route.page) && !modalStack.length && !openMenuEl) rerender();
}

A.calSync = async el => {
  const ks = Object.keys(CALS).filter(k => k !== 'ifen' || !pageHidden('training'));
  const linked = ks.filter(k => CALS[k].url());
  if (!linked.length)
    return void popMenu(
      el,
      ks.map(k => ({ label: t('Link {c}', { c: CALS[k].name }), icon: 'link', act: CALS[k].link })),
    );
  if (!IS_APP)
    return linked.length === 1
      ? CALS[linked[0]].again()
      : void popMenu(
          el,
          linked.map(k => ({ label: CALS[k].name, icon: 'refresh', act: CALS[k].again })),
        );
  const out = [];
  for (const k of linked) {
    try {
      await calRun(k);
      out.push(CALS[k].name + ' ✓');
    } catch {
      out.push(CALS[k].name + ' ✗');
    }
  }
  rerender();
  const missing = ks.find(k => !CALS[k].url());
  toast(
    t('Calendars updated: {s}', { s: out.join(' · ') }),
    missing ? { action: t('Link {c}', { c: CALS[missing].name }), onAction: CALS[missing].link, ms: 8000 } : {},
  );
};

A.calAgain = el => CALS[el.dataset.k].again();
A.calLink = el => CALS[el.dataset.k].link();

A.calNoLink = () => {
  try {
    localStorage.setItem('sp-cal-nolink', '1');
  } catch {}
  rerender();
};

const calSyncBtn = () =>
  `<button class="btn" data-a="calSync" title="${Object.values(CALS)
    .filter(c => c.url())
    .map(c => c.name + ': ' + (c.at() ? fmtShort(dayOf(c.at())) : t('never')))
    .join(' · ')}">${icon('refresh', 'sm')}${t('Update')}</button>`;

/* what is missing on the calendar pages, and why */
function calNotice() {
  const err = calError.all();
  let out = '';
  const bar = (text, btns) =>
    `<div class="callout warn mb-12 cal-note">${icon('alert', 'sm')}<div class="grow">${text}</div><div class="row">${btns}</div></div>`;
  /* one failed try in the background is no news; three days without the calendar, or a try by hand, is */
  const old = k => !CALS[k].at() || daysBetween(dayOf(CALS[k].at()), todayISO()) >= 3;
  for (const k of Object.keys(CALS))
    if (err[k] && (err[k].tried || old(k)) && CALS[k].url() && !(k === 'ifen' && pageHidden('training')))
      out += bar(
        esc(t('{c} could not be updated: {e}', { c: CALS[k].name, e: err[k].msg })),
        `<button class="btn sm" data-a="calAgain" data-k="${k}">${t('Try again')}</button>`,
      );
  let hidden = false;
  try {
    hidden = !!localStorage.getItem('sp-cal-nolink');
  } catch {}
  if (!hidden && !pageHidden('training') && !S.settings.ifenIcsUrl && S.settings.untisIcsUrl)
    out += bar(
      t('MyIFEN is not linked, so new IFEN sessions do not appear here.'),
      `<button class="btn sm primary" data-a="calLink" data-k="ifen">${t('Link {c}', { c: 'MyIFEN' })}</button><button class="icon-btn sm" data-a="calNoLink" aria-label="${t('Hide')}">${icon('x', 'sm')}</button>`,
    );
  return out;
}
