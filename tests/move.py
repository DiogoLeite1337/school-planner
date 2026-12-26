"""Cancelled lessons move on with the year plan; copies for another class or group."""
import sys

from h import app, go

SHOTS = '--shots' in sys.argv
bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


# class cx: Monday 1 lesson, Thursday 1 lesson; class cg: Tuesday, groups in turns
SETUP = """()=>{S.lessons=[];S.exams=[];S.plans=[];S.slotExceptions=[];S.timetable=[{id:'m',classId:'c3',day:1,start:'08:00',end:'08:50',room:'A1'},{id:'t',classId:'c3',day:4,start:'10:00',end:'10:50',room:'A2'},{id:'g',classId:'c4',day:2,start:'08:00',end:'08:50',room:'B1',groupAlt:{ref:'2027-01-05',even:'1',odd:'2'}},{id:'h',classId:'c2',day:3,start:'08:00',end:'08:50',room:'B1'}];
 invalidateCaches();const L=(id,date,slot,topic,x={})=>S.lessons.push({id,classId:slot==='g'?'c4':'c3',slotId:slot,date,start:slot==='t'?'10:00':'08:00',end:slot==='t'?'10:50':'08:50',room:slot==='t'?'A2':'A1',topic,status:'planned',phases:[],attendance:{},notes:'',...x});
 window.L=L;const ds=lessonDates('c3','2027-01-04','2027-02-05').map(o=>o.date);S.plans.push({id:'p',classId:'c3',title:'P',items:ds.slice(0,6).map((d,i)=>({id:'i'+i,date:d,topic:'T'+i,kind:'lesson',done:false}))});
 L('a','2027-01-04','m','T0',{objectives:'x'});L('b','2027-01-07','t','T1');commit();return ds}"""

for mode, plat in (('desktop', 'browser'), ('phone', 'android')):
    with app(mode, plat=plat, now='2027-01-03T18:00:00+01:00', style='frost') as a:
        pg = a.pg
        ev = pg.evaluate
        M = mode + ': '
        ds = ev(SETUP)
        plan = lambda: ev("S.plans[0].items.map(i=>i.topic+' '+i.date)")
        les = lambda: ev("S.lessons.slice().sort((x,y)=>x.date<y.date?-1:1).map(l=>[l.id.length>2?'new':l.id,l.date,l.start,l.room,l.topic,l.status])")
        ok(M + 'nothing to move at first', ev('strandedLessons().length') == 0)
        # WebUntis takes the first lesson out
        ev("()=>{S.slotExceptions.push({slotId:'m',date:'2027-01-04',source:'untis'});const l=S.lessons[0];l.status='cancelled';l.cancelledBy='untis';l.notes='Not in WebUntis on this day.';commit()}")
        s = ev('strandedLessons().map(x=>[x.classId,x.date,x.start,x.lessons.length,x.items.length])')
        ok(M + 'the cancelled lesson is noticed once', s == [['c3', '2027-01-04', '08:00', 1, 1]], s)
        go(pg, 'today', 200)
        ok(M + 'it stands in the to-do list', ev("document.querySelectorAll('[data-a=moveBack]').length") == 1)
        SHOTS and pg.screenshot(path=f'/tmp/sh/{mode}-stranded.png')
        ev("document.querySelector('[data-a=moveBack]').click()")
        pg.wait_for_timeout(250)
        SHOTS and pg.screenshot(path=f'/tmp/sh/{mode}-moveback.png')
        ok(M + 'the window names the days', '7 Jan' in ev("document.querySelector('.modal').innerText"), ev("document.querySelector('.modal').innerText"))
        pg.click('.modal [data-ok]')
        pg.wait_for_timeout(200)
        want = [f'T{i} {ds[i + 1] if i + 1 < len(ds) else ""}' for i in range(6)]
        ok(M + 'year plan moved by one', plan() == [f'T{i} {ds[i + 1]}' for i in range(6)], (plan(), ds))
        r = les()
        ok(M + 'prepared lessons moved with their files and keep their id', [x for x in r if x[0] == 'a'] == [['a', '2027-01-07', '10:00', 'A2', 'T0', 'ready']] and [x for x in r if x[0] == 'b'][0][1:5] == [ds[2], '08:00', 'A1', 'T1'], r)
        ok(M + 'the day stays as cancelled', ['new', '2027-01-04', '08:00', 'A1', '', 'cancelled'] in r, r)
        ok(M + 'the note of WebUntis is gone', ev("S.lessons.find(l=>l.id==='a').notes") == '')
        ok(M + 'nothing left to move', ev('strandedLessons().length') == 0)
        ev('A.undo()')
        pg.wait_for_timeout(200)
        ok(M + 'undo brings everything back', plan() == [f'T{i} {ds[i]}' for i in range(6)] and ev('strandedLessons().length') == 1, plan())
        # tests and observed lessons stay where they are
        ev("d=>{S.exams.push({id:'E',classId:'c3',title:'DC',date:d,maxPoints:60,bareme:[],studentIds:[]});commit()}", ds[1])
        ev("moveLessonsBack(strandedLessons()[0]);commit()")
        ok(M + 'the day of the test is skipped', plan()[0] == f'T0 {ds[2]}' and plan()[1] == f'T1 {ds[1]}', (plan(), ds))
        # groups in turns
        ev(SETUP)
        r = ev("""()=>{L('g1','2027-01-05','g','G1 part');L('g2','2027-01-12','g','G2 part');L('g3','2027-01-19','g','G1 next');commit();const l=S.lessons.find(x=>x.id==='g1');l.status='cancelled';S.slotExceptions.push({slotId:'g',date:'2027-01-05'});commit();
          const x=strandedLessons()[0];moveLessonsBack(x);commit();return [x.group,...['g1','g2','g3'].map(i=>S.lessons.find(l=>l.id===i).date)]}""")
        ok(M + 'only the lessons of this group move', r == ['1', '2027-01-19', '2027-01-12', '2027-02-02'], r)
        # back in WebUntis
        r = ev("""()=>{const l={status:'cancelled',cancelledBy:'untis',topic:'x',phases:[],notes:'mine\\n'+t('Not in WebUntis on this day.')};uncancelLesson(l);return [l.status,l.notes,l.cancelledBy]}""")
        ok(M + 'a lesson that comes back is planned again', r == ['planned', 'mine', None], r)
        # random: nothing gets lost, no place is used twice, the order stays
        r = ev("""()=>{let seed=7;const rnd=n=>(seed=(seed*1103515245+12345)%2147483648)%n;const errs=[];
          for(let k=0;k<150;k++){S.lessons=[];S.slotExceptions=[];S.plans=[];S.exams=[];invalidateCaches();const ds=lessonDates('c3','2027-01-04','2027-04-01').map(o=>o);
            S.plans.push({id:'p',classId:'c3',items:ds.filter(()=>rnd(4)).map((o,i)=>({id:'i'+i,date:o.date,topic:'P'+i}))});ds.forEach((o,i)=>{if(rnd(3)===0)L('l'+i,o.date,o.slotId,rnd(4)?'L'+i:'')});
            if(rnd(2)){const o=ds[rnd(ds.length)];S.exams.push({id:'E',classId:'c3',title:'DC',date:o.date,bareme:[],studentIds:[]})}
            const o=ds[rnd(8)];S.slotExceptions.push({slotId:o.slotId,date:o.date});S.lessons.filter(l=>l.date===o.date).forEach(l=>{l.status='cancelled'});invalidateCaches();
            const before=S.lessons.filter(l=>l.topic).map(l=>l.topic),order=S.plans[0].items.map(i=>i.topic).join();const x=strandedLessons()[0];if(!x)continue;moveLessonsBack(x);invalidateCaches();
            const after=S.lessons.filter(l=>l.topic&&l.status!=='cancelled');if(before.some(t=>!after.some(l=>l.topic===t)))errs.push(k+' lost lesson');
            const keys=S.lessons.map(l=>l.slotId+l.date);if(new Set(keys).size!==keys.length)errs.push(k+' two in one place');
            const e=S.exams[0]?.date;const mv=S.plans[0].items.filter(i=>i.date!==e&&i.date);if(mv.map(i=>i.date).join()!==mv.map(i=>i.date).sort().join())errs.push(k+' order '+mv.map(i=>i.topic+i.date));
            if(S.plans[0].items.map(i=>i.topic).join()!==order)errs.push(k+' items');if(S.plans[0].items.some(i=>i.date&&S.slotExceptions.some(s=>s.date===i.date)))errs.push(k+' on the cancelled day');
            if(after.some(l=>S.plans[0].items.some(i=>0)))errs.push('x')}return errs.slice(0,5)}""")
        ok(M + '150 random plans: nothing lost, nothing doubled', r == [], r)
        # ---------- copy
        ev(SETUP)
        ev("""async()=>{S.students.filter(s=>s.classId==='c4').forEach((s,i)=>s.group=String(i%2+1));L('g1','2027-01-05','g','Schleifen',{objectives:'können …',homework:'S. 12',attendance:{x:'absent'},observationId:''});L('g3','2027-01-26','g','Schon da');const [f]=await addFiles([new File(['abc'],'Blatt.txt')],{});const F=S.files.find(x=>x.name==='Blatt.txt');F.owner='lesson:g1';commit();openCopyLesson(S.lessons.find(l=>l.id==='g1'),'g1')}""")
        pg.wait_for_timeout(300)
        SHOTS and pg.screenshot(path=f'/tmp/sh/{mode}-copy.png')
        rows = ev("[...document.querySelectorAll('.copy-row')].map(r=>[r.querySelector('strong').textContent,r.querySelector('input').checked,r.querySelector('select').selectedOptions[0].textContent])")
        ok(M + 'the other group comes first and is ticked', rows[0][0].endswith('Gr. 2') and rows[0][1] and not any(x[1] for x in rows[1:]) and '12 Jan' in rows[0][2], rows)
        pg.click('.modal [data-ok]')
        pg.wait_for_timeout(400)
        r = ev("()=>{const l=occurrencesOn('2027-01-12').find(o=>o.classId==='c4');return [l.topic,l.objectives,l.homework,Object.keys(l.attendance).length,l.status,occGroup(l),filesOf('lesson:'+l.id).map(f=>f.name),filesOf('lesson:g1').length]}")
        ok(M + 'copied with its file, without attendance', r == ['Schleifen', 'können …', 'S. 12', 0, 'ready', '2', ['Blatt.txt'], 1], r)
        # from the menu of the lesson
        ev("openLessonEditor('g1')")
        pg.wait_for_timeout(200)
        pg.click('.modal [data-more]')
        pg.wait_for_timeout(200)
        pg.locator('.menu button', has_text='Does not take place').click()
        pg.wait_for_timeout(300)
        ok(M + 'menu: does not take place → asks at once', 'does not take place' in ev("document.querySelector('.modal')?.innerText||''"))
        ok(M + 'no errors', not a.errors, a.errors)
print('bad', bad)
sys.exit(bad > 0)
