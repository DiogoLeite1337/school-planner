/* Files that are only filed: Parcours, programmes */
async function fileParcours(file) {
  const ents = await unzip(await file.arrayBuffer());
  const trc = trainingClass();
  let n = 0;
  for (const e of ents) {
    if (e.name.endsWith('/') || /__MACOSX|\/\./.test(e.name)) continue;
    const parts = e.name.replace(/#U([0-9a-f]{4})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))).split('/');
    const fname = parts.pop();
    const folder = 'IFEN · ' + (parts.slice(1).join(' / ') || parts.join(' / ') || 'Parcours');
    if (S.files.some(f => f.name === fname && f.folder === folder)) continue;
    const blob = new Blob([e.data], { type: guessMime(fname) });
    const fid = await saveBlob(blob);
    S.files.push({
      id: fid,
      name: fname,
      type: blob.type,
      size: blob.size,
      added: new Date().toISOString(),
      folder,
      classId: trc.id,
      label: formCodeOf(fname),
      formCode: formCodeOf(fname),
    });
    n++;
  }
  return n;
}

async function fileProgramme(file, prog) {
  const cls = S.classes.filter(c => !c.training && programmeFor(c)?.id === prog.id);
  S.files.filter(f => f.programme === prog.id && f.name === file.name).forEach(f => removeFile(f.id)); // imported again: the new file replaces the old one
  const fid = await saveBlob(file);
  S.files.push({
    id: fid,
    name: file.name,
    type: file.type || 'application/pdf',
    size: file.size,
    added: new Date().toISOString(),
    folder: t('Programme'),
    classId: cls[0]?.id || '',
    label: t('Official programme'),
    programme: prog.id,
  });
  return cls;
}
