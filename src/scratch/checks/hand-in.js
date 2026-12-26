/* Scratch checks, step 5: the projects of the solution and of a student, ready for the checks */
const skSolutions = files => new Map(files.filter(f => f.project).map(f => [skExName(f), skReady(f.project)]));

/* the project of a student for every exercise */
function skHandIn(r, p, files) {
  const out = new Map();
  for (const [ex, x] of skPairs(r, p, files)) {
    const sol = CR.solFiles.find(f => skExName(f) === ex);
    if (x) out.set(ex, skReady(x.file.project, sol.project));
  }
  return out;
}

/* films need memory: only those of the last two students stay */
const skRecent = [];
function skTidy(name, films) {
  if (skRecent[0]?.films === films) return;
  const i = skRecent.findIndex(x => x.films === films);
  if (i >= 0) skRecent.splice(i, 1);
  skRecent.unshift({ name, films });
  skRecent.splice(2).forEach(x => x.films.forEach(f => f.made.clear()));
}

/* what can be said about a hand-in without playing it */
function skIssues(r, p) {
  const out = [],
    say = (lvl, text) => out.push({ lvl, text }),
    files = filesIn(r, p);
  files.filter(f => f.error).forEach(f => say('bad', t('{f} cannot be read: {e}', { f: f.name, e: f.error })));
  if (!files.length) say('bad', p.starter?.length ? t('Only the starter project, unchanged') : t('No Scratch project'));
  if (CR.solFiles?.length)
    for (const [ex, x] of skPairs(r, p, files)) {
      if (!x) files.length && say('bad', t('no project for “{x}”', { x: ex }));
      else if (x.more.length)
        say('warn', t('Two projects for “{x}”. Checked: {f}', { x: ex, f: x.file.name }));
    }
  for (const f of files) {
    if (!f.project) continue;
    const loose = f.project.targets.flatMap(tg => Object.values(tg.blocks || {})).filter(b => b?.topLevel && !b.shadow && !/^(event_when|control_start_as_clone|procedures_definition)/.test(b.opcode) && !/_menu$/.test(b.opcode)).length; // prettier-ignore
    if (loose) say('info', `${files.length > 1 ? f.name + ': ' : ''}${t('{n} lying around without a start block', { n: plural(loose, 'script', 'scripts') })}`);
  }
  return out;
} // prettier-ignore
