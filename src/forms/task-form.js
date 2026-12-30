/* Form: task; quick entry “Correct tests #3GIG fri !high” */
const TASK_CATS = () => [
  ['prep', t('Preparation')],
  ['correction', t('Correction')],
  ['admin', t('Admin')],
  ['training', S.settings.trainingLabel || t('Training')],
  ['meeting', t('Meeting')],
  ['personal', t('Personal')],
  ['other', t('Other')],
];

const TASK_PRIOS = () => [
  ['high', t('High')],
  ['medium', t('Medium')],
  ['low', t('Low')],
];

function openTaskForm(id, preset = {}) {
  const x = id ? S.tasks.find(k => k.id === id) : null;
  const v = x
    ? { ...x }
    : {
        title: '',
        due: '',
        dueTime: '',
        classId: '',
        category: 'prep',
        priority: 'medium',
        notes: '',
        checklist: [],
        repeat: '',
        ...preset,
      };
  formModal({
    draftKey: 'task:' + (id || 'new'),
    title: x ? t('Edit task') : t('New task'),
    fields: [
      { k: 'title', label: t('Title'), req: true, span: true, ph: t('e.g. Correct 3GIG tests') },
      { k: 'due', label: t('Due date'), type: 'date' },
      { k: 'dueTime', label: t('Time'), type: 'time' },
      { k: 'classId', label: t('Class'), type: 'select', opts: () => classOpts(t('No class'), true) },
      { k: 'category', label: t('Category'), type: 'select', opts: TASK_CATS },
      {
        k: 'priority',
        label: t('Priority'),
        type: 'select',
        opts: TASK_PRIOS,
      },
      {
        k: 'repeat',
        label: t('Repeat'),
        type: 'select',
        opts: [
          ['', t('Never')],
          ['weekly', t('Every week')],
          ['monthly', t('Every month')],
        ],
      },
      { k: 'checklist', label: t('Checklist'), type: 'checklist', span: true },
      { k: 'notes', label: t('Notes'), type: 'md', span: true, rows: 3 },
    ],
    value: v,
    onDelete: x
      ? () => {
          withUndo(t('Task deleted'), () => {
            S.tasks = S.tasks.filter(k => k.id !== x.id);
          });
        }
      : null,
    onSave(d) {
      if (x && d.due !== x.due) (delete d.dueDay, delete x.dueDay);
      if (x) Object.assign(x, d);
      else S.tasks.push({ id: uid(), done: false, created: new Date().toISOString(), ...d });
      commit();
      toast(t('Task saved'));
    },
  });
}

/* the same day next month, or its last day (31 Jan → 28 Feb) */
function nextMonthISO(s, day) {
  const d = parseISO(s);
  const last = new Date(d.getFullYear(), d.getMonth() + 2, 0);
  return iso(new Date(last.getFullYear(), last.getMonth(), Math.min(day || d.getDate(), last.getDate())));
}

function toggleTask(id) {
  flipTask(id);
  commit();
}

function flipTask(id) {
  const x = S.tasks.find(k => k.id === id);
  if (!x) return;
  x.done = !x.done;
  x.doneAt = x.done ? new Date().toISOString() : '';
  if (x.done && x.repeat && x.due) {
    const next = {
      ...deepClone(x),
      id: uid(),
      done: false,
      doneAt: '',
      due: x.repeat === 'weekly' ? addDaysISO(x.due, 7) : nextMonthISO(x.due, x.dueDay),
      checklist: (x.checklist || []).map(c => ({ ...c, done: false })),
      created: new Date().toISOString(),
    };
    if (x.repeat === 'monthly') next.dueDay = x.dueDay || +x.due.slice(8); // “the 31st” stays the 31st after a short month
    S.tasks.push(next);
    x.nextId = next.id;
  } else if (!x.done && x.nextId) {
    // ticked by mistake: the follow-up made a moment ago goes again (unless it is already done)
    const n = S.tasks.find(k => k.id === x.nextId);
    if (n && !n.done) S.tasks = S.tasks.filter(k => k !== n);
    delete x.nextId;
  }
}

A.toggleTask = el => {
  const id = el.dataset.id;
  const was = S.tasks.find(k => k.id === id)?.done;
  syncStamp();
  toggleTask(id);
  toastUndo(was ? t('Not done') : t('Task completed'));
};

A.openTask = el => openTaskForm(el.dataset.id);

/* "Correct tests #3GIG fri !high" → title, due, class, priority */
function parseQuickTask(text) {
  let s = ' ' + text + ' ';
  const out = { priority: 'medium' };
  s = s
    .replace(/\s!(high|hoch|haute|urgent|!)\s/i, () => {
      out.priority = 'high';
      return ' ';
    })
    .replace(/\s!(low|niedrig|basse)\s/i, () => {
      out.priority = 'low';
      return ' ';
    });
  s = s.replace(/\s#(\S+)/g, (m, name) => {
    const c = S.classes.find(c => c.name.toLowerCase() === name.toLowerCase());
    if (c) {
      out.classId = c.id;
      return ' ';
    }
    return m;
  });
  const today = todayISO();
  const words = { today: 0, heute: 0, "aujourd'hui": 0, auj: 0, tomorrow: 1, morgen: 1, demain: 1, tmr: 1 };
  s = s.replace(/\s(today|heute|aujourd'hui|auj|tomorrow|morgen|demain|tmr)\s/i, (m, w) => {
    out.due = addDaysISO(today, words[w.toLowerCase()]);
    return ' ';
  });
  const wd = {
    mon: 1,
    monday: 1,
    mo: 1,
    montag: 1,
    lundi: 1,
    lun: 1,
    tue: 2,
    tuesday: 2,
    di: 2,
    dienstag: 2,
    mardi: 2,
    mar: 2,
    wed: 3,
    wednesday: 3,
    mi: 3,
    mittwoch: 3,
    mercredi: 3,
    mer: 3,
    thu: 4,
    thursday: 4,
    do: 4,
    donnerstag: 4,
    jeudi: 4,
    jeu: 4,
    fri: 5,
    friday: 5,
    fr: 5,
    freitag: 5,
    vendredi: 5,
    ven: 5,
    sat: 6,
    saturday: 6,
    sa: 6,
    samstag: 6,
    samedi: 6,
    sun: 7,
    sunday: 7,
    so: 7,
    sonntag: 7,
    dimanche: 7,
  };
  if (!out.due)
    s = s.replace(
      /\s@?(mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s/i,
      (m, w) => {
        const target = wd[w.toLowerCase()];
        let d = (target - weekdayOf(today) + 7) % 7;
        if (d === 0) d = 7;
        out.due = addDaysISO(today, d);
        return ' ';
      },
    );
  if (!out.due)
    s = s.replace(/\s@?(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\s/, (m, d, mo, y) => {
      const yy = y ? (+y < 100 ? 2000 + +y : +y) : parseISO(today).getFullYear();
      let cand = realDate(yy, +mo, +d);
      if (!y && cand && cand < today) cand = realDate(yy + 1, +mo, +d);
      if (!cand) return m;
      out.due = cand;
      return ' ';
    }); // “10/30 copies” is not a date
  if (/\b(corrig|correct|korrig|bewert)/i.test(s)) out.category = 'correction';
  else if (/\b(ifen|stage|portfolio|tutor|formation)\b/i.test(s)) out.category = 'training';
  out.title = s.replace(/\s+/g, ' ').trim() || text.trim(); // only “#class friday”: a task always has words
  return out;
}
