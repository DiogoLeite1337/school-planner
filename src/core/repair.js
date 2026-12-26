/* Repairs data written by 10.11 / 10.12 */
/* Repair of data written by 10.11 / 10.12: a lesson planned from a timetable slot was stored under the slot's own name
   (“v:slot:date”, still marked as unplanned). Every later save then made a copy, “Done” made another one, and after
   moving it the lesson could not be opened. Here such lessons get a real id and their copies become one lesson again:
   the newest version wins, fields it leaves empty are filled from the older ones. The new id comes from the slot and the
   date, so two synced devices repair to the same result. */
function repairSlotLessons(st) {
  const broken = l => l.virtual || /^v:/.test(String(l.id || ''));
  if (!st.lessons.some(broken)) return 0;
  const isEmpty = v => v == null || v === '' || (typeof v === 'object' && !Object.keys(v).length);
  const slotKey = l => {
    const m = String(l.id || '').match(/^v:(.+):(\d{4}-\d{2}-\d{2})$/);
    return m ? m[1] + '|' + m[2] : l.slotId ? l.slotId + '|' + l.date : '';
  };
  const groups = new Map();
  st.lessons.filter(broken).forEach(l => groups.set(slotKey(l), []));
  const repaired = new Map([...groups.keys()].map(k => ['l-' + k.replace('|', '-'), k])); // already repaired on another device
  const rest = [];
  st.lessons.forEach(l => {
    const g = groups.get(slotKey(l)) || groups.get(repaired.get(l.id));
    if (g) g.push(l);
    else rest.push(l);
  });
  const renamed = new Map();
  const used = new Set(rest.map(l => l.id));
  let n = 0;
  for (const [key, list] of groups) {
    const rank = l => ({ done: 2, ready: 1 })[l.status] || 0;
    list.sort((a, b) => String(b.updated || b.created || '').localeCompare(String(a.updated || a.created || '')) || rank(b) - rank(a));
    const out = { ...list[0] };
    list.slice(1).forEach(o =>
      Object.entries(o).forEach(([k, v]) => {
        if (isEmpty(out[k]) && !isEmpty(v) && k !== 'slotId') out[k] = v;
      }),
    );
    if (list.some(l => l.status === 'done')) out.status = 'done';
    else if (out.status === 'virtual') out.status = 'planned';
    delete out.virtual;
    delete out.planHint;
    let id = list.find(l => !broken(l))?.id || 'l-' + key.replace('|', '-');
    while (used.has(id)) id += 'x';
    used.add(id);
    out.id = id;
    const mt = st.syncMeta?.t; // the change time moves along, so the sync still knows which device edited last
    if (mt) {
      const last = Math.max(0, ...list.map(l => mt['lessons\u0001' + l.id] || 0));
      if (last) mt['lessons\u0001' + id] = last;
    }
    list.forEach(l => renamed.set(l.id, id));
    rest.push(out);
    n++;
  }
  st.lessons = rest;
  st.files.forEach(f => {
    const o = String(f.owner || '');
    if (o.startsWith('lesson:') && renamed.has(o.slice(7))) f.owner = 'lesson:' + renamed.get(o.slice(7));
  });
  st.training.forEach(x => {
    if (renamed.has(x.lessonId)) x.lessonId = renamed.get(x.lessonId);
  });
  return n;
}
