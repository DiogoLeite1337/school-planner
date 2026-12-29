/* Combines the data of two devices, entry by entry.

   Merge sync — the data of two devices is combined item by item, never one copy replacing the other.
   Every lesson, task, mark, note, document… has a key. S.syncMeta remembers when each item last
   changed (t) and when items were deleted (del), on whichever device that happened:
     · an item only one side has            → kept (unless the other side deleted it later)
     · an item changed on one side only     → that version
     · an item changed on both sides        → the newer version (a version snapshot is saved first)
     · a deletion                           → wins only if it is newer than the other side's last change
   Used by the sync folder (Syncthing, OneDrive…), Syncthing's conflict copies and the QR phone transfer. */
const SYNC_OBJECTS = ['settings', 'seating', 'pickerHistory', 'notified'];
const SYNC_DEL_DAYS = 180; // deletion marks are forgotten after half a year
const SYNC_SEP = '\u0001';

function syncKeyOf(coll, r) {
  if (r == null || typeof r !== 'object') return 'v:' + String(r);
  if (r.id != null && r.id !== '') return String(r.id);
  switch (coll) {
    case 'examResults':
      return r.examId + '|' + r.studentId;
    case 'adjustments':
      return [r.classId, r.studentId, r.subjectId, r.period, ...(r.year ? [r.year] : [])].join('|');
    case 'years':
      return 'y:' + r.name;
    case 'slotExceptions':
      return r.slotId + '|' + r.date;
  }
  return 'h:' + hashText(JSON.stringify(r));
}

const syncColls = st => ARRAY_KEYS.filter(k => Array.isArray(st[k]));

/* every item of a data set → its text */
function syncIndex(st) {
  const ix = new Map();
  for (const c of syncColls(st)) for (const r of st[c]) ix.set(c + SYNC_SEP + syncKeyOf(c, r), JSON.stringify(r));
  for (const o of SYNC_OBJECTS)
    if (st[o] && typeof st[o] === 'object') for (const [k, v] of Object.entries(st[o])) ix.set(o + '.' + SYNC_SEP + k, JSON.stringify(v));
  return ix;
}

function syncMetaOf(st) {
  const m = st.syncMeta && typeof st.syncMeta === 'object' ? st.syncMeta : (st.syncMeta = {});
  if (!m.t || typeof m.t !== 'object') m.t = {};
  if (!m.del || typeof m.del !== 'object') m.del = {};
  return m;
}

/* ---------- change times: counted before every save ---------- */
let syncLast = null; // the items as they were at the last save or load on this device

function syncReindex(merged = false) {
  const old = syncLast;
  syncLast = S ? syncIndex(S) : null;
  histReplaced(old, syncLast, merged);
}

function syncStamp() {
  if (!S) return;
  const ix = syncIndex(S);
  const m = syncMetaOf(S);
  if (!syncLast) {
    syncLast = ix;
    return;
  }
  const now = Date.now();
  /* always later than what was known about the entry: the clock of the other device may be some minutes ahead, and an edit made here
     after its change arrived is still the newer one */
  const later = k => Math.max(now, (m.t[k] || 0) + 1, (m.del[k] || 0) + 1);
  for (const [k, v] of ix)
    if (syncLast.get(k) !== v) {
      m.t[k] = later(k);
      delete m.del[k];
    }
  for (const k of syncLast.keys())
    if (!ix.has(k)) {
      m.del[k] = later(k);
      delete m.t[k];
    }
  const old = now - SYNC_DEL_DAYS * 864e5;
  for (const [k, v] of Object.entries(m.del)) if (v < old) delete m.del[k];
  const before = syncLast;
  syncLast = ix;
  histNote(before, ix); // undo / redo (history.js)
}

/* The teacher goes back to an older copy (a version, a backup file, a day of the folder). What is different counts as changed now: the other
   devices take the older content over, instead of bringing back what was just undone. The password for backups stays as it is. */
function goBackTo(next) {
  syncStamp();
  const old = syncMetaOf(S),
    crypt = cryptOn() && S.settings.crypt;
  const m = syncMetaOf(next);
  for (const [k, v] of Object.entries(old.t)) if (!(m.t[k] > v)) m.t[k] = v;
  for (const [k, v] of Object.entries(old.del)) if (!(m.del[k] > v)) m.del[k] = v;
  if (crypt) next.settings.crypt = crypt;
  S = next;
  syncStamp();
}

const syncAt = {
  get: () => {
    try {
      return +localStorage.getItem('sp-sync-at') || 0;
    } catch {
      return 0;
    }
  },
  set: v => {
    try {
      localStorage.setItem('sp-sync-at', String(v));
    } catch {}
  },
};

/* ---------- the merge itself (pure: no side effects) ---------- */
/* since / sinceRemote: when each side last synced, each by its own clock (device clocks can differ by a few seconds) */
function mergeStates(local, remote, { preferRemote = false, since = 0, sinceRemote = 0 } = {}) {
  const ml = syncMetaOf(JSON.parse(JSON.stringify({ syncMeta: local.syncMeta || {} }))),
    mr = syncMetaOf(JSON.parse(JSON.stringify({ syncMeta: remote.syncMeta || {} })));
  const out = JSON.parse(JSON.stringify(local));
  const meta = { t: {}, del: {} };
  const st = { fromRemote: 0, newRemote: 0, delRemote: 0, fromLocal: 0, onlyLocal: 0, delLocal: 0, same: 0, both: [] };
  const setT = (k, v) => {
    if (v) meta.t[k] = v;
  };
  function one(k, l, r, hasL, hasR) {
    const tl = ml.t[k] || 0,
      tr = mr.t[k] || 0,
      dl = ml.del[k] || 0,
      dr = mr.del[k] || 0;
    if (hasL && hasR) {
      if (JSON.stringify(l) === JSON.stringify(r)) {
        st.same++;
        setT(k, Math.max(tl, tr));
        return l;
      }
      const useR = tr > tl || (tr === tl && preferRemote);
      if (tl !== tr && tl > since && tr > sinceRemote) st.both.push({ k, kept: useR ? 'remote' : 'local' }); // changed on both devices since they last met (same time = the same change, only filled-in defaults differ)
      setT(k, Math.max(tl, tr));
      if (useR) {
        st.fromRemote++;
        return r;
      }
      st.fromLocal++;
      return l;
    }
    if (hasL) {
      if (dr && dr >= tl) {
        st.delRemote++;
        meta.del[k] = dr;
        return undefined;
      }
      st.onlyLocal++;
      setT(k, tl);
      return l;
    }
    if (hasR) {
      if (dl && dl >= tr) {
        st.delLocal++;
        meta.del[k] = dl;
        return undefined;
      }
      st.newRemote++;
      setT(k, tr);
      return r;
    }
    return undefined;
  }
  for (const c of new Set([...syncColls(local), ...syncColls(remote)])) {
    const L = local[c] || [],
      R = remote[c] || [];
    const lm = new Map(L.map(r => [syncKeyOf(c, r), r])),
      rm = new Map(R.map(r => [syncKeyOf(c, r), r]));
    const res = [];
    for (const key of lm.keys()) {
      const v = one(c + SYNC_SEP + key, lm.get(key), rm.get(key), true, rm.has(key));
      if (v !== undefined) res.push(v);
    }
    for (const key of rm.keys())
      if (!lm.has(key)) {
        const v = one(c + SYNC_SEP + key, undefined, rm.get(key), false, true);
        if (v !== undefined) res.push(v);
      }
    out[c] = JSON.parse(JSON.stringify(res));
  }
  for (const o of SYNC_OBJECTS) {
    const L = local[o] && typeof local[o] === 'object' ? local[o] : {},
      R = remote[o] && typeof remote[o] === 'object' ? remote[o] : {};
    const res = {};
    for (const key of new Set([...Object.keys(L), ...Object.keys(R)])) {
      const v = one(o + '.' + SYNC_SEP + key, L[key], R[key], key in L, key in R);
      if (v !== undefined) res[key] = JSON.parse(JSON.stringify(v));
    }
    out[o] = res;
  }
  for (const [k, v] of [...Object.entries(ml.del), ...Object.entries(mr.del)])
    if (!(k in meta.t) && (meta.del[k] || 0) < v) meta.del[k] = v;
  out.syncMeta = meta;
  st.changesHere = st.fromRemote + st.newRemote + st.delRemote; // what this device gets
  st.changesThere = st.fromLocal + st.onlyLocal + st.delLocal; // what the other device still needs
  return { state: out, stats: st };
}

/* nothing in common yet (two planners set up separately) — combining them would double classes and students */
function syncOverlap(a, b) {
  const ka = new Set(),
    kb = new Set();
  for (const c of ['classes', 'students', 'lessons', 'exams']) {
    (a[c] || []).forEach(r => ka.add(c + syncKeyOf(c, r)));
    (b[c] || []).forEach(r => kb.add(c + syncKeyOf(c, r)));
  }
  let common = 0;
  ka.forEach(k => {
    if (kb.has(k)) common++;
  });
  return { a: ka.size, b: kb.size, common };
}

const freshData = (st = S) =>
  !st.students.length &&
  !st.lessons.length &&
  !st.exams.length &&
  !st.tasks.length &&
  !st.notes.length &&
  st.classes.every(c => c.training);

/* ---------- apply another device's data here ----------
   d: a backup object ({ state, files? }) — files come from d.files (QR, backup) or from the folder's files/ */
async function applyRemote(d, { fromDir = null, key = null, preferRemote = false } = {}) {
  const remote = normalize(JSON.parse(JSON.stringify(d.state))),
    locked = cryptLocked();
  /* 1. documents this device does not have yet (read before the data changes) */
  const known = new Set(S.files.map(f => f.id));
  const need = remote.files.filter(f => !known.has(f.id));
  let fd = null;
  if (fromDir && need.length) {
    try {
      fd = await fromDir.getDirectoryHandle('files');
    } catch {}
  }
  for (const f of need) {
    try {
      if (await store.get('files', f.id)) continue;
      let b = null;
      if (d.files && d.files[f.id]) b = dataUrlToBlob(d.files[f.id]);
      else if (fd) b = await readFolderBlob(fd, f, key || cryptKey);
      if (b) await store.put('files', f.id, b);
    } catch (e) {
      console.warn('sync: document', f.name, e);
    }
  }
  /* 2. this device's last edits are counted, then both are merged — in one go, so no edit falls in between */
  syncStamp();
  const since = syncAt.get(),
    sinceRemote = +d.syncAt || 0;
  /* both sides normalised the same way: empty default fields added on one device are not a difference */
  const local = () => normalize(JSON.parse(JSON.stringify(S)));
  const { state, stats } = mergeStates(local(), remote, { preferRemote, since, sinceRemote });
  if (stats.both.length) await maybeSnapshot(t('before sync — changed on both devices'));
  syncStamp(); // an edit made while the snapshot was saved
  const again = stats.both.length ? mergeStates(local(), remote, { preferRemote, since, sinceRemote }) : null;
  const res = again || { state, stats };
  const before = JSON.stringify(S);
  const merged = normalize(res.state);
  const changed = JSON.stringify(merged) !== before;
  if (changed) {
    S = merged;
    syncReindex(true);
    if (typeof invalidateCaches === 'function') invalidateCaches();
    applyTheme();
    commit();
  }
  if (!d.device || d.device !== deviceId()) syncAt.set(Date.now()); // only another device's data counts as “synced” (not our own copy back from Syncthing)
  if (!locked && cryptLocked())
    toast(t('Backups waiting for your password'), { action: t('Enter password'), onAction: () => A.unlockBackups(), ms: 20000 });
  return { changed, stats: res.stats };
}

function syncSummary(stats, from) {
  const n = stats.changesHere;
  const parts = [n === 1 ? t('1 change from {d}', { d: from }) : t('{n} changes from {d}', { n, d: from })];
  if (stats.both.length)
    parts.push(
      stats.both.length === 1
        ? t('1 item was changed on both devices — the newer version is kept (the other is in the version history)')
        : t('{n} items were changed on both devices — the newer versions are kept (the others are in the version history)', {
            n: stats.both.length,
          }),
    );
  return parts.join(' · ');
}
