/* Guide */
PAGES.help = {
  title: () => t('Guide'),
  render(root) {
    const sec = (title, steps, ic) =>
      `<div class="card pad mb-12"><h3 class="row" style="margin:0 0 8px">${icon(ic, 'sm')}${title}</h3><ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol></div>`;
    root.innerHTML = `<div class="help">
      <p class="muted mb-16">${TOUCH_ONLY ? t('The planner works best in this order. Everything saves by itself; the search button finds anything.') : t('The planner works best in this order. Everything saves by itself; Ctrl K finds anything.')}</p>
      <div class="flow-cols"><div class="card pad mb-12"><h3 class="row" style="margin:0 0 8px">${icon('menu', 'sm')}${t('Where to find things')}</h3><div class="guide-map">${navAreas()
        .filter(x => x.pages.length > 1)
        .map(
          x =>
            `<div><strong>${esc(x.label)}</strong><span>${x.pages.map(p => `<a href="#/${p.id}">${esc(p.label)}</a>`).join(' · ')}</span></div>`,
        )
        .join(
          '',
        )}</div><p class="muted" style="margin:10px 0 0">${t('Settings → General → Appearance: four styles, content size and width, colour, dark mode. Under “Menu” you hide pages you do not use.')}</p></div>
      ${sec(t('Start with your files'), [t('Import → drop your gradebook or class lists, the class council calendar, your stage plan, the training form, the Parcours zip and the programme PDFs. Each file is recognised by its content; importing again never duplicates anything.'), t('Import → MyIFEN: add your calendar link once, then “Update now” keeps IFEN sessions and online deadlines up to date.'), t('Programmes → the official contents of each class; type the code (e.g. 5.1) in “Lesson of the programme” and it is ticked. “Year plan from the programme” spreads the programme over your real lessons.')], 'upload')}
      ${sec(t('Correcting hand-ins'), [t('Code review → drop the class zip from Teams (or .umz / .java files): every student is matched by name, missing hand-ins are listed.'), t('UML (tab in the code review): the class diagram of the student is drawn from the code, next to the one of your solution. What is different, missing or too much is coloured; a tap on a line goes to the code. Your own .umz in Files has the button “UML” too.'), t('Checks (code review, Java): your solution and every hand-in get the same calls, e.g. new Rectangle(3, 4).surface(), and the results are compared. A student who solved it in another way and gets the same result is right. “Suggest from the solution” writes the calls for you; look through them once.'), t('✓ = right with every value. Eye = look yourself: right but printed instead of returned, another name, a missing “;”, or the mistake is in another method (it counts only once). ✗ = another result; you see the call, your result and the one of the student.'), t('Checks never change points that are entered. ✓ proposes the full points of a line, ≈ is an estimate for the rest: take it over or type your own. A certain loop or method is only required when you add that check. A new check is best tried on an exercise first.'), t('Points, more or less: “Estimate the points” in a copy asks for your solution, runs the checks and shows e.g. ≈ 46 / 60 and the range. With a test chosen, the lines of its barème get the points, otherwise you type the total. Estimated points keep the sign ≈ until you change them or tick “Corrected”. The Scratch viewer shows them too.'), t('Files of the students: in a class (Hand-ins), a test or a hand-in, drop a zip, a folder or many files at once. Every file goes to the student whose name it has, first name or last name is enough. What is not clear is shown first and you choose. You find the files again on the page of the student.'), t('Click a line number to comment, add a remark and points; “Add solution” compares every project with yours (missing or misspelled methods); identical code is flagged.'), t('Print / PDF prints one student per page with line numbers and your comments.'), t('Checks for Scratch: drop the .sb3 files or the class zip in the code review and add your solution, one project per exercise. The planner plays both with the same clicks and keys and compares what happens on the stage. Which blocks were used does not matter.'), t('“Watch” shows the student’s stage next to yours. In “The stage” you try the project out yourself. Eye in Scratch = it happens, but with another key, another number, or by another figure: you decide.'), t('Scratch viewer → drop the .sb3 files or folders: German block lists, starter project detected, who did not hand in. The projects are saved with the students and can be opened again.'), t('Classroom tools → Name finder: paste an e-mail or list, the students are found and can be marked absent or as handed in.'), t('Choose the test at the top: every question of its barème gets a box for the points. “To the gradebook” enters points and remarks for the whole class.')], 'code')}
      ${sec(t('Set up once'), [t('Settings → enter your name, school and tutor; upload your school logo for Word documents.'), t('Classes → create each class (colour, language, trimester or semester, required tests, rules such as “no tests in the last 2 weeks”).'), t('Timetable → click the cells of your weekly lessons. The whole year appears in the calendar, holidays skipped.'), t('Students → paste the names or import the class list from Excel.'), t('Year plans → import your plan (.md or Excel) or build it from the timetable.'), t('New school year: Settings → School years & holidays → “Start new year”. Old classes go into the archive, new ones start with your year plan and your prepared lessons.')], 'settings')}
      ${sec(t('Every week'), [t('My week → see every lesson, what is not prepared yet, tests to write, observed lessons and hand-ins.'), t('“Topics from year plans” fills in the topics of the week in one click.'), t('Click a lesson to plan it: phases with times, homework, material. The Check tab shows what is still missing.'), t('After the lesson: tick it as done, write two lines in “After the lesson” — the reprise appears in the next lesson.'), t('A lesson is cancelled, in WebUntis or by you (⋯ → Does not take place)? Today shows it: “Move” puts it and the following ones one lesson later, the year plan too.'), t('⋯ → “Copy to another class or group” in a lesson: plan, F11 and files for the other half of the class or the parallel class.')], 'calendar')}
      ${sec(t('During and after a lesson'), [t('Today → “Teach” on the current lesson opens teach mode: phase timer, attendance (tap a name), participation +/−, random student and quick notes.'), t('“Projector” shows the goal, what students do and the timer on the big screen. Keys: Space = random student, → = next phase, P = projector. With the beamer as a second screen (extended, not mirrored) it gets its own window there, and names and notes stay on your screen.'), t('“End lesson” marks it done, keeps the homework, the reprise for next time and ticks the year plan.'), t('Lessons you did not close appear under “To close” on Today — one tap on Done, or “All done”.'), t('In the calendar week view you can drag a lesson or a test to another time or day with the mouse.')], 'play')}
      ${sec(t('Observed lesson (leçon suivie) and F11'), [t('IFEN & stage → New → Observed lesson: class and date. The F11 deadline is counted for you.'), t('“Prepare F11” opens that lesson with the F11 tab: objectives with checks, timed phases, questions with answers, hints, extra task, difficulties, argumentation, feedback you applied.'), t('The Check tab tests the plan against your tutor’s feedback rules.'), t('“Word” exports the F11 — in the built-in layout or filled into your own F11 template (Settings → Documents).'), t('After the lesson: write the Tops, Tips and remarks, then one concrete action per tip. Actions show in every lesson until you tick them; “Tips → my rules” adds the tips to the checker.')], 'eye')}
      ${sec(t('Tests'), [t('Tests → New test: class, date, barème (questions with points, competences if the class has them).'), t('The workflow counts back from the date: write it, send it to your tutor, version B, print.'), t('Barème (tab in the test): questions, criteria, expected answers, and what gives or takes points. Take it from Excel, Word, PDF or LaTeX, paste it, or take it from another test; export it the same way, also as a correction grid with one column per student.'), t('Another maximum, for example 30 instead of 60: “Change…” below the barème. The lines and the marks that are already there are converted, and one step back undoes it.'), t('“Points | %” in the gradebook, in a test and in the correction changes only what you see. Points are always stored.'), t('Copy by copy (tab in the test): tap the lines of the barème, the points add up. A case that is not covered: “Decision”. It is then offered for every student, and when you change its points later, all marks follow.'), t('After the test: mark per question in the Gradebook (a = absent, i = ill), write the remarks; the app suggests the sample and creates the make-up test for absent students.'), t('“Plan repetition lesson” opens the next lesson with the weakest questions as objectives.'), t('Marks in Excel? Copy the column and paste it into the first cell of the gradebook, or use “Paste marks” in the test. With names, the order does not matter.')], 'award')}
      ${sec(t('Templates'), [t('Tests & marks → Templates: keep a test with its correction key, barème and files, and say for which classes it is.'), t('“New test from it”: class, date and the new numbers. They change in Word, LaTeX, Excel, Java and Scratch files and in the barème.'), t('Write {x} in a file for a value that changes and {y} for a result: the correction key works it out by itself.', { x: '<code>{{prix=45}}</code>', y: '<code>{{=prix*3}}</code>' }), t('A test that worked well: “Save as template” in the test. “Export all” makes one .zip for another computer.')], 'layers')}
      ${sec(t('Documents to hand in'), [t('IFEN & stage → Documents: add each document with its deadline. Reminders appear on Today and in Tasks.'), t('Change the status when you hand it in; attach the file so you always have the version you sent.'), t('“Stage overview (Word)” lists sessions, hours, observed lessons and documents — handy for the portfolio.')], 'flag')}
      ${
        TOUCH_ONLY
          ? sec(
              t('Gestures'),
              [
                t(
                  'Slide the dates with your finger and tap a day. In the calendar pages you can also swipe the page to the next day, week or month.',
                ),
                t(
                  'Swipe a task, a test step, a document or a lesson to the right: done (or not done again). To the left: postpone it to another day.',
                ),
                t('Hold a lesson, test, task or hand-in for half a second, then drag it to another time or day.'),
                t('A mistake? The two arrows next to the search take back your last changes and bring them again.'),
                ...(IS_ANDROID
                  ? [
                      t(
                        'In Teams, the camera or your files: Share → School Planner. You choose the lesson, class or student it belongs to.',
                      ),
                      t(
                        'Widget: Settings → Widget on the home screen → Add. It shows the current lesson, the rest of the day and what is due. Triangle = teach mode, circle = done, a tap on the day opens it.',
                      ),
                    ]
                  : []),
                t(
                  'Hold a button of the bar at the bottom to put another page there. Hold the app icon: new task, teach now, timetable, gradebook.',
                ),
                t('Pull a menu down to close it. The back button closes the open menu or dialog first.'),
              ],
              'phone',
            )
          : sec(
              t('Drag & drop'),
              [
                t('Drag files or text from your computer onto a lesson, a class, a note, a test or a hand-in — they are attached there.'),
                t(
                  'Drop anywhere else and choose at the bottom: Save in Files, New note (text, .md and .txt become notes) or the current lesson.',
                ),
                t(
                  'Right mouse button on a lesson, test, task, file or class: everything you can do with it. Ctrl or Shift and a click selects several tasks or files.',
                ),
                t('In Files, drag a file onto a folder or a class. In the calendar, drag tasks, hand-ins and tests to another day.'),
                t(
                  'Touchpad: two fingers sideways turn the week in the calendar pages. Over a task or test step: to the right = done, to the left = postpone. With a mouse: the buttons at the end of the row, or the right mouse button.',
                ),
              ],
              'upload',
            )
      }
      ${sec(t('Safety of your data'), [t('Settings → Data & backup → Data safety: choose a backup folder (e.g. in OneDrive). Your data and every document are copied there after each change, with one copy per day.'), t('If you close a form with unsaved text, the planner asks first; if the tab closes, your text is kept as a draft and offered again.'), t('Everything is stored in this browser on this device. Settings → Data & backup → download a backup regularly.'), t('Version history keeps an automatic daily copy (the last 20 versions) — restore one if something went wrong.'), t('Open the planner in one tab only; a second tab is warned and kept in sync.')], 'database')}
      </div>
      <p class="faint">${t('Blocks, icons and speech bubbles look like in Scratch 3 because they are the original ones: © Scratch Foundation and MIT, free licences. The planner is not made or approved by the Scratch Foundation.')} <button type="button" class="btn sm" data-a="licences">${t('Licences')}</button></p>
    </div>`;
  },
};

A.licences = async () => {
  const text = await unpackLib('licences');
  if (text) modal({ title: t('Licences'), size: 'xl', body: `<pre class="licences">${esc(text)}</pre>` });
};
