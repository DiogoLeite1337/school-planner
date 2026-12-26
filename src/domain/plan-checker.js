/* Checks a lesson plan against the rules; the lesson before */
const RX = {
  start: /(entr[ée]e|reprise|einstieg|wiederhol|start|warm|accueil|begr[üu]ß|introduction|intro|r[ée]vision|rituel)/i,
  end: /(\bend\b|ende|bilan|synth[eè]se|sicherung|abschluss|fin|cl[ôo]ture|exit|conclusion|r[ée]sum|wrap|devoirs|hausaufgab)/i,
  practice: /(exerc|übung|uebung|practi|travail|arbeits|pratique|application|anwendung|guid[ée]|t[âa]che|aufgabe)/i,
  correction: /(correct|mise en commun|besprech|vergleich|auswert|corrig|kontroll|feedback)/i,
  theory: /(motiv|apprentiss|lern|diff[ée]renc|differenz|binnendiff|constructiv|kognitiv|cognitiv|feedback|[ée]valuation formative)/i,
};

function lessonMinutes(l) {
  return Math.max(0, mins(l.end) - mins(l.start));
}

function phaseTimes(l) {
  let t0 = mins(l.start || '08:00');
  return (l.phases || []).map(p => {
    const a = t0,
      b = t0 + (+p.min || 0);
    t0 = b;
    return { from: hm(a), to: hm(b), min: +p.min || 0 };
  });
}

function checkPlan(l) {
  const out = [];
  const full = !!l.full;
  const add = (key, ok, label, detail = '', level) => out.push({ key, ok, label, detail, level: ok ? 'ok' : level || 'warn' });
  const len = lessonMinutes(l);
  const phases = (l.phases || []).filter(p => p.title || p.min);
  const tot = sum(phases.map(p => +p.min || 0));
  const objs = (l.objList || []).filter(o => o.text?.trim());
  const objLines = objs.length
    ? objs.length
    : String(l.objectives || '')
        .split('\n')
        .filter(x => x.trim()).length;
  add('topic', !!(l.topic || '').trim(), t('Topic named'));
  add(
    'goal',
    !!(l.goal || '').trim() ||
      (phases[0] && /(pourquoi|why|warum|objectif|ziel|aujourd)/i.test((phases[0].teacher || '') + (phases[0].title || ''))),
    t('Goal told to the students (what and why)'),
    t('Fill “Goal said to the students”.'),
  );
  add(
    'objectives',
    objLines >= 1 && objLines <= 3 && (!full || objs.every(o => (o.check || '').trim())),
    t('1–3 objectives, each with how you check it'),
    objLines > 3
      ? t('{n} objectives — move some to the next lesson.', { n: objLines })
      : objLines === 0
        ? t('No objective yet.')
        : t('Add “how I check it” to each objective.'),
  );
  add(
    'phases',
    phases.length >= 3 && phases.length <= 6,
    t('3–5 clear phases'),
    phases.length > 6
      ? t('{n} phases — merge some.', { n: phases.length })
      : t('Add phases (start, new content, practice, correction, end).'),
  );
  if (len)
    add(
      'timing',
      tot > 0 && tot <= len - 3 && tot >= len - 15,
      t('Honest timing: content fits the lesson with a small buffer'),
      tot ? t('{a} of {b} min planned.', { a: tot, b: len }) : t('No durations yet.'),
    );
  add(
    'start',
    phases.length > 0 && RX.start.test(phases[0].title || ''),
    t('Start with a routine / reprise question'),
    t('First phase: log in, a question about the last lesson.'),
  );
  const last = phases[phases.length - 1];
  add(
    'end',
    !!last && RX.end.test(last.title || '') && (+last.min || 0) >= 5,
    t('End phase (≥ 5 min): check questions, homework, saving'),
    t('Keep time for the end: it shows what was understood.'),
  );
  const longOnes = phases.filter(p => (+p.min || 0) > 20);
  add(
    'longPhases',
    !longOnes.length,
    t('No phase longer than 20 min'),
    longOnes.length ? t('Cut “{p}” into smaller steps.', { p: longOnes[0].title || '?' }) : '',
  );
  const talk = phases.filter(p => ['plenum', 'demo'].includes(p.social) && (+p.min || 0) > 10);
  add(
    'teacherTalk',
    !talk.length,
    t('No long teacher talk in one go'),
    talk.length ? t('“{p}” is {n} min of whole-class talk.', { p: talk[0].title || '?', n: talk[0].min }) : '',
  );
  const pi = phases.findIndex(p => RX.practice.test((p.title || '') + ' ' + (p.students || '')));
  add(
    'correction',
    pi < 0 || phases.slice(pi + 1).some(p => RX.correction.test((p.title || '') + ' ' + (p.teacher || ''))),
    t('Correction together after the practice phase'),
    t('Add a short correction with student solutions.'),
  );
  add(
    'instructions',
    phases.filter(p => RX.practice.test((p.title || '') + ' ' + (p.students || ''))).every(p => (p.students || '').trim().length > 10),
    t('Exact instructions for each task (what students do)'),
    t('Describe what students do in each practice phase.'),
  );
  const qs = (l.questions || []).filter(q => q.q?.trim());
  add(
    'questions',
    qs.length >= 2 && qs.every(q => (q.a || '').trim()),
    t('At least 2 prepared questions with expected answers'),
    qs.length < 2 ? t('{n} questions prepared.', { n: qs.length }) : t('Add the expected answer to each question.'),
  );
  if (full) {
    add(
      'hints',
      (l.hints || []).some(h => h.text?.trim()),
      t('Graduated hints for students who are stuck'),
    );
    add('bis', !!(l.bis || '').trim(), t('Extra task for fast students (same notion)'));
    add(
      'difficulties',
      String(l.difficulties || '')
        .split('\n')
        .filter(x => x.trim()).length >= 2,
      t('Expected difficulties specific to this notion'),
    );
    add('rationale', RX.theory.test(l.rationale || ''), t('Choices justified with the theory (motivation, learning, differentiation)'));
    add(
      'feedback',
      (l.feedbackUsed || []).length > 0,
      t('Previous tutor feedback taken into account'),
      t('Tick the feedback you applied in the F11 tab.'),
    );
    add(
      'detail',
      phases.length > 0 && phases.every(p => (p.teacher || '').trim() && (p.students || '').trim()),
      t('Each phase says what the teacher and the students do'),
    );
  }
  add('material', !!(l.resources || '').trim() || filesOf('lesson:' + l.id).length > 0, t('Material named and ready'), '', 'info');
  return out;
}

function planScore(l) {
  const c = checkPlan(l);
  return { ok: c.filter(x => x.ok).length, total: c.length };
}

function classLang(cid) {
  const l = (classOf(cid).language || '').toLowerCase();
  return /deutsch|german|allem|l[ëe]tzeb|luxemb/.test(l)
    ? 'de'
    : /fran|french/.test(l)
      ? 'fr'
      : /engl/.test(l)
        ? 'en'
        : S.settings.language || 'en';
}

/* ---------- Previous lesson of the same class (carry-over) ---------- */
function previousLesson(l) {
  return (
    S.lessons
      .filter(
        x =>
          x.classId === l.classId &&
          x.id !== l.id &&
          (x.date < l.date || (x.date === l.date && x.start < l.start)) &&
          x.status !== 'cancelled',
      )
      .sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start))[0] || null
  );
}
