/* Class, subject and student by id; lists for select fields */
const classOf = id => S.classes.find(c => c.id === id) || { id: '', name: t('No class'), color: '#a1a1aa', periodType: 'trimester' };
const subjectOf = id => S.subjects.find(s => s.id === id) || { id: '', name: '', color: '#71717a' };
const studentOf = id => S.students.find(s => s.id === id) || { id: '', name: '?' };
const nonTeaching = c => !!(c && (c.training || c.duty)); /* IFEN class and the duties class are not school classes */
const teachingClasses = () => S.classes.filter(c => !nonTeaching(c) && !c.archived);

const classOpts = (blank = false, incTraining = false) => [
  ...(blank ? [['', blank === true ? '—' : blank]] : []),
  ...S.classes.filter(c => (incTraining || !nonTeaching(c)) && !c.archived).map(c => [c.id, c.name]),
];

const subjectOpts = (blank = true) => [...(blank ? [['', '—']] : []), ...S.subjects.map(s => [s.id, s.name])];

const studentsOf = cid =>
  S.students.filter(s => s.classId === cid).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));

const classTag = (cid, extra = '') => {
  const c = classOf(cid);
  return `<span class="class-tag"><span class="sw" style="background:${esc(c.color)}"></span>${esc(c.name)}${extra}</span>`;
};

const importanceBadge = imp =>
  imp
    ? `<span class="badge ${esc(imp)}">${t(imp === 'critical' ? 'Critical' : imp === 'medium' ? 'Medium' : imp === 'high' ? 'High' : 'Low')}</span>`
    : '';
