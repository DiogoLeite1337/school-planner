/* Gradebook workbook, class councils */

/* What stands in a cell for a mark: 45 · “45,5” · “42/60” · “75 %” → { points }, “abs” · “i” → { status }, empty → null,
   anything else → { unread } (it is named on the Import page, never dropped silently) */
function markOfCell(v, max) {
  if (typeof v === 'number') return isFinite(v) ? { points: v } : null;
  const s = cellStr(v)
    .replace(/\s*(p|pts?|punkte|points?)\.?$/i, '')
    .trim();
  if (!s || /^[-–—.]+$/.test(s) || /^#/.test(s)) return null; // “–”, #DIV/0!
  if (v instanceof Date || typeof v === 'boolean') return { unread: s };
  const dot = s.replace(',', '.').replace(/\s/g, '');
  if (/^[+-]?\d*\.?\d+$/.test(dot)) return { points: +dot };
  const part = dot.replace(/,/g, '.').match(/^(\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?)|%)$/);
  if (part) return part[2] === '0' ? { unread: s } : { points: pts2((+part[1] / (+part[2] || 100)) * max) };
  const p = parseScoreInput(s, max);
  return p && ['absent', 'ill'].includes(p.status) ? { status: p.status } : { unread: s };
}

const GB_LAST = /^(last ?name|nom( de famille)?|name|nachname|familienname)$/,
  GB_FIRST = /^(first ?name|pr[ée]nom|vorname)$/,
  GB_TEST =
    /^(tests?|devoirs?|pr[üu]fung|klassenarbeit|ka|ds|contr[ôo]le|[ée]preuve|interro\w*|examen?|exam)\s*(n[°o.]\s*)?\d*\s*(\(?\s*\/\s*(\d+)\s*\)?)?$/i;

/* “TRIMESTER 1”, “1er trimestre”, “2. Semester”, “1. Halbjahr” → T1, S2, S1 */
function periodOfTitle(low) {
  const no = rx => (low.match(new RegExp(`(?:${rx})\\s*([1-3])\\b`)) || low.match(new RegExp(`\\b([1-3])\\s*(?:\\.|er|re|e|ère|ème|st|nd|rd)?\\s*(?:${rx})`)) || [])[1]; // prettier-ignore
  const half = no('semest(?:er|re)|halbjahr');
  if (half) return 'S' + half;
  const third = no('trimest(?:er|re)');
  return third ? 'T' + third : '';
}

function parseGradebookSheet(sh) {
  const rows = sh.rows;
  let cls = '',
    subject = '',
    teacher = '';
  rows.slice(0, 6).forEach(r =>
    (r || []).forEach((c, i) => {
      const s = cellStr(c).toLowerCase();
      const next = () => cellStr(r.slice(i + 1).find(x => cellStr(x)) ?? '');
      if (/^class( name)?:|^classe ?:|^klasse ?:/.test(s)) cls = next();
      if (/^subject:|^mati[eè]re ?:|^fach ?:/.test(s)) subject = next();
      if (/^teacher:|^enseignant ?:|^lehrer/.test(s)) teacher = next();
    }),
  );
  cls ||= sh.name;
  const blocks = [];
  let period = '',
    maxPts = 60,
    i = 0,
    semester = false;
  while (i < rows.length) {
    const txt = rowText(rows[i]);
    const low = txt.toLowerCase();
    const per = periodOfTitle(low);
    if (/year-end|annual|jahres|bilan annuel|summary/i.test(txt) && !/test|competenc|kompetenz/i.test(low.replace(/summary/, ''))) {
      period = 'END';
    } else if (per) {
      period = per;
      if (per[0] === 'S') semester = true;
    }
    const head = (rows[i] || []).map(c => cellStr(c));
    const iLast = colOf(head, GB_LAST),
      iFirst = colOf(head, GB_FIRST);
    const mx = !(iLast >= 0 && iFirst >= 0) && txt.match(/\(\s*\/\s*(\d+)\s*\)/); // “TEST SCORES (/60)” above the headings, not “Test 2 (/30)” in them
    if (mx) maxPts = +mx[1];
    if (iLast >= 0 && iFirst >= 0) {
      if (period === 'END' || colOf(head, /^t1 final|^s1 final|annual/) >= 0) {
        i++;
        continue;
      }
      const p = period || (semester ? 'S1' : 'T1');
      const cols = head.map((h, j) => ({ h, j })).filter(x => x.h);
      const tests = cols.filter(x => GB_TEST.test(x.h)).map(x => ({ ...x, max: +x.h.match(GB_TEST)[4] || maxPts }));
      const comps = cols.filter(x => /\(\s*\d+(?:[.,]\d+)?\s*p\s*\)/i.test(x.h));
      const iRaw = colOf(head, /raw avg|moyenne|average|durchschnitt/),
        iApp = colOf(head, /^application/),
        iCond = colOf(head, /^conduite|^conduct|^betragen/),
        iCom = colOf(head, /comment|remarque|bemerkung/),
        iId = colOf(head, /student id|^id$|matricule/);
      const studs = [];
      let j = i + 1;
      for (; j < rows.length; j++) {
        const r = rows[j] || [];
        const last = cellStr(r[iLast]),
          first = cellStr(r[iFirst]);
        /* the next table begins. A remark such as “bon trimestre” in the row of a student does not end the list */
        if (GB_FIRST.test(first.toLowerCase())) break;
        if (!last || !first) {
          if (/trimest|semest|halbjahr|year-end|student info/i.test(rowText(r))) break;
          if (!last && !first && !cellStr(r[iId])) {
            if (studs.length && rows.slice(j, j + 3).every(x => !cellStr((x || [])[iLast]))) break;
          }
          continue;
        }
        const same = studs.filter(s => normName(s.last + ' ' + s.first) === normName(last + ' ' + first)).length;
        studs.push({
          nth: same,
          last,
          first,
          tests: tests.map(x => markOfCell(r[x.j], x.max)),
          comps: comps.map(x => markOfCell(r[x.j], 0)?.points ?? null),
          raw: markOfCell(r[iRaw], maxPts)?.points ?? null,
          app: markOfCell(r[iApp], 0)?.points ?? null,
          cond: iCond >= 0 ? cellStr(r[iCond]) : '',
          comment: iCom >= 0 ? cellStr(r[iCom]) : '',
          row: j,
        });
      }
      // row / column positions are kept for filling the workbook back in (workbook-fill.js)
      const iAbs = colOf(head, /^absen|^abwesen/);
      blocks.push({
        head: i,
        at: { tests: tests.map(x => x.j), comps: comps.map(x => x.j), app: iApp, cond: iCond, com: iCom, abs: iAbs, raw: iRaw },
        period: p,
        max: maxPts,
        tests: tests.map(x => x.h),
        maxes: tests.map(x => x.max),
        comps: comps.map(x => {
          const mm = x.h.match(/\(\s*(\d+(?:[.,]\d+)?)\s*p\s*\)/i);
          return {
            label: x.h
              .replace(/\s*\(.*$/s, '')
              .replace(/\s+/g, ' ')
              .trim(),
            pts: +mm[1].replace(',', '.'),
          };
        }),
        studs,
      });
      i = j;
      continue;
    }
    i++;
  }
  return { cls, subject, teacher, semester, blocks };
}

function gradebookFragment(sheets) {
  const fr = newFrag('gradebook');
  let teacher = '';
  sheets.forEach(sh => {
    const g = parseGradebookSheet(sh);
    if (!g.blocks.some(b => b.studs.length && (b.tests.length || b.comps.length || b.at.raw >= 0))) return; // only names: a class list
    teacher ||= g.teacher;
    const ck = g.cls;
    const first = g.blocks.find(b => b.studs.length);
    const prog = programmeFor({ name: ck });
    const cdef = {
      key: ck,
      name: ck,
      subject: g.subject,
      periodType: g.semester ? 'semester' : 'trimester',
      programme: prog?.id || '',
      language: prog?.lang === 'de' ? 'Deutsch' : prog?.lang === 'fr' ? 'Français' : '',
    };
    if (prog?.minTests) cdef.mandatoryExams = prog.minTests[cdef.periodType] || 0;
    const compSplit = {};
    g.blocks.forEach(b => {
      if (b.comps.length) compSplit[b.period] = b.comps.map((c, i) => `K${i + 1}:${c.pts}`).join(', ');
    });
    if (Object.keys(compSplit).length) cdef.competencesByPeriod = compSplit;
    fr.classes.push(cdef);
    first.studs.forEach((s, i) => fr.students.push({ class: ck, last: s.last, first: s.first, nth: s.nth, order: i }));
    g.blocks.forEach(b => {
      const who = s => ({ last: s.last, first: s.first, nth: s.nth });
      b.studs.forEach(s =>
        s.tests.forEach((m, ti) => {
          if (m?.unread) fr.unread.push(`${ck} · ${b.period} · ${b.tests[ti]} · ${s.last} ${s.first}: “${m.unread}”`);
          else if (m?.points > b.maxes[ti] || m?.points < 0)
            fr.unread.push(`${ck} · ${b.period} · ${b.tests[ti]} · ${s.last} ${s.first}: ${numText(m.points)} / ${b.maxes[ti]}`);
        }),
      );
      b.tests.forEach((h, ti) => {
        const res = b.studs.map(s => ({ ...who(s), ...s.tests[ti] })).filter(r => r.points != null || r.status);
        if (res.length)
          fr.exams.push({
            class: ck,
            period: b.period,
            title: `${b.period} · ${h.replace(/\s*\(?\s*\/.*$/, '')}`,
            maxPoints: b.maxes[ti],
            key: `gb:${ck}:${b.period}:${h}`,
            results: res,
          });
      });
      if (!b.tests.some((h, ti) => b.studs.some(s => s.tests[ti] != null))) {
        const res = b.studs.filter(s => s.raw != null).map(s => ({ ...who(s), points: s.raw }));
        if (res.length)
          fr.exams.push({
            class: ck,
            period: b.period,
            title: `${b.period} · ${t('Grade (imported average)')}`,
            maxPoints: b.max,
            key: `gb:${ck}:${b.period}:avg`,
            results: res,
            note: t('The workbook had no single test marks for this period, only the average.'),
          });
      }
      if (b.comps.length) {
        const res = b.studs
          .filter(s => s.comps.some(v => v != null))
          .map(s => ({ ...who(s), criteria: Object.fromEntries(b.comps.map((c, i) => ['K' + (i + 1), s.comps[i]])) }));
        if (res.length)
          fr.exams.push({
            class: ck,
            period: b.period,
            title: `${b.period} · ${t('Competences')}`,
            maxPoints: sum(b.comps.map(c => c.pts)),
            bareme: b.comps.map((c, i) => ({
              id: 'K' + (i + 1),
              label: 'K' + (i + 1) + ' ' + c.label.slice(0, 50),
              max: c.pts,
              comp: 'K' + (i + 1),
            })),
            key: `gb:${ck}:${b.period}:comp`,
            results: res,
          });
      }
      b.studs.forEach(s => {
        if (s.app != null || s.cond) fr.adjustments.push({ class: ck, ...who(s), period: b.period, value: s.app, conduite: s.cond });
      });
    });
  });
  if (teacher)
    fr.settings.teacherName = teacher.replace(
      /^([A-ZÀ-Þ' -]+)\s+(.+)$/,
      (m, l, f) =>
        f +
        ' ' +
        l
          .split(' ')
          .map(w => w[0] + w.slice(1).toLowerCase())
          .join(' '),
    );
  return fr;
}

/* ---------- Class councils (Calendrier des conseils de classe) ---------- */
function councilFragment(sheets) {
  const fr = newFrag('councils');
  sheets.forEach(sh => {
    const h = findHeader(sh.rows, [/^(classe|class|klasse)$/, /conseil|council|date/]);
    if (h < 0) return;
    const head = sh.rows[h].map(cellStr);
    const iC = colOf(head, /^(classe|class|klasse)$/),
      iD = colOf(head, /date du conseil|^date$|council|konferenz/),
      iT = colOf(head, /heure|time|uhrzeit/),
      iR = colOf(head, /salle|room|raum/),
      iL = colOf(head, /limite|deadline|notes|frist/);
    sh.rows.slice(h + 1).forEach(r => {
      const cls = cellStr(r[iC]);
      const date = cellDate(r[iD]);
      if (!cls || !date) return;
      const time = cellTime(r[iT]),
        room = cellStr(r[iR]);
      const dl = iL >= 0 ? r[iL] : null;
      fr.events.push({
        class: cls,
        key: `council:${normClass(cls)}:${date}`,
        kind: 'council',
        title: t('Class council {c}', { c: cls }),
        date,
        time,
        room,
      });
      const dd = cellDate(dl);
      if (dd)
        fr.tasks.push({
          done: dd < todayISO(),
          class: cls,
          key: `council-grades:${normClass(cls)}:${dd}`,
          title: t('Enter the grades for {c} (class council {d})', { c: cls, d: fmtShort(date) }),
          due: dd,
          dueTime: cellTime(dl),
          priority: 'high',
          category: 'admin',
          notes: t('Deadline from the class council calendar. Council: {d} {t}, room {r}.', { d: fmtDate(date), t: time, r: room }),
        });
      if (!fr.classes.some(c => c.key === cls)) fr.classes.push({ key: cls, name: cls, onlyMatch: true });
    });
  });
  return fr;
}
