/* Settings · General: profile, look, language, pages, notifications */
SETTINGS.general = {
  html() {
    const s = S.settings;
    return `<div class="grid c2 set-flow">
    <div class="card"><div class="card-head"><h3>${t('Profile')}</h3></div><div class="card-body form-grid">
      ${setField(t('Your name'), setInp('teacherName'))}${setField(t('School'), setInp('schoolName'))}
      ${setField(t('Tutor / mentor'), setInp('tutorName'), t('Pre-filled in observed lessons.'))}${setField(t('Training programme name'), setInp('trainingLabel'), t('e.g. IFEN, Stage, Referendariat, Formation.'))}
      ${setField(
        t('School type'),
        setSel('schoolType', [
          ['secondary', t('Secondary')],
          ['fundamental', t('Primary / fundamental')],
        ]),
        t('Primary schools also get St Nicholas off.'),
      )}
    </div></div>
    <div class="card"><div class="card-head"><h3>${t('Appearance')}</h3></div><div class="card-body form-grid">
      ${setField(
        t('Language'),
        setSel('language', [
          ['en', 'English'],
          ['de', 'Deutsch'],
          ['fr', 'Français'],
        ]),
      )}
      ${setField(
        t('Theme'),
        setSel('theme', [
          ['system', t('Like my device')],
          ['light', t('Light')],
          ['dark', t('Dark')],
        ]),
      )}
      <div class="field span2"><label>${t('Style')}</label><div class="style-pick" role="radiogroup" aria-label="${t('Style')}">${STYLES()
        .map(
          x =>
            `<button type="button" role="radio" aria-checked="${uiStyle() === x.id}" class="style-tile ${uiStyle() === x.id ? 'on' : ''}" data-a="pickStyle" data-v="${x.id}"><i class="style-demo ${x.id}" aria-hidden="true"><b></b><u></u><u></u></i><strong>${esc(x.label)}</strong><small>${esc(x.hint)}</small></button>`,
        )
        .join('')}</div><div class="hint">${t('Saved for this device: the phone and the computer can look different.')}</div></div>
      <div class="field span2"><label class="check-row"><input type="checkbox" data-c="setHints" ${s.pageHints ? 'checked' : ''}> ${t('Short explanation at the top of each page')}</label></div>
      <div class="field span2"><label>${t('Content size')}</label><div class="zoom-ctl"><button class="btn" data-a="zoomOut" aria-label="${t('Smaller content')}">−</button><select data-c="setZoomSel"><option value="0" ${zoomChoice() ? '' : 'selected'}>${t('Automatic')} · ${Math.round(autoZoom() * 100)} %</option>${[
        ...new Set([...ZOOM_STEPS, ...(zoomChoice() ? [zoomChoice()] : [])]),
      ]
        .sort((a, b) => a - b)
        .map(z => `<option value="${z}" ${Math.abs(z - zoomChoice()) < 0.001 ? 'selected' : ''}>${Math.round(z * 100)} %</option>`)
        .join(
          '',
        )}</select><button class="btn" data-a="zoomIn" aria-label="${t('Bigger content')}">+</button><button class="btn" data-a="zoomReset">${t('Reset')}</button></div><div class="hint">${TOUCH_ONLY ? t('Makes text, buttons and everything else bigger or smaller — for easier reading. Saved for this device.') : t('Makes text, buttons and everything else bigger or smaller — for easier reading. Shortcut: Ctrl + / Ctrl − / Ctrl 0 (on a Mac ⌘). Saved for this device.')} ${TOUCH_ONLY ? '' : t('Automatic: bigger text in a big window.')}</div></div>
      ${
        TOUCH_ONLY
          ? ''
          : `<div class="field span2"><label>${t('Width of the content')}</label><div class="style-pick two" role="radiogroup" aria-label="${t('Width of the content')}">${[
              ['fill', t('Use the space'), t('On a big screen: more columns, taller calendar, the remark next to the code.')],
              ['center', t('Centred'), t('Everything in a narrow column in the middle.')],
            ]
              .map(
                ([k, l, h]) =>
                  `<button type="button" role="radio" aria-checked="${uiLayout() === k}" class="style-tile ${uiLayout() === k ? 'on' : ''}" data-a="pickLayout" data-v="${k}"><i class="width-demo ${k}" aria-hidden="true"><b></b><b></b><b></b></i><strong>${l}</strong><small>${h}</small></button>`,
              )
              .join('')}</div></div>`
      }
      <div class="field span2"><label>${t('Accent colour')}</label><div class="color-swatches">${ACCENTS.map(c => `<button style="background:${c}" class="${s.accent === c ? 'on' : ''}" data-a="setAccent" data-v="${c}" aria-label="${c}"></button>`).join('')}</div></div>
    </div></div>
    <div class="card"><div class="card-head"><h3>${t('Menu')}</h3><span class="sub">${t('Hide what you do not use')}</span></div><div class="card-body nav-pick">${(() => {
      const defs = PAGE_DEFS();
      return AREAS()
        .sort((a, b) => !a.label - !b.label)
        .map(a => {
          const ps = a.pages.filter(id => !NAV_FIXED.includes(id));
          return ps.length
            ? `<div>${a.label ? `<div class="nav-pick-head">${esc(a.label)}</div>` : ''}${ps.map(id => `<label class="check-row" style="font-size:13px"><input type="checkbox" data-c="navToggle" value="${id}" ${pageHidden(id) ? '' : 'checked'}> ${icon(defs[id].icon, 'sm')} ${esc(defs[id].label)}</label>`).join('')}</div>`
            : '';
        })
        .join('');
    })()}<div class="hint" style="grid-column:1/-1">${t('For colleagues who are not in their training year: untick “IFEN & stage”.')}</div></div></div>
    <div class="card"><div class="card-head"><h3>${t('Stage')}</h3></div><div class="card-body form-grid">
      ${setField(t('F11 due … days before an observed lesson'), setInp('f11DaysBefore', 'number', 'min="0" max="21"'))}
      <div class="field"><label>${t('Tests')}</label><label class="check-row"><input type="checkbox" data-c="setCheck" data-k="tutorReview" ${s.tutorReview !== false ? 'checked' : ''}> ${t('Tutor reviews my tests (adds the review and sample steps)')}</label></div>
      ${setField(t('Target training hours'), setInp('trainingTarget', 'number', 'min="0"'))}
      ${setField(t('Training of your choice: hours required'), setInp('choiceTarget', 'number', 'min="0"'), t('Year 1: 24 h (48 h over the two years).'))}
      ${setField(t('CoDi (visitor)'), setInp('codiName'))}
      <div class="field span2"><label>${t('WebUntis calendar link (iCal export)')}</label><div class="row"><input type="url" value="${esc(s.untisIcsUrl || '')}" data-c="setVal" data-k="untisIcsUrl" placeholder="https://…webuntis.com/WebUntis/ical_export?…" class="grow"><button class="btn" data-a="untisSync">${icon('refresh', 'sm')}${t('Update')}</button></div><div class="hint">${IS_APP ? t('Your timetable, duties and changes. Personal link — stays on this device.') : t('Your timetable, duties and changes. Personal link — stays in this browser.')}</div></div>
      <div class="field span2"><label>${t('MyIFEN calendar link (.ics)')}</label><div class="row"><input type="url" value="${esc(s.ifenIcsUrl || '')}" data-c="setVal" data-k="ifenIcsUrl" placeholder="https://ssl.education.lu/ifen/apps/calendar/mycalendar.ics?…" class="grow"><button class="btn" data-a="ifenSync">${icon('refresh', 'sm')}${t('Update')}</button></div><div class="hint">${IS_APP ? t('Personal link — stays on this device. Sessions and online deadlines are updated, never duplicated.') : t('Personal link — stays in this browser. Sessions and online deadlines are updated, never duplicated.')}</div></div>
    </div></div>
    ${barCard()}
    ${remindCard()}
    ${widgetCard()}
    <div class="card"><div class="card-head"><h3>${t('Subjects')}</h3><button class="btn sm" data-a="newSubject">${icon('plus', 'sm')}</button></div><div class="list">${S.subjects.map(x => `<button class="list-row" data-a="editSubject" data-id="${x.id}"><span class="dot lg" style="background:${esc(x.color)}"></span><span class="grow title">${esc(x.name)}</span>${icon('edit', 'sm')}</button>`).join('') || `<div class="empty sm">${t('No subjects yet')}</div>`}</div></div>
  </div>
  ${TOUCH_ONLY ? '' : `<div class="card mt-16"><div class="card-head"><h3>${t('Keyboard shortcuts')}</h3></div><div class="card-body row wrap" style="gap:18px;font-size:13px"><span><span class="kbd">Ctrl K</span> / <span class="kbd">/</span> ${t('Search & commands')}</span><span><span class="kbd">N</span> ${t('New…')}</span><span><span class="kbd">G</span> ${t('then')} <span class="kbd">T</span> ${t('Today')}, <span class="kbd">C</span> ${t('Calendar')}, <span class="kbd">K</span> ${t('Tasks')}, <span class="kbd">G</span> ${t('Gradebook')}, <span class="kbd">F</span> ${t('Files')}</span><span><span class="kbd">Ctrl Enter</span> ${t('Save a form')}</span><span><span class="kbd">Esc</span> ${t('Close')}</span><span><span class="kbd">← ↑ ↓ →</span> ${t('Move between marks')}</span><span><span class="kbd">Ctrl</span> / <span class="kbd">Shift</span> ${t('and a click: select several tasks or files')}</span><span>${t('Right mouse button: what can be done with a lesson, test, task, file or class')}</span></div></div>`}`;
  },
};

A.pickStyle = el => setStyle(el.dataset.v);

C.setHints = el => {
  S.settings.pageHints = el.checked;
  applyTheme();
  commit();
};

C.navToggle = el => {
  const off = new Set(S.settings.hideNav || []);
  if (el.checked) off.delete(el.value);
  else off.add(el.value);
  S.settings.hideNav = [...off];
  commit();
  renderSidebar();
};

/* ---------- Date & time check ---------- */
const TZ_LIST = ['Europe/Luxembourg', 'Europe/Brussels', 'Europe/Paris', 'Europe/Berlin', 'Europe/Lisbon', 'Europe/London', 'UTC'];

function combo2tz(s) {
  const cur = s.timeZone || SCHOOL_TZ;
  const list = [...new Set([...TZ_LIST, cur, deviceTZ()].filter(Boolean))];
  return `<select data-c="setTZ">${list.map(z => `<option value="${esc(z)}" ${z === cur ? 'selected' : ''}>${esc(z.replace('_', ' '))}${z === deviceTZ() ? ' · ' + t('this computer') : ''}</option>`).join('')}</select>`;
}

C.setTZ = el => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: el.value });
    S.settings.timeZone = el.value;
    _dayCache?.clear?.();
    commit();
  } catch {
    toast(t('Unknown time zone'));
  }
};

function clockCard() {
  const d = todayISO(),
    di = dayInfo(d),
    off = deviceOffsetMins(),
    y = getActiveYear(),
    per = teachingClasses()[0] ? currentPeriod(teachingClasses()[0].id) : '';
  const what = di.holiday
    ? holidayName(di.holiday)
    : di.offDay
      ? di.offDay.name
      : di.weekend
        ? t('Weekend')
        : !di.inYear
          ? t('Outside the school year')
          : t('School day');
  return `<div class="callout ${off ? 'warn' : 'ok'}">${icon(off ? 'alert' : 'clock', 'sm')}<div class="grow"><strong>${esc(fmtLong(d))} · ${hm(nowMins())}</strong><div class="sub">${esc([t('Week {n}', { n: isoWeek(d) }), per, what, y ? y.name : ''].filter(Boolean).join(' · '))}</div>${off ? `<div class="mt-4">${t('This computer is set to {z} ({o} from school time). The planner still uses {s}.', { z: esc(deviceTZ() || '?'), o: (off > 0 ? '+' : '−') + hm(Math.abs(off)), s: esc(schoolTZ()) })}</div>` : ''}</div></div>`;
}

C.setZoomSel = el => setZoom(+el.value);

A.pickLayout = el => setLayout(el.dataset.v);

A.setAccent = el => {
  S.settings.accent = el.dataset.v;
  applyTheme();
  commit();
};

A.newSubject = () => openSubjectForm(null);

A.editSubject = el => openSubjectForm(el.dataset.id);
