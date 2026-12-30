"""Changing things where they stand: menus by holding (phone) and right click (computer), swiping, selecting several, dragging into another order,
folders, lesson templates and the version history."""
import base64, sys
from h import app, go

BAD = []


def ok(name, cond, x=''):
    print('ok ' if cond else 'BAD', name, '' if cond else str(x)[:400])
    if not cond:
        BAD.append(name)


DATA = """()=>{S.dossier.push({id:'dx1',title:'Portfolio',due:'2027-05-01',status:'todo'},{id:'dx2',title:'Bilan',due:'2026-12-20',status:'draft'});
 S.plans=[{id:'pl',classId:'c3',title:'Plan',items:['2027-01-04','2027-01-06','2027-01-08','2027-01-11'].map((d,i)=>({id:'i'+i,date:d,topic:'Topic '+i,kind:'lesson',hours:1,done:false,section:'',notes:''}))}];
 S.customDays.push({id:'cx1',name:'School trip',start:'2027-01-20',end:'2027-01-20',type:'event'},{id:'cx2',name:'Free day',start:'2027-01-21',end:'2027-01-21',type:'noschool'});
 S.folders=['IFEN / M3','Empty'];S.files.push({id:'f1',name:'a.txt',type:'text/plain',size:3,added:todayISO(),folder:'IFEN / M3',classId:'',owner:''},{id:'f2',name:'b.txt',type:'text/plain',size:3,added:todayISO(),folder:'IFEN / M3',classId:'c1',owner:''});
 S.reviews.push({id:'r1',title:'Exercise 6',classId:'c3',created:'2026-12-10T10:00:00Z',projects:{},level:'auto',fileId:'rf'});S.files.push({id:'rf',name:'r.zip',type:'application/zip',size:1,added:todayISO(),folder:'Hand-ins',classId:'c3',owner:''});
 S.templates.push({id:'lt',name:'Standard',objectives:'x',questions:[{q:'a',a:'b'}],phases:[]});commit()}"""
SNAPS = """async()=>{for(const x of await store.get('kv','snapIndex')||[])await store.del('kv',x.key);const l=[];for(let i=0;i<5;i++){const key='snap:t'+i;await store.put('kv',key,JSON.stringify(S));
 l.push({key,day:'2026-12-1'+(5-i),at:'2026-12-1'+(5-i)+'T08:00:00.000Z',size:1000,label:i===2?'manual':'auto',lessons:1,students:1,exams:1,fileIds:[]})}await store.put('kv','snapIndex',l)}"""
KEYS = "async()=>(await store.get('kv','snapIndex')).map(x=>x.key.slice(5)).join()"
MENU = "$$('.menu button').map(x=>x.innerText.trim())"


def tools(pg, c):
    def T(typ, x=0, y=0):
        c.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [] if typ in ('touchEnd', 'touchCancel') else [{'x': x, 'y': y}]})

    def box(sel):
        pg.evaluate("$$('.toast').forEach(x=>x.remove())")  # a message may lie on top
        el = pg.locator(sel).first
        el.evaluate('e=>e.scrollIntoView({block:"center"})')
        pg.wait_for_timeout(120)
        return el.bounding_box()

    def hold(sel, dx=None):
        b = box(sel)
        x, y = b['x'] + (dx if dx is not None else min(b['width'] / 2, 120)), b['y'] + b['height'] / 2
        T('touchStart', x, y); pg.wait_for_timeout(620); T('touchEnd'); pg.wait_for_timeout(250)

    def swipe(sel, left):
        b = box(sel)
        y = b['y'] + b['height'] / 2
        a, z = (330, 60) if left else (60, 330)
        T('touchStart', a, y)
        for i in range(1, 9):
            T('touchMove', a + (z - a) * i / 8, y); pg.wait_for_timeout(14)
        T('touchEnd'); pg.wait_for_timeout(420)

    def carry(sel, to, dx=None):
        """hold, move onto another element, let go"""
        b = box(sel)
        x, y = b['x'] + (dx if dx is not None else min(b['width'] / 2, 120)), b['y'] + b['height'] / 2
        t = pg.locator(to).first.bounding_box()
        T('touchStart', x, y); pg.wait_for_timeout(560)
        for i in range(1, 9):
            T('touchMove', x + (t['x'] + t['width'] / 2 - x) * i / 8, y + (t['y'] + t['height'] / 2 - y) * i / 8); pg.wait_for_timeout(16)
        T('touchEnd'); pg.wait_for_timeout(300)

    return hold, swipe, carry


def yes(pg):
    pg.locator('.modal-foot .btn').last.click(); pg.wait_for_timeout(300)


# ------------------------------------------------------------------ phone
with app('phone', plat='android') as a:
    pg, ev = a.pg, a.pg.evaluate
    hold, swipe, carry = tools(pg, a.ctx.new_cdp_session(pg))
    ev(DATA); ev(SNAPS)
    tap = lambda text: (pg.locator('.menu button', has_text=text).first.tap(), pg.wait_for_timeout(250))
    close = lambda: (ev('closeMenu()'), pg.wait_for_timeout(120))

    go(pg, 'settings/data', 400)
    swipe('[data-pick="snap:snap:t1"]', True); ok('swiping a version to the left asks first', ev('modalStack.length') == 1)
    yes(pg); ok('then it is gone, with its data', ev(KEYS) == 't0,t2,t3,t4' and ev("async()=>!(await store.get('kv','snap:t1'))"), ev(KEYS))
    swipe('[data-pick="snap:snap:t0"]', True); ok('the newest version stays', ev('modalStack.length') == 0 and ev(KEYS).startswith('t0'))
    hold('[data-pick="snap:snap:t4"]'); m = ev(MENU); ok('holding a version opens its menu', {'Restore', 'Rename', 'Download', 'Select several', 'Delete'} <= set(m), m)
    tap('Lock'); ok('locked', ev("async()=>(await store.get('kv','snapIndex')).find(x=>x.key==='snap:t4').keep") is True)
    hold('[data-pick="snap:snap:t3"]'); tap('Select several'); ok('selecting several begins with it', ev("picked&&[...picked.ids].join()") == 'snap:t3')
    pg.locator('[data-pick="snap:snap:t2"]').tap(); pg.locator('[data-pick="snap:snap:t0"]').tap(); pg.wait_for_timeout(80)
    pg.locator('#pickbar .btn.danger').tap(); pg.wait_for_timeout(250); yes(pg)
    ok('several at once, the newest one stays', ev(KEYS) == 't0,t4', ev(KEYS))
    ev("async()=>{for(let i=0;i<20;i++)await takeSnapshot('n'+i)}"); ok('a locked version survives the tidying', 't4' in ev(KEYS).split(','), ev(KEYS))

    go(pg, 'notes', 250)
    hold('[data-id=n1]'); m = ev(MENU); ok('holding a note', 'Unpin' in m and 'Make a task of it' in m, m); ok('the note itself did not open', ev('modalStack.length') == 0)
    tap('Unpin'); ok('unpinned', not ev("S.notes.find(n=>n.id==='n1').pinned"))
    swipe('[data-id=n2]', False); ok('note to the right: pinned', ev("S.notes.find(n=>n.id==='n2').pinned"))
    swipe('[data-id=n2]', True); ok('note to the left: deleted', not ev("S.notes.some(n=>n.id==='n2')")); pg.locator('.toast button').last.tap(); pg.wait_for_timeout(200); ok('and back again', ev("S.notes.some(n=>n.id==='n2')"))
    b = pg.locator('[data-id=n1]').bounding_box(); pg.touchscreen.tap(b['x'] + 60, b['y'] + 30); pg.wait_for_timeout(250); ok('a short tap still opens it', ev('modalStack.length') == 1); ev("modalStack.slice().forEach(m=>m.close('x'))"); pg.wait_for_timeout(200)

    go(pg, 'assignments', 250)
    swipe('[data-pick="assign:a1"]', True); ok('hand-in to the left: another day', ev('!!openMenuEl')); tap('In a week'); ok('moved', ev("S.assignments.find(x=>x.id==='a1').due") == '2026-12-22')
    hold('[data-pick="assign:a1"]'); ok('holding a hand-in', 'Who handed in' in ev(MENU)); close()

    go(pg, 'exams', 250)
    step = ev("examNext(S.exams.find(x=>x.id==='e4')).k"); swipe('[data-swipe="exam:e4"]', False); ok('test to the right: its next step', ev("k=>S.exams.find(x=>x.id==='e4').flow.steps[k]?.done", step))
    hold('[data-swipe="exam:e4"]'); tap('Duplicate'); r = ev("S.exams.filter(e=>e.title.startsWith('Devoir en classe Java')).map(e=>[e.title,e.date])"); ok('a test can be duplicated', len(r) == 2 and r[1][1] == '', r); ev("modalStack.slice().forEach(m=>m.close('x'))"); pg.wait_for_timeout(200)

    go(pg, 'class/c1/students', 300)
    names = "studentsOf('c1').map(s=>s.id).slice(0,4).join()"; was = ev(names).split(',')
    hold('[data-pick="student:%s"]' % was[1]); ok('held and let go: the menu', 'Move up' in ev(MENU), ev(MENU)); close()
    carry('[data-pick="student:%s"]' % was[2], '[data-pick="student:%s"]' % was[0]); ok('held and moved: another place', ev(names).split(',')[:3] == [was[2], was[0], was[1]], ev(names)); ok('nothing is left over', ev("!document.querySelector('.touch-ghost,.dragging-src')&&![...document.body.classList].some(c=>c.startsWith('dnd'))"))

    go(pg, 'plans/c3', 300)
    hold('[data-item=i1]', 60); m = ev(MENU); ok('holding a topic', 'Insert topic after' in m, m); close()
    carry('[data-item=i3] .drag-grip', '[data-item=i1]', 12); r = ev("planFor('c3').items.map(i=>i.topic.slice(-1)+i.date.slice(5)).join(' ')"); ok('topics change places, dates stay', r == '001-04 301-06 101-08 201-11', r)

    go(pg, 'training/documents', 250)
    hold('[data-pick="doc:dx2"]', 30); tap('Handed in'); ok('document: status in the menu', ev("S.dossier.find(x=>x.id==='dx2').sentAt") == '2026-12-15')

    go(pg, 'calendar', 300); ev("()=>{S.settings.viewMobile='day';calCursor='2026-12-16';commit()}"); pg.wait_for_timeout(200)
    l = pg.locator('.time-grid .ev[data-a=openLesson]').first.get_attribute('data-id'); at = ev('id=>{const o=findOccurrence(id);return o.date+o.start}', l)
    hold('.time-grid .ev[data-a=openLesson]', 40); ok('holding a lesson in the calendar', 'Does not take place…' in ev(MENU), ev(MENU)); ok('it did not move', ev('id=>{const o=findOccurrence(id);return o&&o.date+o.start}', l) == at); close()
    go(pg, 'today', 250); hold('.tl-item[data-a=openLesson]'); ok('and on Today', any(x in ev(MENU) for x in ('Open', 'Plan it')), ev(MENU)); close()
    ok('no errors on the phone', not a.errors, a.errors)

# ------------------------------------------------------------------ computer
with app('desktop') as a:
    pg, ev = a.pg, a.pg.evaluate
    ev(DATA); ev(SNAPS)
    right = lambda sel: (pg.locator(sel).first.click(button='right'), pg.wait_for_timeout(150))
    item = lambda text: (pg.locator('.menu button', has_text=text).first.click(), pg.wait_for_timeout(250))

    go(pg, 'settings/data', 400); pg.locator('[data-a=entryMenu][data-entry="snap:snap:t1"]').click(); pg.wait_for_timeout(100); item('Rename'); pg.keyboard.type('Before the councils'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    ok('a version gets a name', 'Before the councils' in pg.locator('[data-snaps]').inner_text())
    ev("()=>{S.tasks=[];commit()}"); pg.locator('[data-k="snap:t1"]').click(); pg.wait_for_timeout(150); yes(pg); pg.wait_for_timeout(300); ok('restoring still works', ev('S.tasks.length') > 3)

    go(pg, 'files/folder:' + 'IFEN%20%2F%20M3', 250); ok('a folder with “/” in its name shows its files', ev("$$('#view .file-card').length") == 2, ev('route'))
    right('.folder-list [data-entry="folder:IFEN / M3"]'); item('Rename'); pg.keyboard.press('Control+a'); pg.keyboard.type('Stage'); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    ok('folder renamed, the page follows', ev("[S.files.find(f=>f.id==='f1').folder,S.folders.join(),route.args[0],$$('#view .file-card').length].join('|')") == 'Stage|Stage,Empty|folder:Stage|2', ev("[S.folders.join(),route.args[0]]"))
    right('.folder-list [data-entry="folder:Stage"]'); item('Delete the folder'); ok('folder deleted, files stay', ev("[S.files.filter(f=>f.id==='f1'||f.id==='f2').map(f=>f.folder).join(),S.folders.join()].join('|')") == ',|Empty', ev("S.folders"))

    go(pg, 'timetable', 300); d, s = ev("(()=>{const o=occurrencesOn('2026-12-16').find(x=>x.classId==='c3');return [o.date,o.start]})()")
    pg.locator('[data-drop="when:2026-12-16|%s"] .tt-ev' % s).first.drag_to(pg.locator('[data-drop="when:2026-12-17|08:00"]')); pg.wait_for_timeout(250)
    r = ev("S.lessons.filter(l=>l.classId==='c3'&&l.date==='2026-12-17').map(l=>l.start+'-'+l.end).join()"); ok('a lesson dragged to another day and period', r == '08:00-08:50', r)
    ev("()=>{ttView='usual';rerender()}"); pg.wait_for_timeout(150)
    pg.locator('[data-drag="slot:t2"]').first.drag_to(pg.locator('[data-drop="cell:4|13:30"]')); pg.wait_for_timeout(250)
    r = ev("(()=>{const s=S.timetable.find(x=>x.id==='t2');return [s.day,s.start,s.end].join()})()"); ok('a double period keeps its length', r == '4,13:30,15:20', r)
    ev("()=>{S.timetable.find(x=>x.id==='t4').source='untis';rerender()}"); pg.locator('[data-drag="slot:t4"]').first.drag_to(pg.locator('[data-drop="cell:4|08:00"]')); pg.wait_for_timeout(200); ok('WebUntis lessons stay where they are', ev("+S.timetable.find(x=>x.id==='t4').day") == 1 and 'WebUntis' in ev("$$('.toast').map(x=>x.innerText).join()"))

    go(pg, 'classes', 250); pg.locator('[data-drag="class:c3"]').drag_to(pg.locator('[data-drag="class:c1"]')); pg.wait_for_timeout(250); r = ev("teachingClasses().map(c=>c.id).join()"); ok('classes in another order', r == 'c3,c1,c2,c4', r)
    ok('the order survives saving and sync', ev("normalize({...deepClone(S),classes:[...deepClone(S).classes].reverse()}).classes.filter(c=>!nonTeaching(c)).map(c=>c.id).join()") == 'c3,c1,c2,c4')
    right('.class-card[data-entry="class:c4"]'); item('Archive'); ok('class archived from the menu', ev("S.classes.find(c=>c.id==='c4').archived") is True); right('[data-a=editClass][data-id=c4]'); item('Take out'); ok('and back', not ev("S.classes.find(c=>c.id==='c4').archived"))

    go(pg, 'training/documents', 250); pg.locator('[data-c=docDue][data-id=dx1]').fill('2027-06-01'); pg.wait_for_timeout(100); ok('date changed in the table', ev("S.dossier.find(x=>x.id==='dx1').due") == '2027-06-01'); ok('and no window opened', ev('modalStack.length') == 0)
    pg.locator('tr[data-id=dx1] strong').click(); pg.wait_for_timeout(200); ok('a click on the row opens it', ev('modalStack.length') == 1); ev("modalStack.slice().forEach(m=>m.close('x'))"); pg.wait_for_timeout(200)

    go(pg, 'lessons', 250); pg.locator('[data-a=manageTemplates]').click(); pg.locator('[data-tp=lt] .title').click(); pg.wait_for_timeout(250); pg.locator('.modal [name=name]').fill('Standard 50'); pg.locator('.modal-foot .btn.primary').click(); pg.wait_for_timeout(200)
    ok('lesson template edited, the rest of it stays', ev("(()=>{const x=S.templates.find(k=>k.id==='lt');return x.name==='Standard 50'&&x.questions.length===1})()"))

    # what the bar offers for every kind, and that all of it works
    for page, kind, n in [('notes', 'note', 2), ('assignments', 'assign', 2), ('class/c2/students', 'student', 3), ('plans/c3', 'plan', 2), ('settings/years', 'day', 2), ('training/documents', 'doc', 2), ('lessons', 'lesson', 3), ('code', 'review', 1)]:
        go(pg, page, 300); before = ev("JSON.stringify(S)")
        for label in ev("([k,n])=>{pickStart(k);pickRows().slice(0,n).forEach(x=>picked.ids.add(pickId(x)));pickDraw();return $$('#pickbar .pick-acts button').map(x=>x.innerText.trim())}", [kind, n]):
            if label in ('E-mail', 'Copy names'): continue
            ev("([k,n])=>{pickStart(k);pickRows().slice(0,n).forEach(x=>picked.ids.add(pickId(x)));pickDraw()}", [kind, n]); j = ev("JSON.stringify(S)")
            pg.locator('#pickbar .pick-acts button', has_text=label).first.click(); pg.wait_for_timeout(200)
            if ev('!!openMenuEl'): pg.locator('.menu button').last.click(); pg.wait_for_timeout(150)
            if ev("modalStack.length"): yes(pg)
            if ev("modalStack.length"): ev("modalStack.slice().forEach(m=>m.close('x'))"); pg.wait_for_timeout(150)
            ok(f'{kind}: {label} changes them and ends the selection', ev("JSON.stringify(S)") != j and ev('!picked'), ev("$$('.toast').map(x=>x.innerText)"))
            ev('A.undo()'); pg.wait_for_timeout(120)
        ok(f'{kind}: everything can be undone', ev("b=>{const s=x=>{x=typeof x==='string'?JSON.parse(x):deepClone(x);delete x.syncMeta;x.classes.forEach(c=>delete c.groups);for(const k in x)if(Array.isArray(x[k]))x[k]=x[k].map(y=>JSON.stringify(y,Object.keys(y&&typeof y==='object'?y:{}).sort())).sort();return JSON.stringify(x)};return s(b)===s(S)}", before))

    # files from outside on a template
    ev("()=>{const f=new File(['x'],'Sheet.docx');return handleDrop('tpl:tp2',{files:[f],text:''})}"); ok('a file can be dropped on a template', ev("accepts('tpl:tp2',{external:'files'})&&libFiles(libById('tp2')).length") == 1)
    ev("()=>{S.tasks.push({id:'z',title:'odd',due:'',priority:'critical',done:false,checklist:[],notes:''},{id:'y',title:'low',due:'',priority:'low',done:false,checklist:[],notes:''});commit()}"); go(pg, 'tasks', 200)
    ok('an unknown priority does not mix up the order', ev("$$('#view [data-pick]').map(x=>x.dataset.pick).filter(x=>/:(z|y)$/.test(x)).join()") == 'task:z,task:y')

    # every menu of every kind opens, in German and French too, and names nothing twice
    for lang in ('de', 'fr'):
        r = ev("""async l=>{S.settings.language=l;applyTheme();rebuildShell();commit();const bad=[];versionsShown=await versionList();const one={lesson:S.lessons[3].id,exam:'e1',task:'k2',file:'f1',class:'c1',note:'n1',assign:'a1',student:S.students[0].id,training:'o1',doc:'dx1',rule:S.feedbackRules[0]?.id,day:'cx1',slot:'t1',subject:'s1',year:S.years[0].name,folder:'Empty',plan:'i1',tpl:'tp1',review:'r1',snap:versionsShown[1].key};
          for(const k in CONTEXT){if(k==='council')continue;const li=one[k]!=null&&CONTEXT[k](one[k]);if(!li){bad.push(k+' –');continue}const t=menuLines(li).map(x=>x.label).filter(Boolean);if(new Set(t).size!==t.length||t.some(x=>/undefined|null/.test(x)))bad.push(k+': '+t)}return bad}""", lang)
        ok('menus in ' + lang, not [x for x in r if x != 'rule –'], r)
    ok('no errors on the computer', not a.errors, a.errors)

print('FAILED' if BAD else 'all good', len(BAD), BAD)
sys.exit(bool(BAD))
