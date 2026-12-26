"""Android side by side with the page: buttons of a notification, “Share → School Planner”, data of the widget (the Kotlin part is made up here)."""
import base64, io, json, sys, zipfile

import h
from h import app, go

SHOTS = '--shots' in sys.argv
bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


h.MOCK_AND = """window.__a=[];window.__acts=[];window.__sh='';window.__done=0;window.SPAndroid={insets:()=>'{"top":0,"right":0,"bottom":0,"left":0}',storageState:()=>JSON.stringify({granted:true,allFiles:true}),requestStorage(){},pickFolder(){},setBars(){},
remindPlan:j=>window.__a.push(JSON.parse(j)),remindNow(){},remindOpened:()=>'',calBase:()=>'',calBaseSet(){},calFound:()=>'[]',remindActs:()=>{const a=JSON.stringify(window.__acts);window.__acts=[];return a},shared:()=>{const s=window.__sh;window.__sh='';return s},sharedDone:()=>window.__done++};localStorage.setItem('sp-remind',JSON.stringify({on:true}));"""

z = io.BytesIO()
with zipfile.ZipFile(z, 'w') as f:
    f.writestr('Rectangle/src/Main.java', 'public class Main {}')
FILES = {'/c/0/Foto.jpg': b'abc', '/c/1/Weber Tom - Rectangle.umz': z.getvalue(), '/c/2/Noten 5G8.xlsx': b'x'}

with app('phone', plat='android', style='frost', lang='de') as a:
    pg = a.pg
    ev = pg.evaluate
    # ---------- notifications
    plan = ev('remindPlan()')
    acts = {x['key']: x.get('acts') for x in plan}
    ev("()=>{S.tasks=[{id:'one',title:'Kopien drucken',due:addDaysISO(todayISO(),1),done:false,priority:'high',checklist:[]},{id:'t2',title:'Mit Zeit',due:addDaysISO(todayISO(),20),dueTime:'10:00',done:false,checklist:[]}];S.exams=[];S.dossier=[];S.assignments=[];S.training=[];S.customDays=[];commit();remindSend(true)}")
    p = ev('__a[__a.length-1]')
    e = [x for x in p['items'] if x['key'] == 'e:2026-12-15'] or [x for x in p['items'] if x['key'].startswith('e:') and 'Kopien' in x['title']]
    ok('one task: done, one day later, in 1 hour', [b['act'] for b in e[0]['acts']] == ['done:task:one', 'later:task:one:2026-12-17', 'snooze'] and [b['label'] for b in e[0]['acts']][0] == 'Erledigt', e)
    m = [x for x in p['items'] if x['key'].startswith('m:') and 'Kopien' in x['title']][0]
    ok('on the day itself the button says tomorrow', m['acts'][1]['label'] == 'Morgen' and m['acts'][1]['hours'] == 24, m)
    ok('lessons have no buttons', all('acts' not in x for x in p['items'] if x['ch'] == 'lesson'))
    ev("()=>{__acts=['later:task:one:2026-12-17'];window.__spActed()}")
    pg.wait_for_timeout(100)
    ok('later: the date is changed', ev("S.tasks[0].due") == '2026-12-17')
    ev("()=>{__acts=['done:task:one','done:task:gone','later:task:x:kaputt','nonsense'];window.__spOpened()}")
    pg.wait_for_timeout(150)
    ok('done, also asked for at the start; odd ones do nothing', ev("S.tasks[0].done") is True and not a.errors, a.errors)
    ev("()=>{__acts=['done:task:one'];remindSend(true)}")
    ok('done twice stays done', ev("S.tasks[0].done") is True)
    ok('the plan goes out again', ev("!__a[__a.length-1].items.some(x=>x.title.includes('Kopien'))"))
    # ---------- widget
    w = p['widget']
    day = sorted(w['lessons'])[0]
    ok('widget: lessons with time, room, place to open', day == '2026-12-15' and all(k in w['lessons'][day][0] for k in 'sento') and w['lessons'][day][0]['o'].startswith('lesson:'), w['lessons'].get(day))
    ok('widget: due and words', w['due']['2026-12-16'][0]['t'] == 'Kopien drucken' and w['text']['today'] == 'Heute' and len(w['text']['days']) == 7, w['due'])
    ok('widget: small', len(json.dumps(w)) < 30000, len(json.dumps(w)))
    ok('widget: a task has a button that ticks it off, in the words of the notifications', w['due']['2026-12-16'][0]['d'] == 'done:task:one' and w['due']['2026-12-16'][0]['w'] == '2026-12-16', w['due'])
    ok('widget: class colours', all(x['c'].startswith('#') for l in w['lessons'].values() for x in l), w['lessons'][day])
    r = ev("""()=>{const d='2026-12-15',l=occurrencesOn(d).filter(o=>o.start&&!classOf(o.classId).training)[0];
      S.exams=[{id:'w1',classId:l.classId,title:'Schleifen',date:d,flow:{steps:{}},criteria:[]},{id:'w2',classId:l.classId,title:'Abends',date:d,start:'20:00',flow:{steps:{}},criteria:[]}];
      S.training=[{id:'v1',type:'visit',title:'Besuch',date:d,start:'18:00',end:'19:00',location:'Saal 3',status:'planned'}];
      S.customDays=[{id:'k1',kind:'council',classId:l.classId,name:'x',start:d,end:d,time:'17:00',room:'B1'}];
      S.settings.theme='dark';S.settings.accent='#18181b';commit();const w=widgetData();S.settings.theme='light';S.settings.accent='#0f766e';S.exams=[];S.training=[];S.customDays=[];commit();return [w.lessons[d],Object.values(w.due).flat(),w.look,lessonName(l)]}""")
    day_, due_, look_, name_ = r
    ok('widget: a test is the topic of its lesson, or a line of its own in the evening', any(x['t'] == 'Test: Schleifen' and x['o'].startswith('lesson:') for x in day_) and any(x['s'] == '20:00' and x['e'] and x['o'] == 'ref:exam:w2' for x in day_), day_)
    ok('widget: class council and visit in the day', any(x['s'] == '17:00' and x['r'] == 'B1' and x['o'] == 'council:k1' for x in day_) and any(x['n'] == 'Besuch' and x['r'] == 'Saal 3' for x in day_), day_)
    ok('widget: in time order', [x['s'] for x in day_] == sorted(x['s'] for x in day_), day_)
    ok('widget: nothing twice', not any(x['o'] in ('ref:exam:w1', 'ref:exam:w2', 'ref:training:v1') for x in due_), due_)
    ok('widget: look of the planner, black is light in the dark', look_['dark'] is True and look_['accent'] == ['#18181b', '#e4e4e7'] and look_['on'][1] == '#18181b', look_)
    ev("()=>{window.__added=0;window.SPAndroid.widgetAdd=()=>{__added++;return true};go('settings')}")
    pg.wait_for_selector('#widgetCard')
    pg.locator('#widgetCard [data-a=widgetAdd]').tap()
    ok('settings: puts the widget on the home screen', ev('__added') == 1)
    SHOTS and (pg.locator('#widgetCard').scroll_into_view_if_needed(), pg.screenshot(path='/tmp/sh/widget.png'))
    ev("()=>remindOpen('new:task')")
    pg.wait_for_selector('.modal [name=title]')
    ok('plus: a new task', ev("document.querySelector('.modal [name=title]').value") == '')
    ev('modalStack.slice().forEach(m=>m.close());go("today")')
    ev("()=>{S.tasks.push({id:'t9',title:'Kurz vor dem Schließen',due:todayISO(),done:false,checklist:[]});commit();Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.visibilityState}")
    ok('leaving the app: the widget has the last change at once', 'Kurz vor dem Schließen' in json.dumps(ev('__a[__a.length-1].widget.due'), ensure_ascii=False))
    ev("()=>{S.tasks=S.tasks.filter(x=>x.id!=='t9');commit()}")
    ev("()=>{const T=todayISO();S.tasks=['a1','a2','a3'].map(id=>({id,title:'Aufgabe '+id,due:T,done:false,checklist:[]}));commit();clearToasts();__acts=['done:task:a1','done:task:a2','done:task:a3'];window.__spActed()}")
    pg.wait_for_timeout(150)
    ok('several circles: one message', ev("[S.tasks.every(x=>x.done),[...document.querySelectorAll('.toast button')].filter(b=>b.textContent==='Rückgängig').length]") == [True, 1], ev("[...document.querySelectorAll('.toast')].map(x=>x.innerText)"))
    ev("document.querySelector('.toast button').click()")
    pg.wait_for_timeout(150)
    ok('and one tap takes all of them back', ev("S.tasks.map(x=>x.done)") == [False] * 3, ev("S.tasks.map(x=>x.done)"))
    ev("()=>{clearToasts();S.tasks=[];commit()}")
    # ---------- share
    ev("fs=>{const inv=__TAURI__.core.invoke;__TAURI__.core.invoke=async(c,a)=>{if(c==='fs_stat'&&fs[a.path])return{size:1,mtime:1};if(c==='fs_read_b64')return fs[a.path];return inv(c,a)}}", {k: base64.b64encode(v).decode() for k, v in FILES.items()})

    def share(paths, text=''):
        ev("o=>{__sh=JSON.stringify(o);window.__spOpened()}", {'files': paths, 'text': text, 'failed': 0})
        pg.wait_for_selector('.modal [data-places]')
        pg.wait_for_timeout(250)
        return ev("[...document.querySelectorAll('.modal [data-places] .title')].map(x=>x.textContent)")

    name = ev("S.students.find(s=>s.classId==='c3').name")
    r = share(['/c/0/Foto.jpg'])
    ok('photo: lesson, files, note', 'Neue Notiz' in r and not any('Code' in x for x in r), r)
    pg.select_option('[data-cid]', 'c3')
    pg.wait_for_timeout(80)
    pg.select_option('[data-sid]', index=1)
    pg.wait_for_timeout(80)
    SHOTS and pg.screenshot(path='/tmp/sh/share.png')
    pg.locator('.modal [data-places] .list-row', has_text=ev("studentsOf('c3')[0].name")).tap()
    pg.wait_for_timeout(300)
    ok('kept with the student', ev("filesOf('student:'+studentsOf('c3')[0].id).map(f=>f.name)") == ['Foto.jpg'])
    ok('the copies are deleted', ev('__done') == 1)
    ev("openStudentProfile(studentsOf('c3')[0].id)")
    pg.wait_for_timeout(200)
    ok('shown on the page of the student', 'Foto.jpg' in ev("document.querySelector('.modal').innerText"))
    ev('modalStack.slice().forEach(m=>m.close())')
    r = share(['/c/1/Weber Tom - Rectangle.umz'])
    ok('Java project: code review first', 'Code' in r[0], r)
    pg.locator('.modal [data-places] .list-row').first.tap()
    pg.wait_for_function("location.hash.startsWith('#/code/')&&CR&&CR.projects")
    ok('review opened', ev('CR.projects.length') == 1)
    r = share(['/c/2/Noten 5G8.xlsx', '/c/0/Foto.jpg'])
    ok('table: can be read into the planner, class known from the name', any('einlesen' in x for x in r) and ev("document.querySelector('[data-cid]').value") == 'c2', r)
    ev('modalStack.slice().forEach(m=>m.close())')
    r = share([], 'Material für Montag\nhttps://example.org')
    ok('text: note and task', 'Neue Notiz' in r and 'Neue Aufgabe' in r, r)
    pg.locator('.modal [data-places] .list-row', has_text='Neue Aufgabe').tap()
    pg.wait_for_timeout(250)
    ok('task filled in', ev("document.querySelector('.modal [name=title]').value") == 'Material für Montag')
    ok('no errors', not a.errors, a.errors)
# computer: snooze is kept by the page
with app('desktop', plat='tauri') as a:
    ev = a.pg.evaluate
    ev("()=>{localStorage.setItem('sp-remind',JSON.stringify({on:true}));__spAct('snooze',{title:'X',body:'',open:'go:today',acts:[],ch:'due'})}")
    r = ev("()=>{const p=__calls.filter(c=>c[0]==='remind_plan').pop()[1].items.filter(x=>x.key.startsWith('s:'));return p.map(x=>[x.title,Math.round((x.at-Date.now())/60000)])}")
    ok('computer: again in an hour', r == [['X', 60]], r)
    ev("()=>{const id=S.tasks.find(t=>!t.done).id;window.__id=id;__spAct('done:task:'+id,{})}")
    a.pg.wait_for_timeout(100)
    ok('computer: done', ev("S.tasks.find(t=>t.id===__id).done") is True)
print('bad', bad)
sys.exit(bad > 0)
