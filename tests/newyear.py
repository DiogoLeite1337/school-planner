"""Starting a new school year: archive, new classes with the old plan and preparation."""
import sys

from h import app, go

SHOTS = '--shots' in sys.argv
bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


for mode, plat in (('desktop', 'browser'), ('phone', 'android')):
    with app(mode, plat=plat, now='2027-08-20T10:00:00+02:00', style='frost') as a:
        pg = a.pg
        ev = pg.evaluate
        M = mode + ': '
        before = ev('[S.students.length,S.lessons.length,S.examResults.length]')
        ev("async()=>{const l=S.lessons.find(l=>l.classId==='c3');l.objectives='Ziele X';l.topic='Alt';S.plans[0].items[2].date=l.date;S.plans[0].items[2].id='pi2';await addFiles([new File(['abc'],'Blatt.txt')],{});S.files.find(f=>f.name==='Blatt.txt').owner='lesson:'+l.id;commit()}")
        go(pg, 'today', 250)
        ok(M + 'Today says that the year is over', ev("!!document.querySelector('[data-a=newYear]')"))
        SHOTS and pg.screenshot(path=f'/tmp/sh/{mode}-over.png')
        ev("document.querySelector('[data-a=newYear]').click()")
        pg.wait_for_timeout(250)
        SHOTS and pg.screenshot(path=f'/tmp/sh/{mode}-newyear.png')
        pg.select_option('[data-class=c1] [data-mode]', 'archive')
        pg.select_option('[data-class=c2] [data-mode]', 'keep')
        pg.fill('[data-class=c2] [data-name]', '4G4')
        pg.click('.modal [data-ok]')
        pg.wait_for_timeout(600)
        c = ev('S.classes.filter(c=>!nonTeaching(c)).map(c=>[c.name,!!c.archived])')
        ok(M + 'classes', sorted(c) == sorted([['6C8 26/27', True], ['3GIG 26/27', True], ['1TPEL 26/27', True], ['4G4', False], ['3GIG', False], ['1TPEL', False]]), c)
        ok(M + 'nothing deleted', ev('[S.students.length,S.lessons.length,S.examResults.length]') == before)
        ok(M + 'year active, old timetable ended', ev("S.settings.activeYear==='2027–2028'&&S.timetable.every(s=>s.to==='2027-07-15')&&!occurrencesOn('2027-09-20').length"))
        ok(M + 'a version was saved before', ev("async()=>(await store.get('kv','snapIndex')).some(x=>x.label.includes('2027'))"))
        r = ev("()=>{const c=S.classes.find(c=>c.name==='3GIG');const p=planFor(c.id);return [p.items.length,p.items.every(i=>!i.date&&!i.done),p.items.filter(i=>i.from).length>0,studentsOf(c.id).length,matchClass('3GIG').id===c.id]}")
        ok(M + 'new class: plan without dates, no students, found by name', r == [20, True, True, 0, True], r)
        go(pg, 'plans/' + ev("S.classes.find(c=>c.name==='3GIG').id"), 250)
        ev("()=>{const c=S.classes.find(c=>c.name==='3GIG');S.timetable.push({id:'new',classId:c.id,day:1,start:'08:00',end:'08:50',room:'X',week:'all'});commit()}")
        pg.wait_for_timeout(200)
        ev("document.querySelector('[data-a=planUndated]').click()")
        pg.wait_for_timeout(200)
        d = ev("()=>{const c=S.classes.find(c=>c.name==='3GIG');const i=planFor(c.id).items.find(i=>i.from&&planContent(i).objectives==='Ziele X');return i&&[i.date,i.topic]}")
        ok(M + 'topics put onto the lessons of the new year', bool(d) and d[0] >= '2027-09-15', d)
        ev("d=>{const o=occurrencesOn(d).find(o=>classOf(o.classId).name==='3GIG');openLessonEditor(o.id)}", d[0])
        pg.wait_for_timeout(200)
        ok(M + 'the lesson opens with last year’s preparation', ev("document.querySelector('.modal [data-field=objectives] textarea').value") == 'Ziele X', ev("document.querySelector('.modal [data-field=objectives] textarea')?.value"))
        pg.click('.modal [data-ok]')
        pg.wait_for_timeout(400)
        ok(M + 'with a copy of its files', ev("d=>{const l=S.lessons.find(l=>l.date===d);return l.objectives+filesOf('lesson:'+l.id).map(f=>f.name)}", d[0]) == 'Ziele XBlatt.txt')
        ok(M + 'no errors', not a.errors, a.errors)
    with app(mode, plat=plat, now='2027-07-20T10:00:00+02:00') as a:
        ev = a.pg.evaluate
        n = ev('JSON.stringify([S.classes,S.plans,S.timetable,S.settings.activeYear])')
        ev("()=>withUndo('x',()=>startNewYear(nextYear(),Object.fromEntries(teachingClasses().map(c=>[c.id,{mode:'new',name:c.name}]))))")
        ev('A.undo()')
        a.pg.wait_for_timeout(100)
        ok(M + 'can be undone completely', ev('JSON.stringify([S.classes,S.plans,S.timetable,S.settings.activeYear])') == n)
print('bad', bad)

# a class that stays together: T1 begins again, the marks of the first year stay in the first year
with app('desktop', now='2027-07-20T10:00:00+02:00') as a:
    ev = a.pg.evaluate
    ev("""()=>{S.exams=S.exams.filter(e=>e.classId!=='c1');S.exams.push({id:'y1',classId:'c1',title:'First',date:'2026-11-03',period:'T1',maxPoints:60,weight:1,bareme:[],studentIds:[],importKey:'gb:6C8:T1:Test 1'});
      window.st=studentsOf('c1')[0].id;Object.assign(G.result('y1',st),{status:'written',points:50});Object.assign(G.adjustment('c1',st,'','T1'),{value:3});commit();
      startNewYear(nextYear(),{c1:{mode:'keep',name:'5C3'}});commit()}""")
    g = "G.periodGrade('c1',st,'','T1')?.final??null"
    ok('kept class: the new T1 is empty', ev(g) is None and not ev("G.examsFor('c1','','T1').length") and ev("G.peekAdj('c1',st,'','T1')") is None, ev(g))
    ok('… the workbook of the new year does not find last year’s test', ev("!S.exams.some(e=>e.importKey==='gb:6C8:T1:Test 1')"))
    ev("()=>{S.exams.push({id:'y2',classId:'c1',title:'Second',date:'2027-11-03',period:'T1',maxPoints:60,weight:1,bareme:[],studentIds:[]});Object.assign(G.result('y2',st),{status:'written',points:20});Object.assign(G.adjustment('c1',st,'','T1'),{value:-1});commit()}")
    ok('… the new marks count alone', ev(g) == 19, ev(g))
    ev("()=>{S.settings.activeYear='2026–2027';commit()}")
    ok('… and the old year still has its own', ev(g) == 53, ev(g))
    ok('synced under two names', ev("()=>{const k=S.adjustments.filter(x=>x.studentId===st&&x.period==='T1').map(x=>syncKeyOf('adjustments',x));return new Set(k).size===2&&k.length===2}"))
    # what stands in the bulletin decides
    r = ev("""()=>{S.settings.activeYear='2027–2028';G.adjustment('c1',st,'','T1').value=0;const o=[];for(const p of [29.4,29.5,30])for(const b of ['whole','none']){S.settings.bulletinRound=b;G.result('y2',st).points=p;invalidateCaches();const g=G.periodGrade('c1',st,'','T1');o.push([p,b,g.bulletin,g.pass])}return o}""")
    ok('29.5 becomes 30 in the bulletin and is enough', r == [[29.4, 'whole', 29, False], [29.4, 'none', 29.4, False], [29.5, 'whole', 30, True], [29.5, 'none', 29.5, False], [30, 'whole', 30, True], [30, 'none', 30, True]], r)
    ok('no errors', not a.errors, a.errors)
sys.exit(bad > 0)
