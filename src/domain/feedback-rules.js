/* Rules from the tutor’s feedback, checked in every lesson plan.

   Stage & quality domain: feedback rules, lesson-plan checker, test workflow,
   observed lessons, documents to hand in, Word contexts */
/* ---------- Rules for lesson plans: some usual ones; the feedback of a tutor is added by the teacher ---------- */
const RULE_CATS = () => [
  ['structure', t('Structure & preparation')],
  ['lesson', t('During the lesson')],
  ['material', t('Material')],
  ['keep', t('Keep doing')],
];

const tk = k => k; /* marks a translation key without translating it */

/* a rule that came with a pack has its translations there */
function ruleText(r) {
  if (r.text) return r.text;
  const own = refData().rules.find(x => x.key === r.key);
  return own?.[S.settings.language] || t(r.key || '');
}

function defaultRules() {
  const R = (cat, key, auto = '') => ({ id: uid(), cat, source: '', key, text: '', auto, active: true });
  return [
    R('structure', tk('Every phase says what the teacher and what the students do.'), 'detail'),
    R('structure', tk('Objectives with a way to check them.'), 'objectives'),
    R('structure', tk('No very long phases.'), 'longPhases'),
    R('structure', tk('Expected difficulties are written down.'), 'difficulties'),
    R('structure', tk('The choices are justified.'), 'rationale'),
    R('lesson', tk('The students know the goal of the lesson.'), 'goal'),
    R('lesson', tk('Every exercise has written instructions.'), 'instructions'),
    R('lesson', tk('The students work a good part of the time.'), 'teacherTalk'),
    R('lesson', tk('A correction follows the work phases.'), 'correction'),
    R('lesson', tk('Questions are prepared.'), 'questions'),
  ];
}

function ensureStageData(st) {
  if (!Array.isArray(st.feedbackRules)) st.feedbackRules = [];
  if (!st.settings.rulesSeeded) {
    st.feedbackRules = [...defaultRules(), ...st.feedbackRules];
    st.settings.rulesSeeded = true;
  }
  if (!Array.isArray(st.dossier)) st.dossier = [];
  if (!Array.isArray(st.docTemplates)) st.docTemplates = [];
  if (!Array.isArray(st.snapshotsMeta)) st.snapshotsMeta = [];
  st.settings.f11DaysBefore ??= 3;
  st.settings.tutorReview ??= true;
  const old = addDaysISO(todayISO(), -14);
  st.exams.forEach(e => {
    if (!e.flow) {
      e.flow = { steps: {}, versionB: false, lastLesson: '' };
      if (e.date && e.date < old) e.flow.legacy = true;
    }
    e.flow.steps ||= {};
  });
  st.training.forEach(x => {
    if (x.type === 'observation') {
      x.f11Status ||= 'todo';
      x.general ??= '';
    }
  });
  st.lessons.forEach(l => {
    l.objList ||= [];
    l.questions ||= [];
    l.hints ||= [];
    l.feedbackUsed ||= [];
    l.checked ||= [];
    l.after ||= {};
    (l.phases || []).forEach(p => {
      if (p.activity && !p.teacher) p.teacher = p.activity;
    });
  });
  return st;
}
