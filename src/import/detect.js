/* Recognises a file by its content */
const DET = {
  setup: { icon: 'database', label: () => t('Planner setup file') },
  backup: { icon: 'database', label: () => t('Planner backup') },
  gradebook: { icon: 'award', label: () => t('Gradebook workbook (classes, students, marks)') },
  classlist: { icon: 'users', label: () => t('Class list') },
  councils: { icon: 'calendar', label: () => t('Class council calendar') },
  templates: { icon: 'layers', label: () => t('Pack of templates (.zip)') },
  bareme: { icon: 'award', label: () => t('Barème (marking scheme)') },
  stage: { icon: 'cap', label: () => t('Stage plan (deadlines, CoDi visit)') },
  ifen: { icon: 'cap', label: () => t('MyIFEN calendar') },
  untis: { icon: 'clock', label: () => t('WebUntis timetable') },
  ics: { icon: 'calendar', label: () => t('Calendar (.ics)') },
  choice: { icon: 'cap', label: () => t('Training of your choice (validation form)') },
  parcours: { icon: 'folder', label: () => t('IFEN forms and guides (Parcours)') },
  programme: { icon: 'map', label: () => t('Official programme') },
  ifenDoc: { icon: 'file', label: () => t('IFEN form') },
  scratch: { icon: 'grid', label: () => t('Scratch projects (.sb3)') },
  code: { icon: 'code', label: () => t('Java / Unimozer projects') },
  yearplan: { icon: 'map', label: () => t('Year plan') },
  doc: { icon: 'note', label: () => t('Document (Markdown, LaTeX, JSON, text)') },
  file: { icon: 'file', label: () => t('Document → Files') },
};

/* a file that looks like a barème, by its name or its first words; read it to be sure */
const BAREME_NAMES =
  /bar[èeé]me|bewertungs(schema|raster|bogen)|korrektur(raster|bogen)|punkteverteilung|grille (de correction|d.[ée]valuation)|marking scheme/i;

/* the first line of a table: Critère … Points */
const BAREME_HEAD = /^.{0,30}\b(crit[èe]res?|kriteri(um|en)|criteri(on|a))\b.{0,60}\b(points?|pts|punkte?|pkt|max|bar[èe]me)\b/im;

async function detectBareme(file, text, out) {
  if (!BAREME_NAMES.test(file.name) && !BAREME_NAMES.test(text.slice(0, 800)) && !BAREME_HEAD.test(text)) return false;
  const r = await readBaremeFile(file).catch(() => null);
  if (!r || !(r.total > 0) || sum(r.questions.map(q => Math.max(1, q.parts.length))) < 2) return false;
  out.type = 'bareme';
  out.summary = `${ptsText(r.total)} ${t('points')} · ${r.questions.map(q => q.title || q.no).join(' · ')}`.slice(0, 200);
  return true;
}

async function detectFile(file) {
  const name = file.name || '';
  const ext = extOf(name);
  const out = { type: 'file', name, file };
  try {
    if (ext === 'json') {
      const d = JSON.parse(await blobText(file)) ?? {};
      if (d.kind === 'school-planner-setup' || d.app === 'school-planner-setup') {
        out.type = 'setup';
        out.frag = mergeFrags([d]);
      } else if (d.state || isEncrypted(d) || (Array.isArray(d.lessons) && Array.isArray(d.classes))) {
        out.type = 'backup';
        if (isEncrypted(d)) out.summary = t('Password-protected backup · {d}', { d: fmtDate(dayOf(d.created)) });
      } else {
        out.type = 'doc';
        out.text = JSON.stringify(d);
        out.summary =
          d.kind === 'school-planner-report'
            ? t('Report “{t}” — {n} sections', { t: d.title, n: (d.sections || []).length })
            : t('JSON data · {n} entries', { n: Array.isArray(d) ? d.length : Object.keys(d).length });
      }
      return out;
    }
    if (['ics', 'ical'].includes(ext)) {
      const text = await blobText(file);
      if (isUntis(text)) {
        out.type = 'untis';
        out.frag = untisFragment(text, name);
      } else if (/ES-M\d|IFEN|education\.lu|LearningSphere/i.test(text)) {
        out.type = 'ifen';
        out.frag = ifenFragment(text, name);
      } else {
        out.type = 'ics';
        out.text = text;
      }
      return out;
    }
    if (['xlsx', 'xls', 'xlsm', 'ods', 'csv', 'tsv'].includes(ext)) {
      const sheets = await readTables(file);
      const all = sheets
        .map(s => s.rows.slice(0, 40).map(rowText).join('\n'))
        .join('\n')
        .toLowerCase();
      const gb = gradebookFragment(sheets);
      if (gb.classes.length) {
        out.type = 'gradebook';
        out.frag = gb;
      } else if (/conseil|class council|klassenrat|konferenz/.test(all) && /classe|class|klasse/.test(all)) {
        out.type = 'councils';
        out.frag = councilFragment(sheets);
      } else if (/days left/.test(all) && /(codi|stage|ifen|module)/.test(all)) {
        out.type = 'stage';
        out.frag = stageFragment(sheets);
      } else if (await detectBareme(file, all, out)) {
        return out;
      } else if (isClassList(sheets, name)) {
        out.type = 'classlist';
        out.frag = classListFragment(sheets, name);
      } else {
        const plan = await readPlanFile(file);
        if (plan.items.filter(i => i.date).length >= 2) {
          out.type = 'yearplan';
          out.summary = `${plan.sh.name} · ${t('{n} dated lines found.', { n: plan.items.filter(i => i.date).length })}`;
        }
      }
      if (out.frag && !FRAG_KEYS.some(k => out.frag[k].length)) {
        out.type = 'file';
        delete out.frag;
      }
      return out;
    }
    if (ext === 'docx') {
      const text = await docxText(file);
      if (/parcours de formation au choix/i.test(text) && /FC-/.test(text)) {
        out.type = 'choice';
        out.frag = choiceFragment(text);
      } else if (formCodeOf(name)) {
        out.type = 'ifenDoc';
        out.code = formCodeOf(name);
      } else await detectBareme(file, text, out);
      return out;
    }
    if (ext === 'pdf') {
      const p = allProgrammes().find(x => x.pdf.test(name));
      if (p) {
        out.type = 'programme';
        out.prog = p;
      } else if (formCodeOf(name)) {
        out.type = 'ifenDoc';
        out.code = formCodeOf(name);
      } else await detectBareme(file, '', out);
      return out;
    }
    if (ext === 'sb3') {
      out.type = 'scratch';
      return out;
    }
    if (['umz', 'java'].includes(ext)) {
      out.type = 'code';
      return out;
    }
    if (ext === 'zip') {
      const zip = await zipDeep(new Uint8Array(await file.arrayBuffer()));
      const names = [...zip.entries, ...zip.bad].map(e => e.name);
      const pack = names.some(n => /(^|\/)templates\.json$/.test(n)) && (await libReadPack(file).catch(() => null));
      if (pack) {
        out.type = 'templates';
        out.summary = pack.templates.map(x => x.title).join(' · ').slice(0, 200); // prettier-ignore
      } else if (names.some(n => /\.sb3$/i.test(n))) out.type = 'scratch';
      else if (names.some(n => /\.(umz|java|py|js|php)$/i.test(n))) out.type = 'code';
      else if (names.filter(n => formCodeOf(n.split('/').pop())).length >= 3) {
        out.type = 'parcours';
        out.count = names.filter(n => !n.endsWith('/')).length;
      }
      return out;
    }
    if (['md', 'markdown', 'txt'].includes(ext)) {
      const text = await blobText(file);
      if (await detectBareme(file, text, out)) return out;
      if (parsePlanText(text).length >= 3) {
        out.type = 'yearplan';
        out.text = text;
      } else {
        out.type = 'doc';
        out.text = text;
        out.summary = ext === 'txt' ? t('Text · {n} lines', { n: text.split('\n').length }) : mdSummary(text);
      }
      return out;
    }
    if (['tex', 'latex'].includes(ext)) {
      const text = await blobText(file);
      if (await detectBareme(file, text, out)) return out;
      out.type = 'doc';
      out.text = text;
      out.summary = texSummary(text);
      return out;
    }
  } catch (e) {
    console.warn('detect', name, e);
    out.error = errMsg(e);
  }
  return out;
}
