/* The reports. REPORTS.exam = { title, params, build(p) → blocks }; each group of reports is a file of its own */
const perLabel = p => (p === 'ALL' ? t('Year') : p);

function examStatsRow(e) {
  const st = G.stats(e);
  return [
    e.date ? fmtShort(e.date) : '—',
    e.title,
    +e.maxPoints || G.max(),
    st.mean != null ? round1(st.mean) : '—',
    st.median != null ? round1(st.median) : '—',
    st.min ?? '—',
    st.max ?? '—',
    st.n - st.pass || 0,
    st.absent || 0,
  ];
}

function statusText(r) {
  return !r ? '' : r.status === 'absent' ? t('absent') : r.status === 'ill' ? t('ill') : '';
}

// the order of the list on the page “Reports”
const REPORTS = Object.fromEntries(
  ['gradebook', 'student', 'exam', 'examlist', 'attendance', 'council', 'overview', 'handins', 'stage'].map(k => [k, null]),
);
