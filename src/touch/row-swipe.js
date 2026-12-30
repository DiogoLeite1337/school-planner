/* Swiping a row: right = the next thing to do (done), left = another day, or delete where there is no day */
const swipeAttr = (kind, id) => `data-swipe="${kind}:${esc(id)}"`;

/* another day for something late: tomorrow, the next school day, in a week, or any date */
function postponeMenu(title, set) {
  const panel = openMenuEl?.classList.contains('notif-panel'); // asked from the reminders: they come back afterwards
  const today = todayISO(),
    tom = addDaysISO(today, 1),
    next = nextSchoolDay(today),
    week = addDaysISO(today, 7);
  const move = d => withUndo(t('Moved to {d}', { d: fmtDay(d) }), () => set(d)) ?? (panel && setTimeout(() => A.notifs($('#bellBtn')), 0));
  popMenu(
    (typeof quickAt !== 'undefined' && quickAt) || document.body,
    [
      { title },
      { label: t('Tomorrow') + ' · ' + fmtDay(tom), icon: 'calendar', act: () => move(tom) },
      ...(next && next !== tom && next !== week
        ? [{ label: t('Next school day') + ' · ' + fmtDay(next), icon: 'book', act: () => move(next) }]
        : []),
      { label: t('In a week') + ' · ' + fmtDay(week), icon: 'calendar', act: () => move(week) },
      {
        label: t('Another date…'),
        icon: 'edit',
        act: () =>
          formModal({
            title: t('Postpone'),
            size: 'sm',
            fields: [{ k: 'd', label: t('Date'), type: 'date', req: true }],
            value: { d: tom },
            onSave(v) {
              move(v.d);
            },
          }),
      },
    ],
    { align: 'left' },
  );
}

const later = (title, set) => ({ label: t('Postpone'), icon: 'clock', cls: 'later', menu: true, set, act: () => postponeMenu(title, set) });

/* deleting, with undo; what cannot be taken back asks first (menu: true, the row stays where it is) */
const gone = act => ({ label: t('Delete'), icon: 'trash', cls: 'del', act });

const ROW_SWIPE = {
  task(id) {
    const x = S.tasks.find(k => k.id === id);
    if (!x) return null;
    const toggle = () => A.toggleTask({ dataset: { id } });
    if (x.done) {
      const back = { label: t('Not done'), icon: 'refresh', cls: 'undo', act: toggle };
      return { right: back, left: back };
    }
    return {
      right: { label: t('Done'), icon: 'check', cls: 'ok', act: toggle },
      left: later(x.title, d => {
        x.due = d;
      }),
    };
  },
  step(id) {
    const [eid, k] = id.split('|');
    const e = S.exams.find(x => x.id === eid);
    if (!e) return null;
    return {
      right: { label: t('Done'), icon: 'check', cls: 'ok', act: () => setExamStep(e, k, true) },
      left: later(e.title, d => {
        e.flow ||= { steps: {} };
        e.flow.steps ||= {};
        (e.flow.steps[k] ||= {}).due = d;
      }),
    };
  },
  doc(id) {
    const x = S.dossier.find(k => k.id === id);
    if (!x) return null;
    return {
      right: {
        label: t('Handed in'),
        icon: 'check',
        cls: 'ok',
        act: () =>
          withUndo(t('Marked as handed in'), () => {
            x.status = 'sent';
            x.sentAt ||= todayISO();
          }),
      },
      left: later(x.title, d => {
        x.due = d;
      }),
    };
  },
  training(id) {
    const x = S.training.find(k => k.id === id);
    if (!x || x.type !== 'deadline') return null;
    return {
      right: {
        label: t('Done'),
        icon: 'check',
        cls: 'ok',
        act: () =>
          withUndo(t('Task completed'), () => {
            x.status = 'done';
          }),
      },
    }; // the date belongs to IFEN
  },
  f11(id) {
    const x = S.training.find(k => k.id === id);
    if (!x || ['sent', 'ok'].includes(x.f11Status)) return null;
    return {
      right: {
        label: t('F11 sent'),
        icon: 'check',
        cls: 'ok',
        act: () =>
          withUndo(t('F11 marked as sent'), () => {
            x.f11Status = 'sent';
            x.f11SentAt = todayISO();
          }),
      },
    };
  },
  assign(id) {
    const x = S.assignments.find(k => k.id === id);
    if (!x || x.closed) return null;
    return {
      right: {
        label: t('Close'),
        icon: 'check',
        cls: 'ok',
        act: () =>
          withUndo(t('Hand-in closed'), () => {
            x.closed = true;
          }),
      },
      left: later(x.title, d => {
        x.due = d;
      }),
    };
  },
  exam(id) {
    const e = S.exams.find(x => x.id === id),
      n = e && examNext(e);
    if (!e) return null;
    return {
      right: n && { label: n.label, icon: 'check', cls: 'ok', act: () => setExamStep(e, n.k, true) },
      left: e.date && { label: t('Move'), icon: 'calendar', cls: 'later', menu: true, act: () => openMoveForm(e, true) },
    };
  },
  note(id) {
    const n = S.notes.find(x => x.id === id);
    return (
      n && {
        right: { label: n.pinned ? t('Unpin') : t('Pin to top'), icon: 'pin', cls: 'ok', act: () => pinNote(n) },
        left: gone(() => deleteNotes([n])),
      }
    );
  },
  day(id) {
    const d = S.customDays.find(x => x.id === id);
    return d && { left: gone(() => deleteDays([d])) };
  },
  review: id => ({ left: { ...gone(() => deleteReviews([reviewOf(id)])), menu: true } }),
  snap: id => ({
    right: { label: t('Restore'), icon: 'refresh', cls: 'undo', menu: true, act: () => restoreVersion(id) },
    left: { ...gone(() => deleteVersions([id])), menu: true },
  }),
  lesson(id) {
    const o = findOccurrence(id);
    if (!o || nonTeaching(classOf(o.classId))) return null;
    if (o.status === 'cancelled')
      return {
        right: {
          label: t('Takes place after all'),
          icon: 'refresh',
          cls: 'undo',
          act: () => withUndo(t('Takes place after all'), () => uncancelLesson(o)),
        },
      };
    if (o.status === 'done') return null;
    const move = { label: t('Move'), icon: 'calendar', cls: 'later', menu: true, act: () => openMoveForm(o) };
    if (o.date > todayISO()) return { left: move };
    return {
      right: { label: t('Done'), icon: 'check', cls: 'ok', act: () => A.quickDone({ dataset: { id } }) },
      left: { label: t('Notes'), icon: 'edit', cls: 'later', menu: true, act: () => A.closeLesson({ dataset: { id } }) },
    };
  },
};

let rowSwipe = null;

function rowSwipeEnd(done) {
  const s = rowSwipe;
  rowSwipe = null;
  if (!s || !s.lock) return;
  TOUCH.dragging = false;
  const block = e => {
    e.stopPropagation();
    e.preventDefault();
  };
  document.addEventListener('click', block, { capture: true, once: true });
  setTimeout(() => document.removeEventListener('click', block, { capture: true }), 60);
  const act = done && s.ready ? s.acts[s.side] : null;
  const row = s.row;
  const clean = () => {
    row.classList.remove('swiping', 'swipe-back');
    row.style.transform = '';
    row.parentElement?.classList.remove('swipe-clip');
    s.box?.remove();
  };
  row.classList.add('swipe-back');
  if (act && !act.menu) {
    row.style.transform = `translateX(${s.side === 'right' ? 100 : -100}%)`;
    s.box.style.width = '100%';
    setTimeout(() => {
      clean();
      act.act();
    }, 170);
  } else {
    row.style.transform = 'translateX(0)';
    setTimeout(
      () => {
        clean();
        act?.act();
      },
      act ? 120 : 170,
    );
  }
}

document.addEventListener(
  'touchstart',
  e => {
    if (rowSwipe) return void (e.touches.length > 1 && rowSwipeEnd(false));
    const p = e.touches[0],
      row = e.target.closest?.('[data-swipe]');
    if (!row || picked || e.touches.length !== 1 || modalStack.length || (openMenuEl && !openMenuEl.contains(row))) return;
    if (p.clientX < 24 || p.clientX > innerWidth - 24) return; // the phone's own back gesture
    const [kind, ...id] = row.dataset.swipe.split(':');
    rowSwipe = { row, kind, id: id.join(':'), x: p.clientX, y: p.clientY, w: row.offsetWidth };
  },
  { passive: true },
);

/* the row follows by dx pixels: colour, icon, and from about a third of the width on “ready” */
function rowLock(s) {
  s.acts = ROW_SWIPE[s.kind]?.(s.id);
  if (!s.acts) return false;
  s.lock = true;
  TOUCH.dragging = true;
  pull = null;
  s.row.classList.add('swiping');
  s.row.parentElement.classList.add('swipe-clip');
  s.box = document.createElement('div');
  s.row.appendChild(s.box);
  return true;
}

function rowPut(s, dx) {
  const side = dx >= 0 ? 'right' : 'left',
    a = s.acts[side];
  if (!a) dx *= 0.15;
  else dx = Math.max(-s.w, Math.min(s.w, dx));
  if (s.side !== side) {
    s.side = side;
    s.ready = false;
    s.box.className = 'swipe-act ' + side + ' ' + (a?.cls || '');
    s.box.innerHTML = a ? `${icon(a.icon, 'sm')}<span>${esc(a.label)}</span>` : '';
  }
  const ready = !!a && Math.abs(dx) > Math.min(120, s.w * 0.3);
  if (ready !== s.ready) {
    s.ready = ready;
    s.box.classList.toggle('ready', ready);
    if (ready)
      try {
        navigator.vibrate?.(12);
      } catch {}
  }
  s.row.style.transform = `translateX(${dx}px)`;
  s.box.style.width = Math.abs(dx) + 'px';
}

document.addEventListener(
  'touchmove',
  e => {
    const s = rowSwipe;
    if (!s || s.wheel) return;
    const p = e.touches[0];
    let dx = p.clientX - s.x;
    const dy = p.clientY - s.y;
    if (!s.lock) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        rowSwipe = null;
        return;
      }
      if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.3 || TOUCH.dragging) return;
      if (!rowLock(s)) {
        rowSwipe = null;
        return;
      }
      s.x += dx > 0 ? 12 : -12;
      dx = p.clientX - s.x;
    }
    if (e.cancelable) e.preventDefault(); // otherwise the browser glides on for half a second and swallows the next tap
    rowPut(s, dx / pageZoom());
  },
  { passive: false },
);

document.addEventListener('touchend', () => rowSwipeEnd(true), { passive: true });
document.addEventListener('touchcancel', () => rowSwipeEnd(false), { passive: true });

/* said once, the first time such a list is on the screen */
function swipeTip(root) {
  if (ASIDE || !TOUCH_ONLY || !$('[data-swipe]', root)) return;
  try {
    if (localStorage.getItem('sp-tip-hold')) return;
    localStorage.setItem('sp-tip-hold', '1');
  } catch {
    return;
  }
  setTimeout(
    () => toast(t('Tip: swipe a line to the right = done, to the left = postpone. Hold it for everything else.'), { ms: 9000, here: true }),
    1200,
  );
}
