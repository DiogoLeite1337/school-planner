/* Projector: what the class sees in teach mode.
   With a second screen (beamer as an extended desktop) it gets a window of its own there, and marks, names and notes stay on the
   screen of the teacher. With one screen, or a beamer that shows the same picture, it covers the planner as a full screen. */
let projOn = false, // the full screen over the planner
  projWin = null, // the window of its own: {kind: 'app'} or {kind: 'web', w}
  projLesson = '',
  projTick = null,
  projScreens = 1;

function projectorBody(l, keys = true) {
  const { cur, ph, i } = teachClock(l);
  const goal = l.goal || (l.objList || [])[0]?.text || '';
  const last = i >= ph.length - 1;
  return `<div class="proj-head"><span>${esc(occName(l))}</span><span data-tk="clock">${hm(nowMins())}</span></div>
    <div class="proj-main">
      ${goal ? `<div class="proj-goal">${esc(goal)}</div>` : `<div class="proj-goal">${esc(l.topic || '')}</div>`}
      ${cur ? `<div class="proj-phase">${esc(cur.title || '')}</div>${cur.students ? `<div class="proj-do">${esc(cur.students)}</div>` : ''}<div class="proj-count" data-tk="phase">—</div>` : `<div class="proj-count" data-tk="lesson">—</div>`}
      ${teachPick && teachPickIn === l.id && Date.now() - teachPickAt < 12000 ? `<div class="proj-pick">${esc(studentOf(teachPick).name)}</div>` : ''}
      ${last && l.homework ? `<div class="proj-hw"><small>${t('Homework')}</small>${esc(l.homework)}</div>` : ''}
    </div>
    ${TOUCH_ONLY || !keys ? '' : `<div class="proj-foot">${t('Space: random student · → next phase · Esc: close')}</div>`}`;
}

const projectorHtml = l =>
  `<div class="projector" data-a="noop"><button class="icon-btn proj-x" data-a="teachProjector" aria-label="${t('Close')}">${icon('x')}</button>${projectorBody(l)}</div>`;

/* ---------- a window of its own ---------- */
/* how many screens there are; asked early, because a full screen has to follow the click at once */
async function projLook() {
  try {
    projScreens = IS_APP_DESKTOP ? await tinvoke('projector_screens') : window.screen?.isExtended ? 2 : 1;
  } catch {
    projScreens = 1;
  }
}

window.addEventListener('focus', () => route.page === 'teach' && projLook());

async function projOpen(l) {
  projLesson = l.id;
  if (IS_APP_DESKTOP) {
    await tinvoke('projector_open', { title: t('Projector') });
    projWin = { kind: 'app' };
  } else {
    const w = window.open('', 'sp-projector', 'popup,width=1280,height=720');
    if (!w) return void toast(t('Allow pop-ups for the projector window'));
    projWin = { kind: 'web', w };
    const d = w.document;
    d.title = t('Projector');
    d.head.replaceChildren($('style').cloneNode(true));
    d.body.innerHTML = '<div class="projector" id="p"></div>';
    d.addEventListener('keydown', e => projKey(e.key));
    toast(t('Pull the window onto the beamer and press F11.'), { ms: 9000 });
  }
  clearInterval(projTick);
  projTick = setInterval(projDraw, 500);
  projDraw();
  if (route.page === 'teach') rerender();
}

/* twice a second: the texts of the clock; the rest only when it changed */
function projDraw() {
  const l = teachLesson(projLesson);
  if (!projWin) return;
  if (!l || !l.live || (projWin.w && projWin.w.closed)) return projClose();
  const c = teachClock(l);
  const msg = {
    html: projectorBody(l, false),
    tk: {
      clock: [hm(nowMins()), ''],
      lesson: [c.lessonLeft == null ? '—' : c.lessonLeft > 0 ? mmss(c.lessonLeft) : t('over'), ''],
      phase: c.left == null ? ['—', ''] : [mmss(c.left), c.left < 0 ? 'over' : c.left <= 60 ? 'soon' : ''],
    },
  };
  msg.html = msg.html.replace(/(data-tk="clock">)[^<]*/, '$1'); // the minute is no reason to draw everything again
  if (projWin.kind === 'app') {
    const text = JSON.stringify(msg);
    /* now and then also without a change: the window may have been still opening the first time */
    projWin.n = (projWin.n || 0) + 1;
    if (text !== projWin.last || projWin.n % 4 === 1) tinvoke('projector_draw', { msg }).catch(() => projClose());
    projWin.last = text;
  } else projPut(projWin.w.document, msg);
}

/* the same as in src/projector.html, for the window of the browser */
function projPut(d, msg) {
  const p = d.getElementById('p');
  if (!p) return;
  if (p._html !== msg.html) p.innerHTML = p._html = msg.html;
  p.querySelectorAll('[data-tk]').forEach(e => {
    const [text, cls] = msg.tk[e.dataset.tk] || ['', ''];
    if (e.textContent !== text) e.textContent = text;
    e.classList.toggle('over', cls === 'over');
    e.classList.toggle('soon', cls === 'soon');
  });
}

function projClose() {
  const p = projWin;
  projWin = null;
  clearInterval(projTick);
  if (!p) return;
  if (p.kind === 'app') tinvoke('projector_close').catch(() => {});
  else if (!p.w.closed) p.w.close();
  if (route.page === 'teach') rerender();
}

/* the window was closed by hand; a key was pressed in it */
window.__spProjClosed = () => projWin && projClose();

function projKey(k) {
  if (k === 'Escape' || k === 'p' || k === 'P') return projClose();
  if (route.page !== 'teach' || route.args[0] !== projLesson) return;
  if (k === ' ') A.teachPick();
  else if (k === 'ArrowRight') A.teachStep({ dataset: { d: 1 } });
  else if (k === 'ArrowLeft') A.teachStep({ dataset: { d: -1 } });
  projDraw();
}

window.__spProjKey = projKey;
window.addEventListener('pagehide', () => projWin?.w?.close());

/* everything of the projector goes away: the lesson is over */
function projEnd() {
  projOn = false;
  projClose();
}

A.teachProjector = async () => {
  if (projWin) return projClose();
  if (!projOn && projScreens > 1)
    try {
      return await projOpen(teachL());
    } catch (e) {
      console.warn('projector', e); // the full screen always works
      projWin = null;
    }
  projOn = !projOn;
  rerender();
  try {
    if (projOn && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (!projOn && document.fullscreenElement) document.exitFullscreen?.();
  } catch {}
};
