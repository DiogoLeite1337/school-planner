/* Form: note */
function openNoteForm(id, preset = {}) {
  recordRecent('note', id);
  const n = id ? S.notes.find(x => x.id === id) : null;
  const v = n
    ? { ...n, files: filesOf('note:' + n.id).map(f => f.id) }
    : { title: '', classId: '', studentId: '', importance: 'medium', text: '', pinned: false, files: [], ...preset };
  formModal({
    draftKey: 'note:' + (id || 'new'),
    title: n ? t('Edit note') : t('New note'),
    size: 'wide',
    fields: [
      { k: 'title', label: t('Title'), span: true, ph: t('Optional') },
      { k: 'classId', label: t('Class'), type: 'select', opts: () => classOpts(t('General'), true) },
      { k: 'studentId', label: t('Student'), type: 'select', opts: d => [['', '—'], ...studentsOf(d.classId).map(s => [s.id, s.name])] },
      {
        k: 'importance',
        label: t('Importance'),
        type: 'select',
        opts: [
          ['medium', t('Medium')],
          ['critical', t('Critical')],
          ['low', t('Low')],
        ],
      },
      { k: 'pinned', label: t('Pin to top'), type: 'check' },
      { k: 'text', label: t('Note'), type: 'md', span: true, rows: 8, req: true },
      { k: 'files', label: t('Attachments'), type: 'files', span: true },
    ],
    value: v,
    onMount(m, form) {
      const cs = $('[name=classId]', form),
        ss = $('[name=studentId]', form);
      cs.addEventListener('change', () => {
        ss.innerHTML =
          `<option value="">—</option>` +
          studentsOf(cs.value)
            .map(s => `<option value="${s.id}">${esc(s.name)}</option>`)
            .join('');
      });
    },
    onDelete: n
      ? () => {
          withUndo(t('Note deleted'), () => {
            S.notes = S.notes.filter(x => x.id !== n.id);
          });
        }
      : null,
    onSave(d) {
      const { files, ...rest } = d;
      let x = n;
      if (!x) {
        x = { id: uid(), created: new Date().toISOString() };
        S.notes.push(x);
      }
      Object.assign(x, rest, { updated: new Date().toISOString() });
      applyAttachments('note:' + x.id, x.classId, files);
      commit();
      toast(t('Note saved'));
    },
  });
}
