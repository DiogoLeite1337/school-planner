/* The dates that slide under the finger.

   Touch: the date strip (days that slide under the finger) and rows that are swiped
   (right = done, left = postpone), as in a mail app. Every action also has its button. */
/* ---------- Date strip ----------
   dayStrip() gives the HTML, bindStrips() runs after the page is drawn. The strip starts with four weeks on each side of the chosen day and
   grows while it is slid. Dots: grey = lesson, green = IFEN, red = test. */
const STRIP = {}; // per strip: from, to, left, sel

const stripDay = d =>
  memo('sd1:' + d, () => {
    const x = dayItems(d);
    const has = k => x.timed.some(i => k.includes(i.type)) || x.allday.some(i => k.includes(i.type));
    return {
      free: !x.info.school,
      any: x.timed.length > 0,
      dots: [has(['lesson']) && 'l', has(['training', 'trainingItem']) && 't', has(['exam']) && 'e'].filter(Boolean),
    };
  });

function stripChips(from, to, sel, act) {
  const today = todayISO();
  let h = '';
  for (let d = from; d <= to; d = addDaysISO(d, 1)) {
    const wd = weekdayOf(d),
      x = stripDay(d);
    if (wd >= 6 && !x.any && d !== sel) continue; // free weekends are left out
    h += `<button class="${d === sel ? 'on' : ''} ${d === today ? 'today' : ''} ${x.free ? 'off' : ''} ${wd === 1 ? 'mon' : ''}" data-a="${act}" data-d="${d}" aria-label="${esc(fmtLong(d))}" ${d === sel ? 'aria-current="date"' : ''}><small>${weekdayName(wd)}</small><strong>${parseISO(d).getDate()}</strong><i>${x.dots.map(k => `<b class="${k}"></b>`).join('')}</i></button>`;
  }
  return h;
}

function dayStrip(sel, act) {
  if (ASIDE) return `<i data-strip-sel="${sel}"></i>`; // a neighbour drawn by pager.js: the strip on the screen stays
  const p = STRIP[act];
  const [lo, hi] = dayBounds('1900-01-01', '2999-12-31');
  /* a new range for a day outside it, or when the strip has grown long (every day in it costs a little time) */
  if (!p || sel < p.from || sel > p.to || (p.sel !== sel && daysBetween(p.from, p.to) > 220)) {
    const s = iso(startOfWeek(sel)),
      a = addDaysISO(s, -28),
      b = addDaysISO(s, 34);
    STRIP[act] = { from: a < lo ? lo : a, to: b > hi ? hi : b, left: null, sel: '' };
  }
  const q = STRIP[act];
  return `<div class="day-strip" data-strip="${act}" data-sel="${sel}">${stripChips(q.from, q.to, sel, act)}</div>`;
}

const stripMid = el => {
  const on = $('.on', el);
  return on ? on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2 : 0;
};

const stripTo = el => {
  STRIP[el.dataset.strip].auto = true;
  el.scrollTo({ left: stripMid(el), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}; // auto: it slides by itself, the title keeps the chosen day

/* another day is chosen: only the mark moves, the strip slides there */
function stripSelect(el, sel) {
  const act = el.dataset.strip,
    p = STRIP[act];
  el.dataset.sel = sel;
  p.title = $('#view [data-strip-title]')?.innerHTML;
  const to = $(`[data-d="${sel}"]`, el);
  if (!to || (p.sel !== sel && daysBetween(p.from, p.to) > 220)) {
    const tmp = document.createElement('div');
    tmp.innerHTML = dayStrip(sel, act);
    el.innerHTML = tmp.firstElementChild.innerHTML;
    p.sel = STRIP[act].sel = sel;
    if (STRIP[act].left == null || !to) el.scrollLeft = stripMid(el);
    STRIP[act].title = p.title;
    STRIP[act].left = el.scrollLeft;
    return;
  }
  const on = $('.on', el);
  if (on) {
    on.classList.remove('on');
    on.removeAttribute('aria-current');
  }
  to.classList.add('on');
  to.setAttribute('aria-current', 'date');
  p.sel = sel;
  stripTo(el);
}

function bindStrips(root) {
  if (ASIDE) return;
  $$('[data-strip]', root).forEach(el => {
    const act = el.dataset.strip,
      title = $('[data-strip-title]', root);
    STRIP[act].title = title?.innerHTML;
    const [lo, hi] = dayBounds('1900-01-01', '2999-12-31');
    {
      const p = STRIP[act],
        sel = el.dataset.sel;
      if (p.left == null) el.scrollLeft = stripMid(el);
      else {
        el.scrollLeft = p.left;
        if (p.sel !== sel) stripTo(el);
      }
      p.sel = sel;
      p.left = el.scrollLeft;
    }
    let raf = 0;
    el.addEventListener(
      'scroll',
      () => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          if (!el.isConnected) return;
          const p = STRIP[act],
            sel = el.dataset.sel,
            days = p.from + p.to;
          if (el.scrollLeft < 500 && p.from > lo) {
            const to = addDaysISO(p.from, -1),
              w = el.scrollWidth,
              x = el.scrollLeft;
            p.from = addDaysISO(p.from, -42);
            if (p.from < lo) p.from = lo;
            el.insertAdjacentHTML('afterbegin', stripChips(p.from, to, sel, el.dataset.strip));
            el.scrollLeft = x + el.scrollWidth - w;
          } else if (el.scrollLeft > el.scrollWidth - el.clientWidth - 500 && p.to < hi) {
            const from = addDaysISO(p.to, 1);
            p.to = addDaysISO(p.to, 42);
            if (p.to > hi) p.to = hi;
            el.insertAdjacentHTML('beforeend', stripChips(from, p.to, sel, el.dataset.strip));
          }
          if (p.auto && days !== p.from + p.to) stripTo(el); // days were added on the way: carry on to the chosen one
          p.left = el.scrollLeft;
          if (title && !p.auto) {
            // while sliding with the finger, the title names the days in sight
            const on = $('.on', el),
              away = !on || Math.abs(on.offsetLeft + on.offsetWidth / 2 - el.scrollLeft - el.clientWidth / 2) > el.clientWidth / 2;
            const r = el.getBoundingClientRect();
            const d = away && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest?.('[data-d]')?.dataset.d;
            if (d) title.textContent = fmtDate(d, { month: 'long', year: 'numeric' }) + ' · ' + t('Week') + ' ' + isoWeek(d);
            else if (!away) {
              if (title.innerHTML !== p.title) title.innerHTML = p.title;
            }
          }
        });
      },
      { passive: true },
    );
    for (const k of ['pointerdown', 'wheel'])
      el.addEventListener(
        k,
        () => {
          STRIP[act].auto = false;
        },
        { passive: true },
      );
  });
}
