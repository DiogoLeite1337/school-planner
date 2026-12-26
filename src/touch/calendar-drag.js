/* Moving lessons and tests in the calendar with the mouse or finger */
/* ---- Drag & drop lessons and tests in the week / day view ----
   Mouse: press and drag. Touch: hold half a second, then drag (a short swipe still scrolls). */
function enableCalDrag(root) {
  $$('.time-grid .ev[data-a="openLesson"], .time-grid .ev[data-a="openExamEv"]', root).forEach(ev => {
    ev.addEventListener('pointerdown', down => {
      const touch = down.pointerType !== 'mouse';
      if ((!touch && down.button !== 0) || !down.isPrimary) return;
      const col0 = ev.closest('.day-col');
      const hh = +col0.dataset.hh,
        h0 = +col0.dataset.h0;
      const isExam = ev.dataset.a === 'openExamEv';
      const item = isExam ? S.exams.find(x => x.id === ev.dataset.id) : findOccurrence(ev.dataset.id);
      if (!item || (!isExam && item.status === 'done')) return;
      const dur = mins(item.end || item.start) - mins(item.start) || 50;
      let moved = false,
        target = null,
        startM = mins(item.start),
        armed = !touch,
        pressT = 0;
      const grabOff = down.clientY - ev.getBoundingClientRect().top;
      const begin = () => {
        moved = true;
        ev.classList.add('dragging');
        document.body.classList.add('cal-dragging');
      };
      if (touch)
        pressT = setTimeout(() => {
          armed = true;
          TOUCH.dragging = true;
          try {
            navigator.vibrate?.(15);
          } catch {}
          begin();
        }, 420);
      const move = e => {
        if (e.pointerId !== down.pointerId) return;
        if (!armed) {
          if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 8) finish(false);
          return;
        }
        if (!moved && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6) return;
        if (!moved) begin();
        const under = document.elementsFromPoint(e.clientX, e.clientY).find(x => x.classList?.contains('day-col'));
        if (!under) return;
        target = under;
        const r = under.getBoundingClientRect();
        let m = h0 * 60 + ((e.clientY - grabOff - r.top) / pageZoom() / hh) * 60;
        m = Math.round(m / 5) * 5;
        const bell = (S.settings.bells || []).find(b => Math.abs(m - mins(b.start)) <= 10);
        if (bell) m = mins(bell.start);
        startM = clamp(m, 0, 24 * 60 - dur);
        if (ev.parentNode !== under) under.appendChild(ev);
        ev.style.top = ((startM - h0 * 60) / 60) * hh + 'px';
        ev.style.left = '2px';
        ev.style.width = 'calc(100% - 4px)';
        ev.dataset.dragLabel = hm(startM);
      };
      const finish = apply => {
        clearTimeout(pressT);
        TOUCH.dragging = false;
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', cancel);
        document.body.classList.remove('cal-dragging');
        ev.classList.remove('dragging');
        if (!moved) return;
        const block = e => {
          e.stopPropagation();
          e.preventDefault();
        };
        document.addEventListener('click', block, { capture: true, once: true });
        setTimeout(() => document.removeEventListener('click', block, { capture: true }), 50);
        const date = target?.dataset.day;
        if (!apply || !date) {
          rerender();
          return;
        }
        const start = hm(startM),
          end = hm(startM + dur);
        if (date === item.date && start === item.start) {
          rerender();
          return;
        }
        withUndo(t('Moved to {d} {t}', { d: fmtShort(date), t: start }), () => {
          if (isExam) {
            moveExamTo(item, date);
            item.start = start;
            if (item.end) item.end = end;
            return;
          }
          const l = item.virtual ? materialize(item) : item;
          if (l.slotId) {
            S.slotExceptions.push({ slotId: l.slotId, date: l.date });
            l.movedFrom = { slotId: l.slotId, date: l.date, start: l.start };
            l.slotId = '';
          }
          l.date = date;
          l.start = start;
          l.end = end;
        });
      };
      const up = e => {
        if (e.pointerId === down.pointerId) finish(true);
      };
      const cancel = e => {
        if (e.pointerId === down.pointerId) finish(false);
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', cancel);
    });
  });
}
