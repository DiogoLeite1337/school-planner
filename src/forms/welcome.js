/* First start */
function openWelcome() {
  formModal({
    title: t('Welcome to School Planner'),
    sub: IS_APP
      ? t('Three quick details and you are set. Everything stays on this device and saves automatically.')
      : t('Three quick details and you are set. Everything stays in this browser and saves automatically.'),
    size: '',
    submit: t('Get started'),
    fields: [
      { k: 'teacherName', label: t('Your name'), ph: 'Laura Steffen' },
      {
        k: 'language',
        label: t('Language'),
        type: 'select',
        opts: [
          ['en', 'English'],
          ['de', 'Deutsch'],
          ['fr', 'Français'],
        ],
      },
      { k: 'schoolName', label: t('School'), ph: t('Name of your school') },
      { k: 'trainee', label: t('I am in my training year (stage) — show the stage section'), type: 'check', span: true },
      {
        k: 'trainingLabel',
        label: t('Training programme name'),
        ph: 'IFEN',
        hint: t('Shown in the menu, e.g. IFEN, Stage, Referendariat.'),
        show: d => d.trainee,
      },
      ...(IS_APP
        ? [
            {
              k: 'info2',
              type: 'info',
              html: `<div class="callout ok">${icon('database', 'sm')}<div>${t('Already have your planner on another device or in the browser? After this: Settings → Data & backup → choose the same backup folder, restore a backup file, or connect your phone with the QR code.')}</div></div>`,
            },
          ]
        : []),
      {
        k: 'info',
        type: 'info',
        html: `<div class="callout info">${icon('sparkle', 'sm')}<div>${t('Next: drop your school files on the Import page (class lists or gradebook, class councils, MyIFEN calendar…), then add your weekly timetable. Holidays are already in.')}</div></div>`,
      },
    ],
    value: {
      teacherName: S.settings.teacherName,
      language: S.settings.language,
      schoolName: S.settings.schoolName,
      trainingLabel: S.settings.trainingLabel,
      trainee: !(S.settings.hideNav || []).includes('training'),
    },
    onSave(d, m) {
      delete d.info;
      delete d.info2;
      const off = new Set(S.settings.hideNav || []);
      if (d.trainee) off.delete('training');
      else off.add('training');
      S.settings.hideNav = [...off];
      delete d.trainee;
      renameTrainingClass(S.settings.trainingLabel, d.trainingLabel);
      Object.assign(S.settings, d, { onboarded: true });
      applyTheme();
      m.close('saved');
      rebuildShell();
      commit();
      go('import');
    },
  });
}

function renameTrainingClass(oldLabel, newLabel) {
  if (!newLabel || oldLabel === newLabel) return;
  const c = S.classes.find(x => x.training && (x.name === oldLabel || x.name === 'IFEN'));
  if (c && !S.classes.some(x => x !== c && x.name === newLabel)) c.name = newLabel;
}
