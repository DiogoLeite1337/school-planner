/* Undo and redo.

   Undo and redo for everything that is saved.
   Before every save syncStamp() (sync/merge.js) compares each item with its last saved text. The items that differ make
   one step here: key → [text before, text after]. Undo puts the old texts back, redo the new ones; items that another
   device changed in the meantime leave the steps, so its work is never undone. Kept until the app is closed. */
const HIST = { undo: [], redo: [], off: false, max: 60 };

/* not a change of the teacher's data: how pages look, when something ran, passwords */
const HIST_SETTINGS = new Set([
  'theme',
  'language',
  'uiStyle',
  'view',
  'viewMobile',
  'showWeekend',
  'sidebarCollapsed',
  'pageHints',
  'activeYear',
  'lastExport',
  'lastLinkedWrite',
  '_linkedName',
  'untisSyncedAt',
  'ifenSyncedAt',
  'crypt',
  'notify',
  'onboarded',
  'setupDismissed',
]);

function histIgnores(coll, id, a, b) {
  if (coll === 'notified.' || coll === 'pickerHistory.') return true;
  if (coll === 'settings.') return HIST_SETTINGS.has(id);
  if (coll === 'examResults' && a === undefined) {
    const r = JSON.parse(b);
    return r.status === 'pending' && r.points == null && !r.comment && !Object.keys(r.criteria || {}).length;
  } // an empty line made by opening a test
  if (coll === 'exams' && a !== undefined && b !== undefined) {
    const x = JSON.parse(a),
      y = JSON.parse(b);
    if (!x.flow) {
      x.flow = { steps: {} };
      const f = y.flow || { steps: {} };
      y.flow = f;
      return JSON.stringify(Object.entries(x).sort()) === JSON.stringify(Object.entries(y).sort());
    }
  }
  return false;
}

const histSplit = k => {
  const i = k.indexOf(SYNC_SEP);
  return [k.slice(0, i), k.slice(i + SYNC_SEP.length)];
};

/* called by syncStamp with the texts before and after */
function histNote(before, after) {
  if (HIST.off) return;
  const ch = new Map();
  let real = false;
  const put = (k, a, b) => {
    ch.set(k, [a, b]);
    if (!real && !histIgnores(...histSplit(k), a, b)) real = true;
  };
  for (const [k, v] of after) {
    const o = before.get(k);
    if (o !== v) put(k, o, v);
  }
  for (const [k, v] of before) if (!after.has(k)) put(k, v, undefined);
  if (!real) return;
  // choosing another school year is no change of data, but it goes back together with “new school year”
  for (const [k, [a, b]] of ch) if (histSplit(k)[1] !== 'activeYear' && histIgnores(...histSplit(k), a, b)) ch.delete(k);
  HIST.undo.push({ ch });
  if (HIST.undo.length > HIST.max) HIST.undo.shift();
  HIST.redo = [];
  histButtons();
}

/* the data was replaced: by another device (only its items leave the steps) or by a backup (all steps go) */
function histReplaced(before, after, merged) {
  if (!merged || !before || !after) {
    HIST.undo = [];
    HIST.redo = [];
    return histButtons();
  }
  const other = new Set();
  for (const [k, v] of after) if (before.get(k) !== v) other.add(k);
  for (const k of before.keys()) if (!after.has(k)) other.add(k);
  if (!other.size) return;
  for (const s of ['undo', 'redo'])
    HIST[s] = HIST[s].filter(e => {
      for (const k of other) e.ch.delete(k);
      return e.ch.size;
    });
  histButtons();
}

/* the old content goes into the same object: a form or a page that has it in its hands does not write into a copy */
function histInto(o, v) {
  if (!o || !v || typeof o !== 'object' || Array.isArray(o)) return v;
  Object.keys(o).forEach(k => delete o[k]);
  return Object.assign(o, v);
}

/* put the texts of one side (0 = before, 1 = after) into the data */
function histApply(e, side) {
  const colls = new Map();
  for (const [k, pair] of e.ch) {
    const [coll, id] = histSplit(k),
      text = pair[side];
    if (coll.endsWith('.')) {
      const o = (S[coll.slice(0, -1)] ||= {});
      if (text === undefined) delete o[id];
      else o[id] = JSON.parse(text);
    } else {
      if (!colls.has(coll)) colls.set(coll, new Map());
      colls.get(coll).set(id, text);
    }
  }
  for (const [c, items] of colls) {
    const out = [];
    for (const r of S[c] || []) {
      const id = syncKeyOf(c, r);
      if (!items.has(id)) {
        out.push(r);
        continue;
      }
      const x = items.get(id);
      items.delete(id);
      if (x !== undefined) out.push(histInto(r, JSON.parse(x)));
    }
    items.forEach(x => {
      if (x !== undefined) out.push(JSON.parse(x));
    });
    S[c] = out;
  }
  /* no normalize() here: these texts were valid data a moment ago, and tidying up now would be a change nobody can undo */
  HIST.off = true;
  try {
    syncStamp();
  } finally {
    HIST.off = false;
  }
  applyTheme();
  commit();
}

/* what a step was about: “Task · Print copies”, “Marks”, “12 entries” */
function histLabel(e) {
  const NAMES = {
    tasks: t('Task'),
    lessons: t('Lesson'),
    exams: t('Test'),
    examResults: t('Marks'),
    assignments: t('Hand-in'),
    notes: t('Note'),
    files: t('File'),
    classes: t('Class'),
    students: t('Student'),
    plans: t('Year plan'),
    dossier: t('Document'),
    training: S.settings.trainingLabel || t('Training'),
    timetable: t('Timetable'),
    customDays: t('Calendar'),
    'settings.': t('Settings'),
    adjustments: t('Marks'),
    reviews: t('Code review'),
  };
  const ks = [...e.ch];
  const rank = Object.keys(NAMES);
  const main = ks
    .map(([k, p]) => ({ c: histSplit(k)[0], p }))
    .sort((a, b) => ((rank.indexOf(a.c) + 99) % 99) - ((rank.indexOf(b.c) + 99) % 99))[0];
  const r = main.c.endsWith('.') ? null : JSON.parse(main.p[1] ?? main.p[0]);
  const name = r && typeof r === 'object' ? r.title || r.topic || r.name || '' : '';
  const same = ks.filter(([k]) => histSplit(k)[0] === main.c).length;
  const kind = NAMES[main.c] || t('Change');
  return same > 1 && !['examResults', 'settings.'].includes(main.c) ? `${kind} (${same})` : kind + (name ? ' · ' + name : '');
}

/* the step just made by an action, for the Undo button of its message */
function histTake() {
  const n = HIST.undo[HIST.undo.length - 1];
  syncStamp();
  const e = HIST.undo[HIST.undo.length - 1];
  return e !== n ? e : null;
}

function histUndo(e = null) {
  if (!e) {
    syncStamp();
    e = HIST.undo[HIST.undo.length - 1];
  }
  if (!e || !HIST.undo.includes(e)) return;
  HIST.undo.splice(HIST.undo.indexOf(e), 1);
  HIST.redo.push(e);
  const what = histLabel(e);
  histApply(e, 0);
  histButtons();
  toast(t('Undone: {x}', { x: what }), { id: 'hist' });
}

function histRedo() {
  syncStamp();
  const e = HIST.redo.pop();
  if (!e) return;
  HIST.undo.push(e);
  const what = histLabel(e);
  histApply(e, 1);
  histButtons();
  toast(t('Done again: {x}', { x: what }), { id: 'hist' });
}

function histButtons() {
  const u = $('#undoBtn'),
    r = $('#redoBtn');
  if (!u) return;
  u.disabled = !HIST.undo.length;
  r.disabled = !HIST.redo.length;
}

A.undo = () => histUndo();
A.redo = () => histRedo();

document.addEventListener('keydown', e => {
  if (
    !(e.ctrlKey || e.metaKey) ||
    e.altKey ||
    modalStack.length ||
    ['input', 'textarea', 'select'].includes((e.target.tagName || '').toLowerCase()) ||
    e.target.isContentEditable
  )
    return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) {
    e.preventDefault();
    histUndo();
  } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
    e.preventDefault();
    histRedo();
  }
});

/* a message with an Undo button for what was just done (call it right after the change, before or after commit) */
function toastUndo(msg, opts = {}) {
  const e = histTake();
  toast(msg, e ? { ...opts, action: t('Undo'), onAction: () => histUndo(e) } : opts);
}
