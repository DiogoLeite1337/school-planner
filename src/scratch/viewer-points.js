/* Scratch viewer: points, more or less, for every opened project. The same checks as in the code review, made from the correct
   versions and the barème of the chosen test; nothing is stored. */
const sbExam = () => (SBX.examId && S.exams.find(e => e.id === SBX.examId)) || null;

const sbOutOf = () => +sbExam()?.maxPoints || SBX.outOf || G.max();

/* the tests of the class, the latest first */
const sbExams = () =>
  S.exams
    .filter(e => e.id === SBX.examId || (!e.archived && (!SBX.classId || e.classId === SBX.classId)))
    .sort((a, b) => (b.date || '9999').localeCompare(a.date || '9999'))
    .slice(0, 30);

/* who gets points: a folder is one student; files without folders belong together by their names → [{ id, name, records }] */
function sbWho() {
  const own = list => list.filter(r => r.project && (r.kind || 'own') === 'own');
  if (SBX.students.length) return SBX.students.map(s => ({ id: s.folder, name: s.folder, records: own(s.records) }));
  return [...skByName(SBX.loose, SBX.classId)].map(([name, records]) => ({ id: name, name, records: own(records) }));
}

const sbSolutions = () => sbSolFiles().map(f => sbSols.get(f.id)).filter(x => x?.project); // prettier-ignore

/* when one of these changes, the points are worked out again */
const sbPointsKey = () =>
  JSON.stringify([sbSolutions().map(x => x.id), sbExam()?.id, sbExam()?.bareme, sbOutOf(), sbAllRecords().map(r => [r.key, r.solId])]);

function sbPointsWork() {
  if (SBX.busy || !sbSolutions().length || !sbAllRecords().some(r => r.project)) return;
  const key = sbPointsKey();
  if (SBX.pts?.key === key) return;
  const pts = (SBX.pts = { key, checks: [], who: new Map(), files: new Map(), left: 1, all: 1, done: false });
  sbPointsRun(pts).catch(e => {
    if (SBX.pts !== pts) return;
    Object.assign(pts, { failed: errMsg(e), done: true });
    sbPointsShow();
  });
}

async function sbPointsRun(pts) {
  const gone = () => SBX.pts !== pts;
  let since = performance.now();
  const breathe = async () => {
    if (performance.now() - since < 30) return;
    sbPointsShow();
    await new Promise(done => setTimeout(done, 0)); // the page stays alive
    since = performance.now();
  };
  const crit = Array.isArray(sbExam()?.bareme) ? sbExam().bareme : [],
    outOf = sbOutOf(),
    people = sbWho(),
    sol = new Map();
  pts.all = pts.left = people.length + 1;
  for (const x of sbSolutions()) sol.set(skExName(x), skReady(await srReadShapes(x.project)));
  const steps = skSuggestSteps(sol, crit);
  for (let x = steps.next(); ; x = steps.next()) {
    if (gone()) return;
    if (x.done) {
      pts.checks = x.value;
      break;
    }
    await breathe();
  }
  pts.left--;
  for (const w of people) {
    const mine = new Map(), // exercise → { record, films }
      results = {};
    for (const r of w.records) {
      const s = sbSolutionFor(r),
        ex = s && skExName(s),
        had = mine.get(ex);
      if (!s || (had && sbShared(had.record.project, s.project) >= sbShared(r.project, s.project))) continue;
      mine.set(ex, { record: r, films: skReady(await srReadShapes(r.project), s.project) });
    }
    const films = new Map([...mine].map(([ex, x]) => [ex, x.films]));
    for (const c of pts.checks) {
      if (gone()) return;
      try {
        results[c.id] = skCheck(c, sol, films);
      } catch (e) {
        console.error(e);
        results[c.id] = { st: 'hand', got: [], cases: [] };
      }
      await breathe();
    }
    films.forEach(f => f.made.clear());
    pts.who.set(w.id, ckEstimatePoints({ crit, checks: pts.checks, results, outOf }));
    if (sol.size > 1)
      for (const [ex, x] of mine) {
        const checks = pts.checks.filter(c => c.ex === ex),
          lines = crit.filter(b => checks.some(c => c.crit === b.id));
        if (crit.length && !lines.length) continue;
        pts.files.set(
          x.record.key,
          ckEstimatePoints({ crit: lines, checks, results, outOf: roundStep((outOf * checks.length) / pts.checks.length) }),
        );
      }
    pts.left--;
  }
  if (gone()) return;
  pts.done = true;
  sbPointsShow();
}

/* ---------- on the page ---------- */
const sbPtsHtml = e => (e ? `<b>${ckGuessText(e)}</b>${e.low < e.high ? ` <small>${ckRange(e)}</small>` : ''}` : '—');

const sbWhoPoints = id => (SBX.pts?.who.has(id) ? sbPtsHtml(SBX.pts.who.get(id)) : SBX.pts?.done ? '—' : '…');

const sbFilePoints = r => {
  const e = SBX.pts?.files.get(r.key);
  return e ? ckGuessText(e) : SBX.pts?.done ? '—' : '…';
};

const sbPointsState = () => {
  const p = SBX.pts;
  if (!p) return '';
  if (!p.done) return ckPercent(p.left, p.all);
  if (p.failed) return `<div class="callout warn mb-12">${icon('alert', 'sm')}<div>${esc(p.failed)}</div></div>`;
  return `<p class="faint mb-12">${p.checks.length ? t('≈ is an estimate from what happens on the stage. “Correct” shows every line and lets you change the points.') : t('Nothing to suggest: nothing happens in the solution.')}</p>`;
};

/* the results arrive one after the other: only their places are written */
function sbPointsShow() {
  if (route.page !== 'scratch') return;
  const box = $('[data-sbptstate]');
  if (box) setHtml(box, sbPointsState());
  $$('[data-sbwho]').forEach(x => setHtml(x, sbWhoPoints(x.dataset.sbwho)));
  $$('[data-sbfile]').forEach(x => setHtml(x, sbFilePoints({ key: x.dataset.sbfile })));
}

/* test and maximum, in the toolbar */
function sbPointsTools() {
  if (!sbSolFiles().length) return '';
  const opt = (v, l) => `<option value="${esc(v)}" ${v === (SBX.examId || '') ? 'selected' : ''}>${esc(l)}</option>`;
  return `<select class="select-inline" data-c="sbExam" title="${t('The barème of this test gives the points')}">${opt('', t('Test…'))}${sbExams().map(e => opt(e.id, e.title + (e.date ? ' · ' + fmtShort(e.date) : ''))).join('')}${opt('__file', '+ ' + t('Barème from a file…'))}</select>${
    sbExam() ? '' : `<label class="row gap-4 ck-total">${t('Points in total')} <input class="ck-outof" type="text" inputmode="decimal" autocomplete="off" value="${esc(ptsText(sbOutOf()))}" data-c="sbOutOf"></label>`
  }${markViewSeg()}`;
} // prettier-ignore

C.sbExam = el => {
  if (el.value === '__file') {
    rerender();
    return examFromBareme({ classId: SBX.classId }, e => {
      SBX.examId = e.id;
      if (!SBX.classId) SBX.classId = e.classId;
      rerender();
    });
  }
  SBX.examId = el.value;
  if (sbExam() && !SBX.classId) SBX.classId = sbExam().classId;
  rerender();
};

C.sbOutOf = el => {
  const n = markNumber(el.value);
  if (n > 0) SBX.outOf = n;
  else toast(t('Enter a number'));
  rerender();
};

/* files without folders: who they belong to and the points */
function sbLooseTable() {
  const list = sbWho();
  const box = el('section', 'sb-overview');
  box.innerHTML = `<h2>Übersicht</h2><table><thead><tr><th>Name</th><th>Punkte (ungefähr)</th><th>Dateien</th></tr></thead><tbody>${list
    .map(w => `<tr><td>${esc(w.name)}</td><td data-sbwho="${esc(w.id)}">${sbWhoPoints(w.id)}</td><td>${w.records.map(r => `<span>${esc(r.name)}</span>`).join('')}</td></tr>`)
    .join('')}</tbody></table>`;
  return box;
} // prettier-ignore
