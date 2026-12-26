/* Recently opened things; reminder to make a backup */
const RECENT_KEY = 'ifen-planner-recent';

function recordRecent(type, id) {
  if (!id || String(id).startsWith('v:')) return;
  try {
    let r = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    r = r.filter(x => !(x.type === type && x.id === id));
    r.unshift({ type, id });
    localStorage.setItem(RECENT_KEY, JSON.stringify(r.slice(0, 8)));
  } catch {}
}

function recentItems() {
  let r = [];
  try {
    r = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch {}
  const g = t('Recent');
  return r
    .map(({ type, id }) => {
      if (type === 'lesson') {
        const l = S.lessons.find(x => x.id === id);
        return (
          l && {
            g,
            t: l.topic || t('Lesson'),
            s: `${classOf(l.classId).name} · ${fmtDay(l.date)}`,
            ic: 'book',
            run: () => openLessonEditor(l.id),
          }
        );
      }
      if (type === 'student') {
        const s = S.students.find(x => x.id === id);
        return s && { g, t: s.name, s: classOf(s.classId).name, ic: 'user', run: () => openStudentProfile(s.id) };
      }
      if (type === 'file') {
        const f = S.files.find(x => x.id === id);
        return f && { g, t: f.name, s: f.label || '', ic: 'file', run: () => openViewer(f.id) };
      }
      if (type === 'exam') {
        const e = S.exams.find(x => x.id === id);
        return (
          e && {
            g,
            t: e.title,
            s: `${classOf(e.classId).name} · ${fmtDate(e.date)}`,
            ic: 'award',
            run: () => go('grades/' + e.classId + '/exam/' + e.id),
          }
        );
      }
      if (type === 'class') {
        const c = S.classes.find(x => x.id === id);
        return c && { g, t: c.name, s: t('Class'), ic: 'users', run: () => go('class/' + c.id) };
      }
      if (type === 'note') {
        const n = S.notes.find(x => x.id === id);
        return n && { g, t: n.title || mdPlain(n.text, 50), s: t('Note'), ic: 'note', run: () => openNoteForm(n.id) };
      }
      return null;
    })
    .filter(Boolean);
}

/* ---- Weekly backup reminder ---- */
function backupNag() {
  if (route.page === 'teach' || backupDir) return;
  const today = todayISO();
  const hasData = S.lessons.length + S.students.length + S.exams.length > 5;
  const last = S.settings.lastExport ? dayOf(S.settings.lastExport) : null;
  if (!hasData || S.settings.backupNag === today || (last && daysBetween(last, today) < 7)) return;
  S.settings.backupNag = today;
  commit({ render: false });
  if (canFolder())
    return toast(
      IS_ANDROID
        ? t('Your data is only on this phone. Choose the Syncthing folder once — every change is then copied there and to your computer.')
        : IS_APP
          ? t(
              'Your data is only on this device. Choose a sync or backup folder once (Syncthing or OneDrive) — every change is then copied there automatically.',
            )
          : t(
              'Your data is only in this browser. Choose a backup folder once (e.g. in OneDrive) — every change is then copied there automatically.',
            ),
      { action: t('Choose folder'), ms: 14000, onAction: () => A.linkBackupDir() },
    );
  toast(last ? t('Last backup {n} days ago.', { n: daysBetween(last, today) }) : t('You have not made a backup yet.'), {
    action: t('Back up now'),
    ms: 12000,
    onAction: () => exportBackup(true),
  });
}
