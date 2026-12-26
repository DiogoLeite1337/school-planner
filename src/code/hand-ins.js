/* Reading Java / Unimozer hand-ins.

   Code review — view and correct students' Java / Unimozer (.umz) hand-ins.
   Reads class zips like Source Printer (github.com/haan/sourceprinter, MIT); pages, PDF and filters are in codeprint.js.
   Added: line comments, remarks, points, student matching, solution side by side, checks, course hints, copies. */
let CR = null; /* the open review: { id, projects, solFiles, sol, sim, ck }, see openReview() */

/* ---------- reading the hand-ins ---------- */
/* the folder of a zip that is one student: folder level L, or the file itself */
const projectAt = (e, L) => {
  const seg = e.name.split('/').filter(Boolean);
  if (seg.length > L) return seg[L - 1];
  return seg.length === L ? seg[L - 1].replace(/\.[^.]+$/, '') : null;
};

/* which level has the students? The one whose names fit the class best */
function projectLevel(cand, level, classId) {
  if (level !== 'auto') return level;
  const sts = classId ? studentsOf(classId) : [];
  let best = { L: 1, score: -1 };
  for (let k = 1; k <= 4; k++) {
    const names = [...new Set(cand.map(e => projectAt(e, k)).filter(Boolean))];
    if (!names.length) continue;
    const matched = sts.length ? matchFolders(names, sts).filter(Boolean).length : 0;
    const score = (names.length >= 2 ? 10 : 0) + matched * 5 + Math.min(names.length, 30) - k;
    if (score > best.score) best = { L: k, score };
  }
  return best.L;
}

function byProject(cand, L) {
  const map = new Map();
  for (const e of cand) {
    const p = projectAt(e, L) || '(root)';
    if (!map.has(p)) map.set(p, []);
    map.get(p).push(e);
  }
  return map;
}

async function readProjects(blob, name, level = 'auto', classId = '') {
  const ext = extOf(name);
  const base = name.replace(/\.[^.]+$/, '');
  if (isSrc(name))
    return {
      level: 1,
      projects: [
        {
          name: base,
          files: [{ path: name, name, text: decodeText(new Uint8Array(await blob.arrayBuffer())), src: { umz: null, entry: '' } }],
        },
      ],
    };
  const ents = zipList(await blob.arrayBuffer()).filter(e => !e.dir && !isJunkPath(e.name));
  if (ext === 'umz') return { level: 1, projects: [{ name: base, files: await umzFiles(ents, '', '') }] };
  const cand = ents.filter(e => (isSrc(e.name) || /\.umz$/i.test(e.name)) && !TOOL_DIR.test(e.name));
  const L = projectLevel(cand, level, classId),
    map = byProject(cand, L);
  const projects = [];
  for (const [pname, list] of map) {
    const files = [];
    for (const e of list) {
      if (/\.umz$/i.test(e.name)) {
        try {
          const inner = zipList(await zipRead(e)).filter(x => !x.dir && !isJunkPath(x.name));
          (await umzFiles(inner, e.name.split('/').pop(), e.name)).forEach(f => files.push(f));
        } catch (err) {
          files.push({
            path: e.name,
            name: e.name.split('/').pop(),
            text: `// ${t('Could not open this .umz')}: ${errMsg(err)}`,
            broken: true,
            src: { umz: e.name, entry: '' },
          });
        }
      } else files.push({ path: e.name, name: e.name.split('/').pop(), text: await zipText(e), src: { umz: null, entry: e.name } });
    }
    projects.push({ name: pname, files: codeFiles(files) });
  }
  projects.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  return { level: L, projects };
}

async function umzFiles(ents, prefix, umz) {
  const out = [];
  for (const e of ents)
    if (isSrc(e.name) && !TOOL_DIR.test(e.name))
      out.push({
        path: (prefix ? prefix + '/' : '') + e.name,
        name: e.name.split('/').pop(),
        text: await zipText(e),
        src: { umz, entry: e.name },
      });
  return codeFiles(out);
}

/* folders of Unimozer / NetBeans and other tools: nothing a student wrote */
const TOOL_DIR = /(^|\/)(nbproject|node_modules|javadoc|apidocs|build\/(classes|generated[^/]*|empty)|dist\/(lib|javadoc))\//i;

/* a Java project shows its Java files, not the web pages next to them; sorted by name like in Source Printer */
function codeFiles(files) {
  const java = files.some(f => extOf(f.name) === 'java');
  return files
    .filter(f => !java || !WEB_EXT.includes(extOf(f.name)))
    .sort(
      (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.path.localeCompare(b.path, 'en', { sensitivity: 'base' }),
    );
}
