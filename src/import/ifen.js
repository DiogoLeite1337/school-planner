/* MyIFEN calendar, form “Validation du parcours” */
function ifenFragment(text, source = 'MyIFEN') {
  const fr = newFrag('ifen');
  const today = todayISO();
  const items = parseIcs(text);
  const live = items.filter(x => !/CANCELLED/i.test(x.status || ''));
  /* what the calendar covers and which sessions are in it: one that has gone is marked (applyIfenLessons) */
  const days = live.map(x => x.date).sort();
  fr.ifenSeen = { from: days[0], to: days.at(-1), uids: new Set(live.map(x => x.uid)) };
  live.forEach(x => {
    const code =
      (x.summary.match(/\b(ES-[A-Z0-9]+-[A-Z0-9-]+|FC-[\w-]+)/i) || x.description.match(/\b(ES-[A-Z0-9]+-[A-Z0-9-]+)/i) || [])[1] || '';
    const info = ifenCodeInfo(code);
    const mod = info?.mod || '';
    const o2 = refData().sessions.find(s => s[0] === x.date && s[1] === mod);
    const clean = x.summary
      .replace(/\s*\(?(ES-[A-Z0-9-]+|FC-[\w-]+)\)?\s*[-–:]?\s*/i, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const extra = ((clean.match(/Groupe\s+[A-Z]\w*\s*-\s*([^()]+?)\s*\)?$/i) || [])[1] || '').replace(/^Groupe\s+\w+$/i, '').trim();
    const title = o2
      ? `${o2[2]} · ${o2[3]}`
      : info && mod !== 'REP'
        ? `${mod} · ${info.name}${extra && !/employ|luxemb/i.test(extra) ? ' — ' + extra : ''}`
        : clean || x.summary;
    if (x.endDate > x.date && x.end === '00:00') x.endDate = addDaysISO(x.endDate, -1);
    const multi = x.endDate && x.endDate > x.date;
    const long = !x.allDay && x.start && x.end && mins(x.end) - mins(x.start) > 8 * 60;
    const key = `${x.date}|${x.start || ''}|${code || clean.slice(0, 24)}`;
    if (x.allDay || multi || long) {
      const due = x.endDate || x.date;
      const w2 = info ? o2Window(mod, due) : null;
      const wt = w2
        ? w2[2]
        : info && mod !== 'REP'
          ? `${mod} · ${extra && !/employ|luxemb/i.test(extra) ? extra : info.name}`
          : clean || x.summary;
      const o2note =
        w2 && w2[1] !== due
          ? t('Parcours (O2): {d}. MyIFEN closes on {m} — the earlier date counts.', { d: fmtDate(w2[1]), m: fmtDate(due) })
          : '';
      fr.training.push({
        key: 'ifen-dl:' + (x.hasUid ? x.uid : `${key}|${due}|${extra}`),
        type: 'deadline',
        title: `${wt} — ${t('online, until {d}', { d: fmtShort(due) })}`,
        extra: w2 ? w2[2] : extra,
        o2Due: w2 ? w2[1] : '',
        date: due,
        status: due < today ? 'done' : 'planned',
        notes: [
          t('Open from {a} to {b}.', {
            a: fmtShort(x.date) + (x.start ? ' ' + x.start : ''),
            b: fmtShort(due) + (x.end ? ' ' + x.end : ''),
          }),
          o2note,
          x.location,
          x.description,
        ]
          .filter(Boolean)
          .join('\n\n'),
        code,
        module: mod,
      });
      return;
    }
    fr.ifenLessons.push({
      key,
      uid: x.hasUid ? x.uid : '',
      date: x.date,
      start: x.start,
      end: x.end || hm(mins(x.start) + 60),
      title,
      location: x.location,
      description: x.description,
      code,
      module: mod,
      tentative: /TENTATIVE/i.test(x.status || ''),
    });
  });
  fr.source = source;
  return fr;
}

/* ---------- "Validation du parcours de formation au choix" (.docx) ---------- */
function choiceFragment(text) {
  const fr = newFrag('choice');
  const today = todayISO();
  const blocks = text.split(/(?=FC-\d)/).filter(b => /^FC-[\w-]+/.test(b));
  blocks.forEach(b => {
    const m = b.match(/(FC-[\w-]+)\s*[·•-]\s*([^\n(]+?)\s*\((\d+(?:[.,]\d+)?)\s*h/i);
    if (!m) return;
    const [, code, name, hTot] = m;
    const total = +hTot.replace(',', '.');
    const sess = [...b.matchAll(/(\d{2})\/(\d{2})\/(\d{4})\s+de\s+(\d{1,2})h(\d{2})\s+[àa]\s+(\d{1,2})h(\d{2})/g)].map(x => ({
      date: `${x[3]}-${x[2]}-${x[1]}`,
      start: `${pad2(x[4])}:${x[5]}`,
      end: `${pad2(x[6])}:${x[7]}`,
    }));
    const win = b.match(/Du\s+\w+\s+(\d{2})\/(\d{2})\/(\d{4})\s+au\s+\w+\s+(\d{2})\/(\d{2})\/(\d{4})/i);
    const link = (b.match(/https?:\/\/\S+/) || [''])[0].replace(/[)\]*]+$/, '');
    let used = 0;
    sess.forEach((s, i) => {
      const h = round1((mins(s.end) - mins(s.start)) / 60);
      used += h;
      fr.training.push({
        key: `choice:${code}:${s.date}:${s.start}`,
        type: 'course',
        title: `${code} · ${name.trim()}`,
        date: s.date,
        start: s.start,
        end: s.end,
        hours: h,
        status: s.date < today ? 'done' : 'planned',
        choice: true,
        code,
        notes: [t('Training of your choice ({h} h in total).', { h: total }), link].filter(Boolean).join('\n'),
      });
      void i;
    });
    if (win) {
      const due = `${win[6]}-${win[5]}-${win[4]}`;
      const rest = round1(Math.max(0, total - used));
      fr.training.push({
        key: `choice:${code}:online`,
        type: 'course',
        title: `${code} · ${name.trim()} — ${t('online part')}`,
        date: due,
        start: '',
        end: '',
        hours: rest,
        status: due < today ? 'done' : 'planned',
        choice: true,
        code,
        notes: t('Online part from {a} to {b}.', { a: fmtShort(`${win[3]}-${win[2]}-${win[1]}`), b: fmtShort(due) }),
      });
    } else if (!sess.length)
      fr.training.push({
        key: `choice:${code}`,
        type: 'course',
        title: `${code} · ${name.trim()}`,
        date: today,
        hours: total,
        status: 'planned',
        choice: true,
        code,
      });
  });
  const totalM = text.match(/Total des formations au choix\s*:\s*(\d+)\s*heures?/i),
    minM = text.match(/minimum requis[^:]*:\s*(\d+)\s*h/i);
  if (minM) fr.settings.choiceTarget = +minM[1];
  const hand = /avant le début des vacances de No[ëe]l/i.test(text);
  if (hand) {
    const xmas =
      HOLIDAYS.find(h => h.id.startsWith('xmas') && h.start > todayISO().slice(0, 4) + '-09-01') || HOLIDAYS.find(h => h.id === 'xmas26');
    fr.dossier.push({
      key: 'choice-form',
      title: t('Validation of the chosen training path (signed by tutor and director)'),
      due: addDaysISO(xmas.start, -1),
      status: 'todo',
      notes: t('Hand the form in at the secretariat before the Christmas holidays ({h} h planned).', { h: totalM ? totalM[1] : '' }),
    });
  }
  const cp = text.match(/conseiller p[ée]dagogique[^\n]*\n+\s*([A-ZÀ-Þ][^\n]{3,40})\n/i);
  if (cp) {
    const n = cp[1].trim().split(/\s+/);
    fr.settings.tutorName = n.length === 2 ? `${n[1]} ${n[0]}` : cp[1].trim();
  }
  return fr;
}
