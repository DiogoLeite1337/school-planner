"""A whole school year with WebUntis: every week the planner gets the export of that week (from Monday on, five months ahead, less and less
towards the end) and has to show exactly the lessons that take place: none missing, none twice, nothing invented in the past."""
from h import *
import datetime as dt

D = dt.date
WEEK = [  # class, subject, weekday, start, end, first day, last day
    ('3GIG', 'INFOR', 0, '08:00', '08:50', D(2026, 9, 15), D(2027, 7, 15)),
    ('3GIG', 'INFOR', 3, '10:00', '10:50', D(2026, 9, 15), D(2027, 3, 12)),  # moves in March (known since February) …
    ('3GIG', 'INFOR', 2, '10:50', '11:40', D(2027, 3, 13), D(2027, 7, 15)),  # … to Wednesday
    ('5G8', 'INFOR', 2, '13:30', '14:20', D(2026, 9, 15), D(2027, 7, 15)),  # half the class in turns
    ('6C8', 'SCNAT', 4, '08:50', '09:40', D(2026, 9, 15), D(2027, 7, 15)),
    ('1TPEL', 'ATELI1', 1, '13:30', '15:20', D(2026, 9, 15), D(2027, 1, 29)),
    ('1TPEL', 'ATELI2', 1, '13:30', '15:20', D(2027, 2, 16), D(2027, 7, 15)),
]
FREE = [(D(2026, 10, 31), D(2026, 11, 8)), (D(2026, 12, 19), D(2027, 1, 3)), (D(2027, 2, 6), D(2027, 2, 14)), (D(2027, 3, 27), D(2027, 4, 11)), (D(2027, 5, 29), D(2027, 6, 6))]
ONE = {D(2027, 5, 1), D(2027, 5, 6), D(2027, 5, 17), D(2027, 6, 23)}
CANCELLED = {('3GIG', D(2026, 11, 16)), ('3GIG', D(2027, 1, 18)), ('6C8', D(2027, 6, 25)), ('1TPEL', D(2027, 7, 6)), ('3GIG', D(2027, 7, 12))}
EXTRA = [('6C8', 'SCNAT', D(2027, 1, 13), '14:30', '15:20'), ('3GIG', 'INFOR', D(2027, 7, 13), '08:50', '09:40')]


def lessons(day):
    """what WebUntis says on this day about the whole year"""
    known = lambda f, l: (f, l) if day >= D(2027, 2, 15) else (f, D(2027, 7, 15)) if l == D(2027, 3, 12) else (l, f) if f == D(2027, 3, 13) else (f, l)
    off = {x for x in CANCELLED if (x[1] - day).days < 10}
    out = set()
    d = D(2026, 9, 15)
    while d <= D(2027, 7, 15):
        if d.weekday() < 5 and d not in ONE and not any(a <= d <= b for a, b in FREE):
            out |= {(c, s, d, a, b) for c, s, w, a, b, f, l in WEEK if w == d.weekday() and known(f, l)[0] <= d <= known(f, l)[1] and (c, d) not in off}
        d += dt.timedelta(1)
    return out | {(c, s, d, a, b) for c, s, d, a, b in EXTRA}


def groups(day):
    """the two halves of 5G8, lesson by lesson"""
    return {d: str(1 + i % 2) for i, d in enumerate(sorted(x[2] for x in lessons(day) if x[0] == '5G8'))}


def export(day):
    half = groups(day)
    first = day - dt.timedelta(day.weekday())
    last = first + dt.timedelta(150)
    ev = []
    for c, s, d, a, b in sorted(x for x in lessons(day) if first <= x[2] <= last):
        t = lambda h: f'{d:%Y%m%d}T{h.replace(":", "")}00'
        ev += ['BEGIN:VEVENT', f'UID:{abs(hash((c, d, a))) % 10**7}-1', f'DTSTART;TZID=Europe/Brussels:{t(a)}', f'DTEND;TZID=Europe/Brussels:{t(b)}', f'SUMMARY:{c} {s}' + (f' GR{half[d]}' if c == '5G8' else ''), 'LOCATION:B204', 'END:VEVENT']
    return '\r\n'.join(['BEGIN:VCALENDAR', 'PRODID:-//Untis//WebUntis//EN', *ev, 'END:VCALENDAR', ''])


SHOWN = """([from,to])=>{const o=[];for(let d=from;d<=to;d=addDaysISO(d,1))occurrencesOn(d).forEach(x=>{if(x.status!=='cancelled'&&!nonTeaching(classOf(x.classId)))o.push([classOf(x.classId).name,d,x.start,occGroup(x)].join(' ').trim())});return o}"""
bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print('ok  ' if cond else 'FAIL', name, '' if cond else str(info)[:500])


with app('desktop', seed=False, now='2026-09-14T08:00:00+02:00') as a:
    ev = a.pg.evaluate
    ev("""()=>{modalStack.slice().forEach(m=>m.close());S.settings.onboarded=true;['3GIG','6C8','1TPEL','5G8'].forEach((name,i)=>S.classes.push({id:'k'+i,name,color:'#2563eb',periodType:'trimester',room:'',level:'',language:'',info:'',mandatoryExams:0}));commit()}""")
    wrong = {}
    day = D(2026, 9, 14)
    while day <= D(2027, 7, 14):
        a.pg.clock.set_system_time(f'{day}T06:00:00+00:00')
        ev('t=>untisTake(t)', export(day))
        if day == D(2027, 1, 4):  # prepared well ahead: one lesson will be cancelled, one will lose its place in March
            ev("""()=>{for(const [d,topic] of [['2027-01-18','Prepared, cancelled'],['2027-03-18','Prepared, moved']]){const l=materialize(occurrencesOn(d).find(o=>classOf(o.classId).name==='3GIG')||{slotId:S.timetable.find(s=>+s.day===weekdayOf(d)&&classOf(s.classId).name==='3GIG').id,virtual:true,classId:'k0',date:d,start:'08:00',end:'08:50'});Object.assign(l,{topic,objectives:'x',status:'ready'})}commit()}""")
        half = groups(day)
        want = {(c, d, s + (' ' + half[d] if c == '5G8' else '')) for c, _, d, s, _ in lessons(day)}
        got = ev(SHOWN, ['2026-09-14', '2027-07-20'])
        horizon = day + dt.timedelta(140)
        want = sorted(f'{c} {d} {s}' for c, d, s in want if d <= horizon)
        got = sorted(x for x in got if x.split(' ')[1] <= str(horizon))
        diff = {('missing', x) for x in set(want) - set(got)} | {('too much', x) for x in set(got) - set(want)} | {('twice', x) for x in got if got.count(x) > 1}
        for x in diff:
            wrong.setdefault(x, str(day))
        day += dt.timedelta(7)
    # lessons cancelled before the first export that shows it, or changed later, may only be wrong until that export
    ok('every week the planner shows exactly the lessons of WebUntis', not wrong, sorted((w, k) for k, w in wrong.items()))
    print('    ', len(wrong), 'differences')
    r = ev("S.lessons.filter(l=>/^Prepared/.test(l.topic)).map(l=>[l.topic,l.status,l.date])")
    ok('a prepared lesson that does not take place is marked, nothing prepared is lost', sorted(r) == [['Prepared, cancelled', 'cancelled', '2027-01-18'], ['Prepared, moved', 'cancelled', '2027-03-18']], r)
    ok('weekly lessons stay weekly until the last week', ev("S.lessons.filter(l=>l.untisKey&&!l.topic).length") == len(EXTRA), ev("S.lessons.filter(l=>l.untisKey).map(l=>l.date+' '+l.start)"))
    # MyIFEN: a session that is cancelled or has gone is marked, one that comes back takes place
    r = ev("""()=>{const mk=l=>'BEGIN:VCALENDAR\\r\\n'+l.map(([u,d,s])=>`BEGIN:VEVENT\\r\\nUID:${u}\\r\\nDTSTART:${d}T080000Z\\r\\nDTEND:${d}T100000Z\\r\\nSUMMARY:Kurs ${u}\\r\\n${s||''}\\r\\nEND:VEVENT`).join('\\r\\n')+'\\r\\nEND:VCALENDAR';
      const o=[],st=()=>o.push(S.lessons.filter(l=>/^99/.test(l.icsUid||'')).map(l=>l.icsUid+(l.status==='cancelled'?'-':'+')+l.date.slice(8)).sort().join(' '));
      ifenTake(mk([['991','20270905'],['992','20270912'],['993','20270919'],['994','20271001']]));st();
      ifenTake(mk([['991','20270905'],['993','20270919','STATUS:CANCELLED'],['994','20271002']]));st();
      ifenTake(mk([['991','20270905'],['992','20270913'],['994','20271002']]));st();return o}""")
    ok('MyIFEN: cancelled, gone and moved sessions', r == ['991+05 992+12 993+19 994+01', '991+05 992-12 993-19 994+02', '991+05 992+13 993-19 994+02'], r)
    # marks and hand-ins never go to a student with nearly the same name
    r = ev("""()=>{const L=[['Lea','Weber'],['Lea','Weber Muller'],['Tom','Pinto'],['Tom','Pinto'],['Ana','Pinto']].map(([firstName,lastName],i)=>({id:i+1,firstName,lastName,name:lastName+' '+firstName}));
      return ['Weber Muller Lea','Lea Weber','Tom Pinto','Ana Pinto','Pinto'].map(n=>matchStudent(n,L)?.student.id||0)}""")
    ok('names: the whole name counts, two of the same name are left open', r == [2, 1, 0, 5, 0], r)
    ok('no errors', not a.errors, a.errors)
sys.exit(bool(bad))
