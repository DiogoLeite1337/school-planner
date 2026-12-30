/* What a drop does */
async function readText(f) {
  try {
    return await blobText(f);
  } catch {
    return '';
  }
}

function noteFromText(text, extra = {}) {
  const first = text.split('\n').find(x => x.trim()) || t('Note');
  const n = {
    id: uid(),
    title: first.replace(/^#+\s*/, '').slice(0, 70),
    text,
    classId: '',
    studentId: '',
    importance: 'medium',
    pinned: false,
    created: new Date().toISOString(),
    updated: new Date().toISOString(),
    ...extra,
  };
  S.notes.push(n);
  return n;
}

const titleOfFile = name => name.replace(/\.[^.]+$/, '');

async function handleDrop(drop, d) {
  const [k, ...rest] = drop.split(':');
  const arg = rest.join(':');
  if (d.internal) return moveInternal(k, arg, d.internal);
  const { files, text } = d;
  const n = files.length;
  const added = msg => {
    commit();
    toast(msg);
  };
  if (k === 'import') {
    if (n) queueImport(files);
    return;
  }
  if (k === 'files') {
    const ctx = arg.startsWith('class:') ? { classId: arg.slice(6) } : arg.startsWith('folder:') ? { folder: arg.slice(7) } : {};
    if (n) {
      const a = await addFiles(files, ctx);
      return added(t('{n} files saved', { n: a.length }));
    }
    if (text) {
      const name = `${t('Text')} ${todayISO()}.md`;
      await addFiles([new File([text], name, { type: 'text/markdown' })], ctx);
      return added(t('Text saved as {x}', { x: name }));
    }
  }
  if (k === 'note' && arg === 'new') {
    const made = [];
    if (text && !n) made.push(noteFromText(text));
    const txt = files.filter(f => TEXT_EXT.test(f.name)),
      other = files.filter(f => !TEXT_EXT.test(f.name));
    for (const f of txt) {
      const title = titleOfFile(f.name);
      let body = await readText(f);
      const h = body.match(/^\s*#\s+(.+)\n+/);
      if (h && h[1].trim() === title.trim()) body = body.slice(h[0].length);
      made.push(noteFromText(body, { title }));
    }
    if (other.length) {
      const note = noteFromText(other.map(f => '- ' + f.name).join('\n'), {
        title: titleOfFile(other[0].name) + (other.length > 1 ? ` +${other.length - 1}` : ''),
      });
      await addFiles(other, { owner: 'note:' + note.id });
      made.push(note);
    }
    commit();
    if (made.length === 1) toast(t('Note created'), { action: t('Open'), onAction: () => openNoteForm(made[0].id) });
    else toast(t('{n} notes created', { n: made.length }), { action: t('Open'), onAction: () => go('notes') });
    return;
  }
  if (k === 'note') {
    const note = S.notes.find(x => x.id === arg);
    if (!note) return;
    if (text && !n) note.text = (note.text ? note.text.replace(/\s*$/, '') + '\n\n' : '') + text;
    if (n) await addFiles(files, { owner: 'note:' + note.id, classId: note.classId || '' });
    note.updated = new Date().toISOString();
    return added(n ? t('{n} files attached to the note', { n }) : t('Text added to the note'));
  }
  if (k === 'lesson') {
    const o = findOccurrence(arg);
    if (!o) return;
    const l = o.virtual ? materialize(o) : o;
    if (text && !n) l.notes = (l.notes ? l.notes.replace(/\s*$/, '') + '\n\n' : '') + text;
    if (n) await addFiles(files, { owner: 'lesson:' + l.id, classId: l.classId });
    commit();
    return toast(
      n ? t('{n} files attached to {x}', { n, x: `${classOf(l.classId).name} ${fmtShort(l.date)}` }) : t('Text added to the lesson notes'),
      { action: t('Open'), onAction: () => openLessonEditor(l.id) },
    );
  }
  if (k === 'class') {
    if (n) {
      await addFiles(files, { classId: arg });
      return added(t('{n} files saved for {x}', { n, x: classOf(arg).name }));
    }
    if (text) {
      noteFromText(text, { classId: arg });
      return added(t('Note created'));
    }
  }
  if (k === 'tpl') {
    if (!n) return;
    (await addFiles(files, { owner: 'tpl:' + arg })).forEach(f => (f.role = libRole(f.name)));
    return added(t('{n} files attached to {x}', { n, x: libById(arg)?.title }));
  }
  if (k === 'exam' || k === 'assign') {
    const item = k === 'exam' ? S.exams.find(x => x.id === arg) : S.assignments.find(x => x.id === arg);
    if (!item || !n) return;
    await addFiles(files, { owner: k + ':' + arg, classId: item.classId || '' });
    return added(t('{n} files attached to {x}', { n, x: item.title }));
  }
}

function moveInternal(k, arg, it) {
  if (it.kind === 'file') {
    const f = S.files.find(x => x.id === it.id);
    if (!f) return;
    withUndo(t('Moved'), () => {
      if (k === 'files') {
        if (arg.startsWith('class:')) f.classId = arg.slice(6);
        else if (arg.startsWith('folder:')) f.folder = arg.slice(7);
        else if (arg === 'unsorted') {
          f.folder = '';
          f.classId = '';
          f.owner = '';
        }
      } else if (k === 'class') f.classId = arg;
      else if (k === 'note') {
        const n = S.notes.find(x => x.id === arg);
        f.owner = 'note:' + arg;
        if (n?.classId) f.classId = n.classId;
      } else if (k === 'lesson') {
        const o = findOccurrence(arg);
        const l = o.virtual ? materialize(o) : o;
        f.owner = 'lesson:' + l.id;
        f.classId = l.classId;
      } else if (k === 'exam' || k === 'assign') {
        f.owner = k + ':' + arg;
      }
      f.modified = new Date().toISOString();
    });
    return;
  }
  if (it.kind === 'student') return orderStudents(it.id, arg);
  if (it.kind === 'class') return orderClasses(it.id, arg);
  if (it.kind === 'plan') return orderTopics(it.id, arg);
  if (it.kind === 'slot') return moveSlot(it.id, ...arg.split('|'));
  if (k === 'when') return moveInWeek(it.kind, it.id, ...arg.split('|'));
  if (it.kind === 'note' && k === 'class') {
    const n = S.notes.find(x => x.id === it.id);
    if (n)
      withUndo(t('Moved'), () => {
        n.classId = arg;
      });
    return;
  }
  if (k === 'day') {
    const date = arg;
    if (it.kind === 'task') {
      const x = S.tasks.find(y => y.id === it.id);
      if (x && x.due !== date)
        withUndo(t('Moved to {d}', { d: fmtShort(date) }), () => {
          x.due = date;
        });
    }
    if (it.kind === 'assign') {
      const x = S.assignments.find(y => y.id === it.id);
      if (x && x.due !== date)
        withUndo(t('Moved to {d}', { d: fmtShort(date) }), () => {
          x.due = date;
        });
    }
    if (it.kind === 'exam') {
      const x = S.exams.find(y => y.id === it.id);
      if (x && x.date !== date) withUndo(t('Moved to {d}', { d: fmtShort(date) }), () => moveExamTo(x, date));
    }
  }
}
