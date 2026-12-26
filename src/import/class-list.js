/* Names of students from a table: a class list of the school, a WebUntis or Teams export, a column typed by hand.
   Used by the Import page, “Import” on the page of a class and the preview of a spreadsheet. */
const NAME_COLS = {
  last: /^(nom de famille|noms?|nachnamen?|familiennamen?|last ?names?|surnames?|family ?names?|famille|zuname)$/,
  first: /^(pr[ée]noms?|vornamen?|first ?names?|given ?names?|rufname)$/,
  full: /^(names?|noms?|([ée]l[èe]ves?|students?|sch[üu]ler(\W*(in|innen))?|apprenants?)( name)?|(full|display) ?name|nom complet|vollst[äa]ndiger name|anzeigename|nom de l.[ée]l[èe]ve|(nom|nachname|name|last ?name)\W+(et|und|and)?\s*(pr[ée]nom|vorname|first ?name)|(pr[ée]nom|vorname|first ?name)\W+(et|und|and)?\s*(nom|nachname|name|last ?name))$/,
  cls: /^(classes?|class|klassen?)$/,
  group: /^(groupes?|gruppen?|groups?|gr|halbgruppe|demi-?groupe)$/,
};

/* which column is what; null = these are no headings of a class list */
function nameHeader(row) {
  const cells = (row || []).map(c =>
    cellStr(c)
      .toLowerCase()
      .replace(/\(.*?\)/g, '')
      .replace(/[\s:.*]+$/, '')
      .trim(),
  );
  const map = {};
  ['first', 'last', 'cls', 'group'].forEach(k => {
    const j = cells.findIndex(c => c && NAME_COLS[k].test(c));
    if (j >= 0) map[k] = j;
  });
  /* “Name | Vorname”: next to a first name every kind of name is the last name */
  const j = cells.findIndex((c, i) => c && i !== map.first && NAME_COLS.full.test(c));
  if (map.last == null || map.first == null) {
    if (map.first != null && j >= 0) map.last = j;
    else if (j >= 0) {
      map.full = j;
      delete map.last;
      map.order = /^(pr[ée]nom|vorname|first).*(nom|name)/.test(cells[j])
        ? 'first'
        : /^(nom|nachname|name|last).*(pr[ée]nom|vorname|first)/.test(cells[j])
          ? 'last'
          : '';
    }
  }
  return map.full != null || map.last != null || map.first != null ? map : null;
}

/* “12. ADAM Zoé”, “Adam, Zoé”, “Zoé Adam” → { last, first, name, sure }. sure = the last name is known, not guessed */
function splitFullName(text, order = '') {
  const name = String(text || '')
    .replace(/^\s*\d+\s*[.)\-–:]*\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const comma = name.match(/^([^,]+),\s*([^,]+)$/);
  if (comma) return { last: comma[1].trim(), first: comma[2].trim(), name: `${comma[1].trim()} ${comma[2].trim()}`, sure: true };
  const parts = name.split(' '),
    caps = parts.filter(p => p.length > 1 && p === p.toUpperCase() && /\p{Lu}/u.test(p));
  if (caps.length && caps.length < parts.length)
    return { last: caps.join(' '), first: parts.filter(p => !caps.includes(p)).join(' '), name, sure: true };
  if (order === 'last' || (order !== 'first' && caps.length === parts.length))
    return { last: parts.slice(0, -1).join(' ') || name, first: parts.length > 1 ? parts.at(-1) : '', name, sure: parts.length === 2 };
  return { last: parts.at(-1), first: parts.slice(0, -1).join(' '), name, sure: order === 'first' && parts.length === 2 };
}

const looksLikeName = v => typeof v === 'string' && /^\s*(\d+[.)]\s*)?\p{Lu}[\p{L}'’.-]+(,?\s+[\p{L}'’.-]+){1,5}\s*$/u.test(v);
const NO_NAME = /^(total|summe|somme|moyenne|average|durchschnitt|anzahl|nombre|effectif|anwesend|pr[ée]sents?)\b/i;

/* → { students: [{ last, first, name, sure, cls, group, nth }], header } ; nth = the second student with the same name is 1 */
function readStudents(rows) {
  rows = rows || [];
  const h = rows.slice(0, 40).findIndex(r => nameHeader(r));
  let map = h >= 0 ? nameHeader(rows[h]) : null;
  const body = rows.slice(h + 1);
  if (!map) {
    const ncol = tableWidth(body),
      filled = body.filter(r => (r || []).some(c => cellStr(c)));
    const full = bestColumn(filled, ncol, [], v => (looksLikeName(v) ? 1 : 0));
    if (full.top && full.top >= filled.length * 0.6) map = { full: full.best, order: '' };
    else {
      /* two columns with one word each: last name, first name (the capitals are the last name) */
      const word = v => (typeof v === 'string' && /^\s*\p{Lu}[\p{L}'’ -]+$/u.test(v) ? 1 : 0),
        a = bestColumn(filled, ncol, [], word),
        b = bestColumn(filled, ncol, [a.best], word);
      if (!b.top || b.top < filled.length * 0.6) return { students: [], header: false };
      const [i, j] = [a.best, b.best].sort((x, y) => x - y),
        upper = c => filled.filter(r => cellStr(r[c]).length > 1 && cellStr(r[c]) === cellStr(r[c]).toUpperCase()).length;
      map = upper(j) > upper(i) ? { last: j, first: i } : { last: i, first: j };
    }
  }
  const seen = new Map(),
    students = [];
  body.forEach(r => {
    if (!r || nameHeader(r)) return; // the headings again on the next page
    const s =
      map.full != null
        ? splitFullName(cellStr(r[map.full]), map.order)
        : { last: cellStr(r[map.last]), first: cellStr(r[map.first]), sure: map.last != null && map.first != null };
    s.name ??= [s.last, s.first].filter(Boolean).join(' ');
    if (!/\p{L}{2}/u.test(s.name) || NO_NAME.test(s.name)) return;
    const cls = map.cls != null ? cellStr(r[map.cls]) : '',
      key = cls + '|' + normName(s.name);
    s.nth = seen.get(key) || 0;
    seen.set(key, s.nth + 1);
    students.push({ ...s, cls, group: (cellStr(r[map.group]).match(/^\D{0,8}([1-4])$/) || ['', ''])[1] });
  });
  return { students, header: h >= 0 };
}

/* the class: its own column, else the name of the sheet or of the file (“Schülerliste 4GSN2.xlsx”), not “Sheet1” */
function classListFragment(sheets, fileName = '') {
  const fr = newFrag('classlist');
  sheets.forEach(sh => {
    readStudents(sh.rows).students.forEach((s, i) => {
      const cls = s.cls || classInText(sh.name)?.name || classInText(fileName)?.name || sh.name;
      if (!fr.classes.some(c => c.key === cls)) fr.classes.push({ key: cls, name: cls });
      fr.students.push({ class: cls, last: s.last, first: s.first, name: s.name, sure: s.sure, group: s.group, nth: s.nth, order: i });
    });
  });
  return fr;
}

/* is this workbook a class list? With headings yes, unless it is a list of dates and topics; without them only with a hint in the name */
function isClassList(sheets, fileName = '') {
  return sheets.some(sh => {
    const r = readStudents(sh.rows);
    if (!r.students.length) return false;
    const head = sh.rows.slice(0, 40).find(x => nameHeader(x));
    if (r.header) return planHeader(head)?.map.topic == null;
    return r.students.length >= 3 && /list|klasse|classe|[ée]l[èe]ves|sch[üu]ler|students/i.test(fileName + ' ' + sh.name);
  });
}

/* a file or rows into one class. → number of new students */
async function importStudentsFromFile(file, classId) {
  try {
    const sheets = await readTables(file),
      name = normClass(classOf(classId).name),
      count = sh => readStudents(sh.rows).students.length;
    const own = sheets.find(sh => normClass(sh.name) === name && count(sh));
    return importStudentsFromRows((own || sheets.sort((a, b) => count(b) - count(a))[0])?.rows || [], classId);
  } catch (e) {
    toast(errMsg(e) || t('Could not read file'));
  }
}

function importStudentsFromRows(rows, classId) {
  let list = readStudents(rows).students;
  const mine = list.filter(s => s.cls && matchClass(s.cls)?.id === classId);
  if (mine.length) list = mine; // a list of several classes
  if (!list.length) return void toast(t('No names found in this file.'));
  const n = addStudents(classId, list);
  commit();
  toast(n ? t('{n} students added', { n }) : t('Nothing new — everything was already there.'));
  return n;
}

/* students who are already there are recognised, also with “Lea Weber” instead of “WEBER Lea” */
function addStudents(classId, list) {
  let n = 0;
  list.forEach(s => {
    let st = studentByName(classId, s.last, s.first, s.nth);
    if (!st) {
      st = { id: uid(), classId, name: s.name || `${s.last} ${s.first}`.trim(), order: studentsOf(classId).length };
      S.students.push(st);
      n++;
    }
    if (s.sure !== false && !st.lastName && !st.firstName && s.last && s.first) Object.assign(st, { lastName: s.last, firstName: s.first });
    if (s.group && !st.group) {
      st.group = s.group;
      classOf(classId).groups = true;
    }
  });
  return n;
}
