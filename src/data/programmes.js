/* Reference data that a school or a training centre gives its teachers: programmes, forms of the training, dates.

   The planner brings none of it: it comes with a pack of templates (templates.json → reference) or, for a programme, from a
   text file, and stays in S.settings.reference:
     programmes  [{ id, title, match, pdf, lang, lessonsPerWeek, sections: [{ code, title, hours, period?, items: [[code, text]], notes }], minTests, competences … }]
     forms       [{ code, name, who, when, where, rx }]     forms of the teacher training
     codes       [[rx, module, name]]                       course codes in the calendar of the training
     windows     [[module, date, name]], sessions [[date, module, no, title]]
     rules       [{ cat, source, key, auto, de, fr }]       own rules for lesson plans
     baremeRules { de: [], fr: [] }                         general rules for a barème
   match, pdf, rx are regular expressions written as text. */
let refSrc, refMade;
function refData() {
  const src = S?.settings?.reference || null;
  if (refMade && src === refSrc) return refMade;
  const rx = x => {
    try {
      return new RegExp(x || '(?!)', 'i');
    } catch {
      return /(?!)/;
    }
  };
  const list = k => (Array.isArray(src?.[k]) ? src[k] : []);
  refSrc = src;
  refMade = {
    programmes: list('programmes').map(p => ({ lessonsPerWeek: 0, ...p, sections: p.sections || [], match: rx(p.match), pdf: rx(p.pdf) })),
    forms: list('forms').map(f => ({ ...f, rx: rx(f.rx) })),
    codes: list('codes').map(([r, ...x]) => [rx(r), ...x]),
    windows: list('windows'),
    sessions: list('sessions'),
    rules: list('rules'),
    baremeRules: src?.baremeRules || {},
  };
  return refMade;
}

const allProgrammes = () => refData().programmes;

/* what a pack brings replaces what is there, part by part */
function takeReference(ref) {
  const r = Object.fromEntries(Object.entries(ref || {}).filter(([, v]) => v && typeof v === 'object'));
  if (!Object.keys(r).length) return false;
  const old = S.settings.reference || {},
    programmes = [...(r.programmes || []), ...(old.programmes || []).filter(p => !(r.programmes || []).some(q => q.id === p.id))];
  S.settings.reference = { ...old, ...r, programmes };
  /* rules that are not there yet, under their text in any language */
  const has = new Set(S.feedbackRules.map(x => x.key || x.text));
  (r.rules || []).forEach(x => has.has(x.key) || S.feedbackRules.push({ id: uid(), cat: x.cat, source: x.source || '', key: x.key, text: '', auto: x.auto || '', active: true })); // prettier-ignore
  return true;
}

/* a programme as text:  # Title · ## 1 Section (12 h) · - 1.1 Content · every other line under a section is a remark */
function programmeFromText(text, name = '') {
  const p = { id: '', title: name.replace(/\.\w+$/, ''), match: '', pdf: '', sections: [] };
  let s = null;
  for (const line of String(text).split(/\r?\n/)) {
    let m;
    if ((m = line.match(/^#\s+(.+)/))) p.title = m[1].trim();
    else if ((m = line.match(/^##+\s+(?:([\w.]+\d[\w.]*|\d+)\s+)?(.+?)(?:\s*\((\d+)\s*h\))?\s*$/)))
      p.sections.push(
        (s = { code: m[1] || String(p.sections.length + 1), title: m[2], ...(m[3] ? { hours: +m[3] } : {}), items: [], notes: [] }),
      );
    else if (s && (m = line.match(/^\s*[-*•]\s+(?:([\w]*\d[\w.]*)\s+)?(.+)/)))
      s.items.push([m[1] || `${s.code}.${s.items.length + 1}`, m[2].trim()]);
    else if (s && line.trim()) s.notes.push(line.trim());
  }
  p.sections = p.sections.filter(x => x.items.length);
  if (!p.sections.length) return null;
  p.id = normName(p.title).replace(/\s+/g, '-').toUpperCase().slice(0, 30) || uid();
  return p;
}

/* is this a class of the level (3GIG, 5G)? Its programme says it, without one its name */
const isLevel = (c, id) => {
  const p = programmeFor(c);
  return p ? p.id === id : ({ '3GIG-INFOR': /^3G?IG/i, '5G-INFOR': /^5G/i }[id]?.test(String(c?.name || '').replace(/\s+/g, '')) ?? false);
};

function programmeFor(c) {
  if (!c) return null;
  if (c.programme) return allProgrammes().find(p => p.id === c.programme) || null;
  return allProgrammes().find(p => p.match.test(String(c.name || '').replace(/\s+/g, ''))) || null;
}

function programmeItems(p, period) {
  const out = [];
  (p?.sections || [])
    .filter(s => !period || !s.period || s.period === period)
    .forEach(s => s.items.forEach(([code, text]) => out.push({ code, text, section: s })));
  return out;
}

function programmeHours(p, period) {
  return sum((p?.sections || []).filter(s => !period || !s.period || s.period === period).map(s => +s.hours || 0));
}

/* competence split for a test of this class in this period (class setting first, then programme) */
function competencesFor(classId, period) {
  const c = classOf(classId);
  const own = (c.competencesByPeriod && c.competencesByPeriod[period]) || c.competences;
  if (own) return parseCompetences(own);
  const p = programmeFor(c);
  const list = p?.competences?.[period] || p?.competences?.S1;
  return list ? list.map(x => ({ k: x.k, pts: x.pts })) : [];
}
