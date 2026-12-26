"""Small things that went wrong once: teach mode, topics of the year plan, copies of a cancelled lesson, templates"""
import sys

from h import app, go

bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


with app('desktop', lang='en') as a:
    pg, ev = a.pg, a.pg.evaluate
    shut = "()=>modalStack.slice().forEach(m=>m.close())"

    # ---------- teach mode
    ids = ev("()=>occurrencesOn('2026-12-15').filter(o=>!nonTeaching(classOf(o.classId))).map(o=>o.id)")
    ev("id=>startTeach(id)", ids[0])
    pg.wait_for_function("route.page==='teach'")
    first = ev("route.args[0]")
    ev("()=>A.teachPick()")
    ok('a student is picked', pg.locator('.pick-banner').count() == 1)
    pg.keyboard.press('Control+p')
    ok('Ctrl P does not open the projector', ev("projOn") is False)
    ev("()=>startTeach(occurrencesOn('2026-12-16').find(o=>!nonTeaching(classOf(o.classId))).id)")
    pg.wait_for_function("id=>route.args[0]!==id", first)
    pg.wait_for_timeout(100)
    ok('the next lesson begins without the student of the last one', pg.locator('.pick-banner').count() == 0)
    go(pg, 'teach/nothing')
    pg.keyboard.press('Space')
    pg.keyboard.press('ArrowRight')
    ok('keys on a lesson that is gone do nothing', not a.errors, a.errors)

    # ---------- the year plan into the lessons
    got = ev("""()=>{const day='2027-01-12',c=S.classes.find(x=>x.name==='5G8').id;
      S.timetable=S.timetable.filter(s=>s.classId!==c);S.plans=S.plans.filter(p=>p.classId!==c);
      [['08:00','08:50'],['10:00','10:50']].forEach(([start,end],i)=>S.lessons.push({id:'day'+i,classId:c,date:day,start,end,topic:'',status:'planned',phases:[],attendance:{}}));
      S.plans.push({id:'px',classId:c,title:'P',items:[{id:'i1',date:day,topic:'One',kind:'lesson'},{id:'i2',date:day,topic:'Two',kind:'lesson'}]});
      syncPlanToLessons(c);return ['day0','day1'].map(id=>S.lessons.find(l=>l.id===id)).map(l=>l.topic+l.planItemId)}""")
    ok('two topics on one day: one for each lesson', got == ['Onei1', 'Twoi2'], got)

    # ---------- a copy of a cancelled lesson is an ordinary lesson
    ev("()=>{Object.assign(S.lessons.find(l=>l.id==='day0'),{status:'cancelled',cancelledBy:'untis',noMove:true});commit();openLessonEditor('day0')}")
    pg.locator('.modal [data-more]').click()
    pg.locator('.menu').get_by_text('Duplicate to another date').click()
    pg.locator('.modal').last.locator('input[type=date]').fill('2027-01-19')
    pg.locator('[data-yes]').click()
    got = ev("()=>{const l=S.lessons.find(l=>l.date==='2027-01-19'&&l.topic==='One');return [l?.status,'cancelledBy' in l,'noMove' in l]}")
    ok('the copy takes place', got == ['planned', False, False], got)
    ev(shut)

    # ---------- a template: what was typed is in the lesson, nothing is asked again
    ev("()=>{S.templates.push({id:'tp1',name:'Empty lesson',homework:'Page 4'});commit();openLessonEditor('day1')}")
    pg.locator('.modal [name=resources]').first.fill('Beamer')
    pg.wait_for_timeout(900)
    pg.locator('.modal-head').get_by_role('button', name='Templates').click()
    pg.locator('.menu').get_by_text('Empty lesson').click()
    pg.wait_for_timeout(200)
    got = ev("()=>{const l=S.lessons.find(l=>l.id==='day1');return [l.resources,l.homework,modalStack.length,document.querySelectorAll('[data-draft-banner]').length]}")
    ok('template taken over, one window, no draft', got == ['Beamer', 'Page 4', 1, 0], got)
    ev(shut)

    # ---------- tasks, timer, seats
    got = ev("()=>['#5G8 morgen','Korrigieren #5G8 fri !high'].map(x=>parseQuickTask(x).title)")
    ok('a task always has words', got == ['#5G8 morgen', 'Korrigieren'], got)
    ok('twenty timers, one sound output', ev("()=>{for(let i=0;i<20;i++)beep();const a=timerSound;beep();return !!a&&a===timerSound}"))
    go(pg, 'tools/seating/c1')
    plan = "JSON.stringify(S.seating.c1.seats)"
    pg.locator('[data-a=seatRandom]').click()
    first = ev(plan)
    pg.locator('[data-a=seatRandom]').click()
    ok('mixed again', ev(plan) != first)
    pg.locator('.toast button').last.click()
    pg.wait_for_timeout(100)
    ok('and the plan from before comes back', ev(plan) == first)
    ok('no errors', not a.errors, a.errors)
sys.exit(bad)
