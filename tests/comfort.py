"""What makes the planner quicker to use: the head of a table that stays, arrow keys, going back to the same place, right mouse button,
several tasks or files at once, the bar at the bottom of the phone, photos, the window for the beamer, links from outside."""
import base64, sys
from h import app, go

BAD = []


def ok(name, cond, x=''):
    print('ok ' if cond else 'BAD', name, '' if cond else x)
    if not cond:
        BAD.append(name)


GB = "S.classes.find(c=>studentsOf(c.id).length>10&&S.exams.some(e=>e.classId===c.id&&!G.usesBareme(e))).id"
KEY = 'document.activeElement.dataset.key||""'


def marks(pg, M, touch):
    ev = pg.evaluate
    cid = ev(GB)
    # a second and third column, so that ← → have somewhere to go
    ev("cid=>{const e=S.exams.find(x=>x.classId===cid&&!G.usesBareme(x));for(const i of [1,2])S.exams.push({...deepClone(e),id:'more'+i,title:'More '+i});commit()}", cid)
    go(pg, 'grades/' + cid, 200)
    ok(M + 'at the top the real head is enough', not ev("$('.head-copy').classList.contains('on')"))
    ev('scrollTo(0,650)'); pg.wait_for_timeout(120)
    r = ev("""(()=>{const c=$('.head-copy'),w=c.nextElementSibling,b=$('#topbar').getBoundingClientRect().bottom,a=$$('th',c),z=$$('thead th',w);
      return {on:c.classList.contains('on'),gap:$('div',c).getBoundingClientRect().top-b,off:Math.max(...a.map((x,i)=>Math.abs(x.getBoundingClientRect().left-z[i].getBoundingClientRect().left)))}})()""")
    ok(M + 'the head stays below the top bar, above its columns', r['on'] and abs(r['gap']) < 2 and r['off'] < 1.5, r)
    if touch:
        ev("$('.head-keep .table-wrap').scrollLeft=90"); pg.wait_for_timeout(120)
        r = ev("(()=>{const c=$('.head-copy'),w=c.nextElementSibling;return [w.scrollLeft,c.firstElementChild.scrollLeft]})()")
        ok(M + 'and follows the table sideways', r[0] > 0 and r[0] == r[1], r)
    ev('scrollTo(0,0)')
    if touch:
        r = ev("[$('.head-keep .table-wrap thead').getBoundingClientRect().top,innerHeight]")
        ok(M + 'the first student is in the upper half', r[0] < r[1] * 0.42, r)
        pg.locator('[data-a=gbView]').tap(); pg.wait_for_timeout(150)
        pg.locator('.menu button', has_text='Percent').tap(); pg.wait_for_timeout(150)
        ok(M + 'points or percent in the menu', ev('inPercent()'))
        ev("A.markView({dataset:{v:'points'}})")
        return
    row = "(()=>{const t=$$('.table.gb tbody tr').find(r=>$$('.score-in',r).length>2);$('.score-in',t).focus();return $$('.score-in',t).map(x=>x.dataset.key)})()"
    keys = ev(row)
    pg.keyboard.press('ArrowRight'); ok(M + '→ next test', ev(KEY) == keys[1], ev(KEY))
    pg.keyboard.press('ArrowLeft'); ok(M + '← back', ev(KEY) == keys[0], ev(KEY))
    pg.keyboard.press('ArrowLeft'); ok(M + '← stays at the edge', ev(KEY) == keys[0])
    pg.keyboard.type('41'); pg.keyboard.press('ArrowLeft'); ok(M + '← inside a number moves the cursor', ev(KEY) == keys[0] and ev('document.activeElement.selectionStart') == 1)
    pg.keyboard.press('ArrowRight'); pg.keyboard.press('ArrowRight')
    ok(M + 'then to the next one, the mark is stored', ev(KEY) == keys[1] and ev("k=>{const [,e,s]=k.split(':');return G.result(e,s).points}", keys[0]) == 41)
    pg.keyboard.press('ArrowDown'); a = ev(KEY); ok(M + '↓ next student, same test', a != keys[1] and a.split(':')[1] == keys[1].split(':')[1], a)


def back(pg, M):
    ev = pg.evaluate
    cid = ev(GB)
    go(pg, 'grades/' + cid, 150); ev('scrollTo(0,300)'); pg.wait_for_timeout(60)
    go(pg, 'grades/%s/exam/%s' % (cid, ev("c=>S.exams.find(e=>e.classId===c).id", cid)), 150)
    ok(M + 'a new page begins at the top', ev('scrollY') == 0)
    ev('$("#backBtn").click()'); pg.wait_for_timeout(200); ok(M + 'the back button returns to the place', ev('scrollY') == 300, ev('scrollY'))
    go(pg, 'notes', 150); ev('history.back()'); pg.wait_for_timeout(250); ok(M + 'so does the browser, mouse or phone', ev('scrollY') == 300, ev('[location.hash,scrollY]'))
    go(pg, 'today', 100); go(pg, 'grades/' + cid, 150); ok(M + 'from the menu: at the top', ev('scrollY') == 0, ev('scrollY'))


def context(pg, M):
    ev = pg.evaluate
    items = "$$('.menu button').map(x=>x.innerText.trim())"
    go(pg, 'calendar', 250)
    e = pg.locator('.time-grid .ev[data-a=openLesson]').first
    lid = e.get_attribute('data-id')
    e.click(button='right'); pg.wait_for_timeout(120)
    m = ev(items)
    ok(M + 'menu of a lesson', 'Move …' in m and 'Does not take place…' in m and any(x.startswith('New test') for x in m), m)
    pg.locator('.menu button', has_text='Move …').click(); pg.wait_for_timeout(200)
    was = ev("id=>{const o=findOccurrence(id);return [o.date,o.start,o.end]}", lid)
    cls = ev('id=>findOccurrence(id).classId', lid)
    day = ev("d=>addDaysISO(d,1)", was[0])
    pg.locator('.modal [name=date]').fill(day); pg.locator('.modal [name=start]').fill('16:10')
    pg.locator('.modal-foot .btn.primary').click(); pg.wait_for_timeout(200)
    r = ev("d=>S.lessons.filter(l=>l.date===d&&l.start==='16:10').map(l=>[l.end,l.movedFrom?.date])", day)
    ok(M + 'moved, as long as before', len(r) == 1 and r[0][1] == was[0], r)
    ok(M + 'the old place is free', not ev("([d,s,c])=>occurrencesOn(d).some(o=>o.start===s&&o.classId===c)", was[:2] + [cls]))
    ev('A.undo()'); pg.wait_for_timeout(100); ok(M + 'undo', not ev("d=>S.lessons.some(l=>l.date===d&&l.start==='16:10')", day))
    pg.locator('.time-grid .ev[data-a=openExamEv]').first.click(button='right'); pg.wait_for_timeout(100)
    ok(M + 'menu of a test', 'Enter marks' in ev(items) and 'Barème' in ev(items), ev(items)); pg.keyboard.press('Escape'); ev('closeMenu()')
    # cancelled and back again
    r = ev("""(()=>{const o=occurrencesOn(todayISO()).find(x=>!nonTeaching(classOf(x.classId)));const n=CONTEXT.lesson(o.id).filter(Boolean).find(x=>x.label==='Does not take place…');n.act();modalStack.slice().forEach(m=>m.close());
      const l=S.lessons.find(x=>x.classId===o.classId&&x.date===o.date&&x.start===o.start);const a=l.status;CONTEXT.lesson(l.id).filter(Boolean).find(x=>x.label==='Takes place after all').act();return [a,S.lessons.find(x=>x.id===l.id).status]})()""")
    ok(M + 'does not take place, takes place after all', r[0] == 'cancelled' and r[1] in ('planned', 'ready'), r)
    go(pg, 'classes', 150); pg.locator('.class-card').nth(1).click(button='right'); pg.wait_for_timeout(100); ok(M + 'menu of a class', 'Gradebook' in ev(items), ev(items)); ev('closeMenu()')
    go(pg, 'tasks', 150); pg.locator('.task .title').first.click(button='right'); pg.wait_for_timeout(100); ok(M + 'menu of a task', {'Open', 'Done', 'Postpone …', 'Delete'} <= set(ev(items)), ev(items)); ev('closeMenu()')
    ok(M + 'text fields keep their own menu', ev("(()=>{const e=new MouseEvent('contextmenu',{bubbles:true,cancelable:true});$('[data-qtask] input').dispatchEvent(e);return !e.defaultPrevented&&!openMenuEl})()"))


def several(pg, M, touch):
    ev = pg.evaluate
    ev("for(let i=0;i<5;i++)S.tasks.push({id:'m'+i,title:'Many '+i,due:addDaysISO(todayISO(),30+i),done:false,priority:'low',checklist:[],repeat:i===0?'weekly':''});commit()")
    go(pg, 'tasks', 200)
    row = lambda i: pg.locator('[data-pick="task:m%d"] .title' % i)
    hit = (lambda i: row(i).tap()) if touch else (lambda i: row(i).click())
    pg.locator('[data-a=pickStart]').click(); hit(0); hit(1); hit(1); hit(2)
    ok(M + 'a tap selects, once more takes it out', ev('[...picked.ids].join()') == 'm0,m2' and not ev('modalStack.length'), ev('[...picked.ids]'))
    pg.locator('#pickbar .btn', has_text='Postpone').click(); pg.wait_for_timeout(150)
    pg.locator('.menu button', has_text='Tomorrow').click(); pg.wait_for_timeout(200)
    ok(M + 'postponed together', ev("['m0','m1','m2'].map(i=>S.tasks.find(x=>x.id===i).due===addDaysISO(todayISO(),1)).join()") == 'true,false,true' and ev('!picked'))
    ev('A.undo()'); pg.wait_for_timeout(80); ok(M + 'one step back for all', ev("['m0','m2'].every(i=>S.tasks.find(x=>x.id===i).due>addDaysISO(todayISO(),20))"))
    if not touch:
        go(pg, 'tasks', 100)
        row(1).click(modifiers=['Control']); row(4).click(modifiers=['Shift'])
        ok(M + 'Ctrl and Shift with the mouse', ev('[...picked.ids].join()') == 'm1,m2,m3,m4', ev('picked&&[...picked.ids]'))
        pg.keyboard.press('Escape'); ok(M + 'Esc ends it', ev('!picked&&!$("#pickbar")'))
    ev("pickStart('task','m0')"); hit(3); pg.locator('#pickbar .btn', has_text='Done').click(); pg.wait_for_timeout(150)
    ok(M + 'done together; the weekly one comes again', ev("S.tasks.filter(x=>x.done&&/^m[03]$/.test(x.id)).length") == 2 and ev("S.tasks.filter(x=>x.title==='Many 0'&&!x.done).length") == 1)
    ev("pickStart('task','m1')"); go(pg, 'notes', 100); ok(M + 'another page ends it', ev('!picked&&!$("#pickbar")'))
    ev("(async()=>{await addFiles([new File(['a'],'x.txt'),new File(['b'],'x.txt'),new File(['c'],'y.txt')]);commit()})()"); pg.wait_for_timeout(200)
    go(pg, 'files', 200); ev("pickStart('file')"); pg.locator('[data-a=pickAll]').click(); n = ev('picked.ids.size'); ok(M + 'all files', n >= 3 and n == ev("$$('.file-card').length"))
    with pg.expect_download() if not touch else _none() as d:
        if not touch: pg.locator('#pickbar .btn', has_text='Download').click()
    if not touch:
        import zipfile; names = zipfile.ZipFile(d.value.path()).namelist(); ok(M + 'one .zip, no name twice', len(names) == len(set(names)) == n and 'x (2).txt' in names, names)
    ev("pickStart('file',S.files.find(f=>f.name==='y.txt').id)"); pg.locator('#pickbar .btn', has_text='Move').click(); pg.wait_for_timeout(200)
    ev("(()=>{const s=$('.modal [name=classId]');s.value=S.classes[1].id})()"); pg.locator('.modal-foot .btn.primary').click(); pg.wait_for_timeout(150)
    ok(M + 'moved to a class', ev("S.files.find(f=>f.name==='y.txt').classId===S.classes[1].id") and ev('!picked'))


class _none:
    def __enter__(self): return self
    def __exit__(self, *a): return False


def phone(pg, M):
    ev = pg.evaluate
    label = "$$('#bottombar button').map(x=>x.innerText.trim().split('\\n')[0])"
    go(pg, 'today', 150); ok(M + 'usual bar', ev(label)[0] == 'Today' and 'Tasks' in ev(label), ev(label))
    ev("$$('#bottombar [data-place]')[2].dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))"); pg.wait_for_timeout(150)
    pg.locator('.menu button', has_text='Gradebook').tap(); pg.wait_for_timeout(150)
    ok(M + 'hold a button: another page', 'Gradebook' in ev(label) and 'Tasks' not in ev(label), ev(label))
    pg.locator('#bottombar button', has_text='Gradebook').tap(); pg.wait_for_timeout(200); ok(M + 'it opens and is marked', ev("route.page+' '+$('#bottombar .on').innerText.trim()").startswith('grades Gradebook'))
    ev("A.moreMenu($('#bottombar [data-a=moreMenu]'))"); pg.wait_for_timeout(120); ok(M + 'what left the bar is under “More”', ev("$$('.menu button').some(x=>x.innerText.trim().startsWith('Tasks'))")); ev('closeMenu()')
    ev("barSet(0,'p:grades')"); ok(M + 'no page twice', len(set(ev(label))) == 5 and ev(label)[0] == 'Gradebook', ev(label))
    go(pg, 'settings', 200); ok(M + 'the same in the settings', ev("$$('#barCard select').length") == 3)
    ev("S.settings.hideNav=['grades'];commit()"); ok(M + 'a hidden page leaves the bar', 'Gradebook' not in ev(label) and len(ev(label)) == 5, ev(label)); ev("S.settings.hideNav=[];localStorage.removeItem('sp-bar');commit()")
    # photo
    r = ev("""(async()=>{const c=document.createElement('canvas');c.width=3000;c.height=1500;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,3000,1500);x.fillStyle='#123';x.fillRect(100,100,900,300);
      const b=await new Promise(r=>c.toBlob(r,'image/jpeg'));const f=await smallerPhoto(new File([b],'IMG_1.jpg',{type:'image/jpeg'}));const i=await createImageBitmap(f);return [f.name,i.width,i.height,f.type]})()""")
    ok(M + 'a photo is made smaller and gets a name', r[1:] == [2200, 1100, 'image/jpeg'] and r[0].startswith('Photo 2026-12-15 10.2'), r)
    ev("startTeach(occurrencesOn(todayISO()).find(o=>!nonTeaching(classOf(o.classId))).id)"); pg.wait_for_timeout(250)
    with pg.expect_file_chooser() as fc: pg.locator('.teach-grid [data-a=photoTo]').tap()
    px = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
    fc.value.set_files([{'name': 'a.png', 'mimeType': 'image/png', 'buffer': px}]); pg.wait_for_timeout(400)
    ok(M + 'taken in teach mode it belongs to the lesson', ev("filesOf('lesson:'+route.args[0]).length") == 1)
    ok(M + 'the screen stays on', ev('window.__keep') is True, ev('window.__keep')); go(pg, 'today', 150); ok(M + 'and may go dark again', ev('window.__keep') is False)
    ok(M + 'links for the app icon', [x['open'] for x in ev('JSON.parse(window.__short)')] == ['new:task', 'teach:now', 'go:timetable', 'go:grades'])
    ev("remindOpen('teach:now')"); pg.wait_for_timeout(200); ok(M + 'teach now', ev('route.page') == 'teach')
    r = ev("(()=>{const w=widgetData();const l=w.lessons[todayISO()];return [l.some(x=>x.k===1),w.text.teach]})()"); ok(M + 'the widget knows what can be taught', r == [True, 'Teach mode'], r)


def beamer(pg, M):
    ev = pg.evaluate
    lid = ev("(()=>{const o=occurrencesOn(todayISO()).find(o=>!nonTeaching(classOf(o.classId)));const l=o.virtual?materialize(o):o;l.phases=[{title:'Start <b>',min:5,students:'Read'},{title:'Work',min:20}];l.goal='Loops';commit();return l.id})()")
    ev("Object.defineProperty(window.screen,'isExtended',{value:false,configurable:true})"); ev('id=>startTeach(id)', lid); pg.wait_for_timeout(250)
    ev('A.teachProjector()'); pg.wait_for_timeout(200); ok(M + 'one screen: over the planner', ev("!!$('.projector')&&!projWin")); ev('A.teachProjector()'); pg.wait_for_timeout(150)
    ev("Object.defineProperty(window.screen,'isExtended',{value:true,configurable:true});projLook()"); pg.wait_for_timeout(80)
    with pg.expect_popup() as p: pg.locator('[data-a=teachProjector]').click()
    w = p.value; w.wait_for_timeout(700)
    txt = w.inner_text('#p'); ok(M + 'two screens: a window of its own', 'Start <b>' in txt and 'Loops' in txt and ':' in txt and not ev("!!$('.projector')"), txt)
    ok(M + 'no names of students in it', not any(n in txt for n in ev("S.students.map(s=>s.name)")))
    w.keyboard.press('ArrowRight'); w.wait_for_timeout(700); ok(M + 'its keys work', 'Work' in w.inner_text('#p') and ev("id=>teachLesson(id).live.phase", lid) == 1)
    w.keyboard.press(' '); w.wait_for_timeout(700); ok(M + 'random student', ev('studentOf(teachPick).name') in w.inner_text('#p'))
    ev("A.teachExit()"); w.wait_for_timeout(700); ok(M + 'it goes on while the teacher looks at something else', not w.is_closed() and 'Work' in w.inner_text('#p') and ev('route.page') == 'today')
    ev("id=>{const l=teachLesson(id);markLessonDone(l);commit()}", lid); pg.wait_for_timeout(900); ok(M + 'the end of the lesson closes it', w.is_closed() and ev('!projWin'))


def window_page(ctx):
    """dist/projector.html, the page in the window on the beamer: its script has to be the one that its policy allows"""
    import pathlib
    pg = ctx.new_page()
    pg.goto((pathlib.Path(__file__).resolve().parent.parent / 'dist' / 'projector.html').as_uri())
    r = pg.evaluate("""(()=>{if(!window.__proj)return 'script blocked';window.__proj({html:'<b data-tk="phase">—</b><img src="data:," onerror="window.__bad=1">',tk:{phase:['4:59','soon']}});return document.querySelector('#p b').textContent+' '+document.querySelector('#p b').className})()""")
    pg.wait_for_timeout(200)
    ok('page for the beamer shows what it gets, and runs nothing from it', r == '4:59 soon' and not pg.evaluate('window.__bad'), r)
    pg.close()


KEEP = "Object.assign(window.SPAndroid,{keepOn(x){window.__keep=x},shortcuts(x){window.__short=x}});"
with app(mode='desktop') as a:
    marks(a.pg, 'computer: ', False); back(a.pg, 'computer: '); context(a.pg, 'computer: '); several(a.pg, 'computer: ', False); beamer(a.pg, 'computer: '); ok('no errors (computer)', not a.errors, a.errors); window_page(a.ctx)
with app(mode='phone', plat='android') as a:
    a.pg.evaluate(KEEP + 'linksLast="";remindSend(true)')
    marks(a.pg, 'phone: ', True); back(a.pg, 'phone: '); several(a.pg, 'phone: ', True); phone(a.pg, 'phone: '); ok('no errors (phone)', not a.errors, a.errors)
sys.exit(len(BAD) > 0)
