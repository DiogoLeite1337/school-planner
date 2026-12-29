/* What changed in a calendar since the last time */
/* ---------- What changed since the last time ----------
   A calendar is remembered as a list of lines “date|start|end|name|room”. Two such lists compared give: does not take place, moved,
   other room, new. Only the next days count, nobody needs to know today what changes in April. CalDiff.kt does exactly the same on
   Android while the app is closed; both use the same remembered list. */
const CAL_AHEAD = { untis: 14, ifen: 45 };

const calSigs = text =>
  [
    ...new Set(
      parseIcs(text)
        .filter(x => !/CANCELLED/i.test(x.status || ''))
        .map(x =>
          [x.date, x.start, x.end, x.rawSummary, x.location]
            .map(v =>
              String(v || '')
                .replace(/[|\s]+/g, ' ')
                .trim(),
            )
            .join('|'),
        ),
    ),
  ].sort();

function calDiff(old, now, today, time, days) {
  if (!old?.length || !now.length) return [];
  const lastOld = old.reduce((m, x) => (x > m ? x : m), '').slice(0, 10),
    lim = [addDaysISO(today, days), lastOld].sort()[0];
  const near = x => {
    const [d, , e] = x.split('|');
    return d <= lim && (d > today || (d === today && (!e || e > time)));
  };
  const a = new Set(old),
    b = new Set(now),
    gone = old.filter(x => !b.has(x) && near(x)),
    fresh = now.filter(x => !a.has(x) && near(x)),
    out = [];
  const take = f => {
    const i = fresh.findIndex(f);
    return i < 0 ? '' : fresh.splice(i, 1)[0];
  };
  for (const g of gone) {
    const [d, s, , n] = g.split('|');
    const to =
      take(x => {
        const p = x.split('|');
        return p[0] === d && p[3] === n && p[1] === s;
      }) ||
      take(x => {
        const p = x.split('|');
        return p[0] === d && p[3] === n;
      }) ||
      take(x => {
        const p = x.split('|');
        return p[0] === d && p[1] === s;
      });
    out.push({ t: to ? 'moved' : 'gone', a: g, b: to });
  }
  fresh.forEach(x => out.push({ t: 'new', a: '', b: x }));
  return out.sort((x, y) => ((x.a || x.b) < (y.a || y.b) ? -1 : 1));
}

const calWords = () => ({
  days: [1, 2, 3, 4, 5, 6, 7].map(i => weekdayName(i)),
  gone: t('does not take place'),
  fresh: t('new'),
  room: t('Room'),
  one: t('{c}: 1 change'),
  many: t('{c}: {n} changes'),
  more: t('+{n} more'),
});

/* “Thu 07.01 09:55 3GIG INFOR: does not take place” */
function calLine(x, w = calWords()) {
  const [d, s, , n] = (x.a || x.b).split('|'),
    head = `${w.days[weekdayOf(d) - 1]} ${d.slice(8)}.${d.slice(5, 7)} ${s ? s + ' ' : ''}${n}`;
  if (x.t === 'gone') return `${head}: ${w.gone}`;
  if (x.t === 'new') return `${head}: ${w.fresh}${x.b.split('|')[4] ? ' · ' + x.b.split('|')[4] : ''}`;
  const p = x.a.split('|'),
    q = x.b.split('|'),
    out = [];
  if (p[3] !== q[3]) out.push(q[3]);
  if (p[1] !== q[1] || p[2] !== q[2]) out.push(q[1] + (q[2] ? '–' + q[2] : ''));
  if (p[4] !== q[4]) out.push(`${w.room} ${q[4] || '—'}`);
  return `${head} → ${out.join(', ')}`;
}

function calNote(name, list, w = calWords()) {
  const l = list.map(x => calLine(x, w));
  return {
    title: (l.length === 1 ? w.one : w.many).replace('{c}', name).replace('{n}', l.length),
    body: l.slice(0, 5).join('\n') + (l.length > 5 ? '\n' + w.more.replace('{n}', l.length - 5) : ''),
    open: 'day:' + (list[0].a || list[0].b).slice(0, 10),
  };
}

const calBase = {
  get(k) {
    try {
      if (REMIND_NATIVE) return JSON.parse(window.SPAndroid.calBase(k) || 'null');
      return JSON.parse(localStorage.getItem('sp-cal-base-' + k) || 'null');
    } catch {
      return null;
    }
  },
  set(k, sigs) {
    try {
      if (REMIND_NATIVE) window.SPAndroid.calBaseSet(k, JSON.stringify(sigs));
      else localStorage.setItem('sp-cal-base-' + k, JSON.stringify(sigs));
    } catch {}
  },
};

const calLog = {
  all() {
    try {
      return (JSON.parse(localStorage.getItem('sp-cal-log') || '[]') || []).filter(
        x => x.date >= todayISO() && x.at > Date.now() - 10 * 864e5,
      );
    } catch {
      return [];
    }
  },
  add(k, list) {
    const old = calLog.all(),
      fresh = list
        .map(x => ({ k, at: Date.now(), date: (x.a || x.b).slice(0, 10), line: calLine(x) }))
        .filter(x => !old.some(o => o.k === k && o.line === x.line));
    try {
      localStorage.setItem('sp-cal-log', JSON.stringify([...fresh, ...old].slice(0, 40)));
    } catch {}
  },
};

/* a calendar was read: compare, remember, tell. Returns what changed */
function calSeen(k, text, { tell = false } = {}) {
  const now = calSigs(text);
  if (!now.length) return [];
  const list = calDiff(calBase.get(k), now, todayISO(), hm(nowMins()), CAL_AHEAD[k]);
  calBase.set(k, now);
  if (list.length) {
    calLog.add(k, list);
    const c = remindCfg();
    if (tell && c.on && c.cal) remindNow({ ...calNote(CALS[k].name, list), ch: 'cal' });
  }
  return list;
}

/* changes that Android found while the app was closed */
function calFromPhone() {
  if (!REMIND_NATIVE) return;
  try {
    const o = JSON.parse(window.SPAndroid.calFound() || '[]');
    o.forEach(x => calLog.add(x.k, x.list));
    if (o.length) calForce = true;
  } catch {}
}

function calChangesHtml() {
  const l = calLog.all();
  if (!l.length) return '';
  return `<div class="section-title cal-changes"><span class="grow">${t('Changes in the calendars')}</span><button class="btn xs ghost" data-a="calLogClear">${t('Seen')}</button></div><div class="list">${l
    .slice(0, 8)
    .map(
      x =>
        `<button class="list-row" data-a="calLogOpen" data-d="${x.date}"><span class="avatar sm" style="background:var(--warn-soft);color:var(--warn-text)">${icon('refresh', 'sm')}</span><div class="grow"><div class="title" style="white-space:normal">${esc(x.line)}</div><div class="sub">${esc(CALS[x.k]?.name || '')}</div></div></button>`,
    )
    .join('')}</div>`;
}

A.calLogClear = () => {
  try {
    localStorage.removeItem('sp-cal-log');
  } catch {}
  notifRefresh();
  renderTopbar();
};

A.calLogOpen = el => {
  closeMenu();
  remindOpen('day:' + el.dataset.d);
};
