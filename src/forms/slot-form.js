/* Form: weekly slot of the timetable */
/* the group setting of a timetable slot as one choice (this week decides which group “alternating” starts with) */
function slotGMode(sl) {
  if (!sl) return '';
  if (sl.groupAlt?.ref) return 'alt' + slotGroupOn({ groupAlt: sl.groupAlt }, todayISO());
  if (sl.group) return String(sl.group);
  const ds = Object.values(sl.groupDates || {});
  return ds.length && ds.every(g => g === ds[0]) ? String(ds[0]) : '';
}

function openSlotForm(id, preset = {}) {
  const sl = id ? S.timetable.find(x => x.id === id) : null;
  if (!S.classes.length) {
    toast(t('Create a class first'));
    openClassForm(null);
    return;
  }
  const bells = S.settings.bells || [];
  const v = sl
    ? { ...sl }
    : {
        classId: preset.classId || teachingClasses()[0]?.id || S.classes[0].id,
        subjectId: S.subjects[0]?.id || '',
        day: preset.day || 1,
        start: preset.start || bells[0]?.start || '08:00',
        end: preset.end || bells[1]?.end || '09:40',
        room: '',
        week: 'all',
        from: '',
        to: '',
      };
  const pOpts = bells.map(b => [b.n, `${b.n}. (${b.start}–${b.end})`]);
  formModal({
    title: sl ? t('Edit timetable slot') : t('New timetable slot'),
    sub: t('A weekly lesson. It repeats automatically and skips holidays.'),
    fields: [
      { k: 'classId', label: t('Class'), type: 'select', opts: () => classOpts(false, true), req: true },
      { k: 'subjectId', label: t('Subject'), type: 'select', opts: () => subjectOpts(true) },
      { k: 'day', label: t('Day'), type: 'select', opts: [1, 2, 3, 4, 5, 6].map(d => [d, weekdayName(d, 'long')]) },
      { k: 'room', label: t('Room') },
      { k: 'pFrom', label: t('From period'), type: 'select', opts: [['', '—'], ...pOpts] },
      { k: 'pTo', label: t('To period'), type: 'select', opts: [['', '—'], ...pOpts] },
      { k: 'start', label: t('Start'), type: 'time', req: true },
      { k: 'end', label: t('End'), type: 'time', req: true },
      {
        k: 'week',
        label: t('Weeks'),
        type: 'select',
        opts: [
          ['all', t('Every week')],
          ['A', t('Week A only')],
          ['B', t('Week B only')],
        ],
        hint: S.settings.abWeeks ? '' : t('A/B weeks can be switched on in Settings.'),
      },
      {
        k: 'gmode',
        label: t('Group'),
        type: 'select',
        opts: [
          ['', t('Whole class')],
          ['1', t('Group 1 every week')],
          ['2', t('Group 2 every week')],
          ['alt1', t('One week each — Group 1 this week')],
          ['alt2', t('One week each — Group 2 this week')],
        ],
        show: d => classGroups(d.classId).length > 0,
        hint: t('Filled in by WebUntis (GR1 / GR2) when it has the groups.'),
      },
      { k: 'from', label: t('Valid from'), type: 'date', hint: t('Optional') },
      { k: 'to', label: t('Valid until'), type: 'date', hint: t('Optional') },
    ],
    value: {
      ...v,
      gmode: slotGMode(sl),
      pFrom: bells.find(b => b.start === v.start)?.n || '',
      pTo: bells.find(b => b.end === v.end)?.n || '',
    },
    onMount(m, form) {
      const sync = () => {
        const a = bells.find(b => String(b.n) === $('[name=pFrom]', form).value);
        const b = bells.find(b => String(b.n) === $('[name=pTo]', form).value) || a;
        if (a) $('[name=start]', form).value = a.start;
        if (b) $('[name=end]', form).value = b.end;
        if (a && !$('[name=pTo]', form).value) $('[name=pTo]', form).value = a.n;
      };
      $('[name=pFrom]', form).addEventListener('change', sync);
      $('[name=pTo]', form).addEventListener('change', sync);
    },
    onDelete: sl
      ? async () => {
          if (!(await confirmBox(t('Remove this weekly slot? Lessons you already planned stay in the calendar.')))) return false;
          withUndo(t('Slot removed'), () => {
            S.timetable = S.timetable.filter(x => x.id !== sl.id);
          });
        }
      : null,
    onSave(d) {
      if (mins(d.end) <= mins(d.start)) {
        toast(t('End time must be after start time.'));
        return false;
      }
      const { pFrom, pTo, gmode, ...rest } = d;
      rest.day = +rest.day;
      if (gmode !== slotGMode(sl)) {
        Object.assign(rest, { group: '', groupAlt: null, groupDates: null });
        if (gmode === '1' || gmode === '2') rest.group = gmode;
        if (gmode.startsWith('alt')) {
          const g = gmode.slice(3);
          rest.groupAlt = { ref: iso(startOfWeek(todayISO())), even: g, odd: g === '1' ? '2' : '1' };
        }
      }
      if (sl) Object.assign(sl, rest);
      else S.timetable.push({ id: uid(), ...rest });
      commit();
      toast(t('Timetable saved'));
    },
  });
}
