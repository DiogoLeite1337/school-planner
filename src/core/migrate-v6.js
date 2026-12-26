/* Takes over the data of version 6 (“lessonflow”) */
function dataUrlToBlob(du) {
  try {
    const [head, b64] = String(du).split(',');
    const mime = (head.match(/data:([^;]+)/) || [])[1] || 'application/octet-stream';
    if (!/;base64/.test(head)) return new Blob([decodeURIComponent(b64)], { type: mime });
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  } catch {
    return null;
  }
}

async function migrateV6(d) {
  const st = freshState();
  const s = d.settings || {};
  Object.assign(st.settings, {
    language: s.language || 'en',
    theme: s.theme || 'system',
    view: s.view || 'week',
    period: +s.period || 50,
    gradeAverage: s.gradeAverage || 'equal',
    activeYear: s.activeYear || st.settings.activeYear,
    icsFeedUrl: s.icsFeedUrl || '',
    lastExport: s.lastExport || '',
    sidebarCollapsed: !!s.sidebarCollapsed,
  });
  if (Array.isArray(d.years) && d.years.length) st.years = d.years;
  if (Array.isArray(d.classes) && d.classes.length) st.classes = d.classes.map(c => ({ ...c }));
  if (Array.isArray(d.subjects)) st.subjects = d.subjects.map(x => ({ ...x }));
  ['students', 'exams', 'examResults', 'adjustments', 'importedDays'].forEach(k => {
    if (Array.isArray(d[k])) st[k] = deepClone(d[k]);
  });
  const files = [];
  const addBlobFile = async (f, meta) => {
    if (!f) return;
    const blob = f.data ? dataUrlToBlob(f.data) : null;
    if (!blob) return;
    const fid = uid();
    await store.put('files', fid, blob);
    files.push({
      id: fid,
      name: f.name || 'file',
      type: f.type || blob.type,
      size: f.size || blob.size,
      added: new Date().toISOString(),
      ...meta,
    });
  };
  st.lessons = [];
  for (const l of d.lessons || []) {
    const { attachments, ...rest } = l;
    const nl = { ...rest, status: l.date < todayISO() ? 'done' : 'planned', attendance: {}, phases: [] };
    st.lessons.push(nl);
    for (const a of attachments || []) await addBlobFile(a, { classId: l.classId, owner: 'lesson:' + l.id, folder: '' });
  }
  st.notes = [];
  for (const n of d.notes || []) {
    const { attachments, ...rest } = n;
    st.notes.push({ ...rest, updated: n.created });
    for (const a of attachments || []) await addBlobFile(a, { classId: n.classId, owner: 'note:' + n.id, folder: '' });
  }
  const kindFolder = { course: 'Course material', exam: 'Exams', handout: 'Handouts', other: 'Other' };
  const courseList = [...(d.courses || []), ...(d.examFiles || []).map(e => ({ ...e, kind: 'exam' }))];
  for (const c of courseList) {
    for (const f of c.files || [])
      await addBlobFile(f, {
        classId: c.classId,
        folder: kindFolder[c.kind || 'course'] || 'Other',
        label: c.title || '',
        importance: c.importance || '',
      });
  }
  st.files = files;
  st.plans = (d.classPlans || []).map(p => ({
    id: p.id || uid(),
    classId: p.classId,
    title: p.fileName || 'Year plan',
    md: p.content || '',
    items: parsePlanText(p.content || ''),
    created: p.updated || new Date().toISOString(),
  }));
  return st;
}
