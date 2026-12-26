"""Files of a school the way they really look: class lists, gradebooks, year plans, calendars, and files that are broken or far too long"""
import base64, datetime, io, sys

import openpyxl
from openpyxl.styles import PatternFill

from h import app

bad = 0
D, T = datetime.date, datetime.time


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


def b64(data):
    return base64.b64encode(data.encode() if isinstance(data, str) else data).decode()


def book(sheets, merge=()):
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    for name, rows in sheets.items():
        ws = wb.create_sheet(name)
        for r in rows:
            ws.append(r)
    for m in merge:
        ws.merge_cells(m)
    b = io.BytesIO()
    wb.save(b)
    return b.getvalue()


FILE = "const file=([n,b])=>new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],n);"
DETECT = "async x=>{" + FILE + "const d=await detectFile(file(x));if(d.frag)resolveClassMap(d.frag);return JSON.parse(JSON.stringify({type:d.type,frag:d.frag,error:d.error}))}"
PLAN = "async x=>{" + FILE + "return (await readPlanFile(file(x))).items.map(i=>[i.date,i.topic])}"
LIST = """async x=>{""" + FILE + """S.students=S.students.filter(s=>s.classId!=='zz');await importStudentsFromFile(file(x),'zz');
  return S.students.filter(s=>s.classId==='zz').map(s=>s.name+(s.group?' '+s.group:''))}"""

with app('desktop', lang='de') as a:
    ev = a.pg.evaluate
    ev("()=>S.classes.push({id:'zz',name:'5Z1',color:'#000000',periodType:'trimester'})")

    # ---------- times and dates
    times = {'14:05': '14:05', '14h05': '14:05', '14H': '14:00', '8 h 30': '08:30', '14.30 Uhr': '14:30', '2:05:00 PM': '14:05', '12:00 AM': '00:00', '14 Uhr': '14:00', '15.09.2026': '', '': '', '99:10': ''}
    got = {k: ev('v=>parseLooseTime(v)', k) for k in times}
    ok('times in every way of writing', got == times, got)
    dates = {'15.09.2026': '2026-09-15', '15/9/26': '2026-09-15', '2026-09-15': '2026-09-15', '15. September 2026': '2026-09-15', '1er octobre 2026': '2026-10-01', '6 Oct 2026': '2026-10-06', '14.09.-18.09.2026': '2026-09-14', '14.–18.09.2026': '2026-09-14', '28.12.-08.01.2027': '2026-12-28', '31.02.2027': None, '14.09-18': None}
    got = {k: ev('v=>parseLooseDate(v)', k) for k in dates}
    ok('dates, also weeks from … to', got == dates, got)
    days = [D(2026, 9, 1) + datetime.timedelta(n) for n in range(0, 330, 3)]
    got = ev(PLAN, ['p.xlsx', b64(book({'Deckblatt': [['Jahresplan']], 'Plan': [['Datum', 'Thema']] + [[d, f'Thema {i}'] for i, d in enumerate(days)]}))])
    ok('Excel dates of a whole year, on the second sheet', got == [[str(d), f'Thema {i}'] for i, d in enumerate(days)], got[:3])

    # ---------- class lists
    want = ['ADAM Zoé', 'BAUER Nils']
    lists = {
        'two columns': [['Nom', 'Prénom'], ['ADAM', 'Zoé'], ['BAUER', 'Nils']],
        'a title above': [['Namensliste 5G9'], [], ['Nachname', 'Vorname'], ['ADAM', 'Zoé'], ['BAUER', 'Nils']],
        'the name of the school above': [['Name der Schule: Lycée X'], ['Nr.', 'Name', 'Vorname'], [1, 'ADAM', 'Zoé'], [2, 'BAUER', 'Nils'], ['', 'Total', '2']],
        'one column': [['N°', 'Nom et prénom', 'Classe'], [1, 'ADAM Zoé', '5G9'], [2, 'BAUER Nils', '5G9']],
        'with dates of birth': [['Nom', 'Prénom', 'Date de naissance'], ['ADAM', 'Zoé', D(2012, 3, 4)], ['BAUER', 'Nils', D(2012, 5, 4)]],
        'the headings twice': [['Nom', 'Prénom'], ['ADAM', 'Zoé'], ['Nom', 'Prénom'], ['BAUER', 'Nils']],
    }
    for name, rows in lists.items():
        f = ['Liste 5G9.xlsx', b64(book({'Tabelle1': rows}))]
        r = ev(DETECT, f)
        ok('class list: ' + name, r['type'] == 'classlist' and [c['name'] for c in r['frag']['classes']] == ['5G9'] and [s['name'] for s in r['frag']['students']] == want, r)
        ok('… on the page of a class', ev(LIST, f) == want, ev(LIST, f))
    got = ev(LIST, ['x.csv', b64('Name;Gruppe\n1. Adam, Zoé;GR1\nBauer, Nils;Gr. 2\n')])
    ok('“Adam, Zoé” with groups, as CSV', got == ['Adam Zoé 1', 'Bauer Nils 2'], got)
    got = ev("async x=>{" + FILE + "S.students=S.students.filter(s=>s.classId!=='zz');S.students.push({id:'z1',classId:'zz',name:'Zoé Adam',order:0});await importStudentsFromFile(file(x),'zz');return S.students.filter(s=>s.classId==='zz').map(s=>s.name)}", ['l.xlsx', b64(book({'A': lists['two columns']}))])
    ok('who is there already is not added again', got == ['Zoé Adam', 'BAUER Nils'], got)
    r = ev(LIST, ['z.xlsx', b64(book({'A': [['Nom', 'Prénom'], ['ADAM', 'Zoé'], ['ADAM', 'Zoé']]}))])
    ok('two students with the same name are two', r == ['ADAM Zoé'] * 2, r)

    # ---------- gradebooks
    head = ['Student ID', 'Last Name', 'First Name', 'Test 1', 'Test 2 (/30)', 'Raw Avg', 'Application', 'Conduite', 'Teacher Comments']
    rows = [['Class Name:', '5G9'], ['TRIMESTER 1'], ['TEST SCORES (/60)'], head,
            [1, 'ADAM', 'Zoé', 45, '12,5', None, None, None, None],
            [2, 'BAUER', 'Nils', 'abs', 'i', None, '2', 'bien', 'Bon trimestre'],
            [3, 'DUPONT', 'Eva', 0, 12.75, None, None, 'bien', None],
            [4, 'KLEIN', 'Mia', ' 33 ', '?', None, None, None, 'Year-end: gut'],
            [5, 'KLEIN', 'Mia', '42/60', 31, None, None, None, None],
            ['TRIMESTER 2'], head, [1, 'ADAM', 'Zoé', 50, None, None, None, None, None]]
    G = b64(book({'5G9': rows}))
    r = ev(DETECT, ['g.xlsx', G])
    ok('gradebook', r['type'] == 'gradebook' and len(r['frag']['students']) == 5, r)
    marks = [[e['title'], e['maxPoints'], [x.get('points', x.get('status')) for x in e['results']]] for e in r['frag']['exams']]
    ok('every mark, also after a remark with “trimestre”', marks == [['T1 · Test 1', 60, [45, 'absent', 0, 33, 42]], ['T1 · Test 2', 30, [12.5, 'ill', 12.75, 31]], ['T2 · Test 1', 60, [50]]], marks)
    ok('what cannot be read is named', len(r['frag']['unread']) == 2 and '“?”' in r['frag']['unread'][0] and '31 / 30' in r['frag']['unread'][1], r['frag']['unread'])
    IMP = "async x=>{" + FILE + "const d=await detectFile(file(x));resolveClassMap(d.frag);const n=applyFrag(d.frag);commit();const c=S.classes.find(c=>c.name==='5G9').id;return [studentsOf(c).length,S.exams.filter(e=>e.classId===c).map(e=>studentsOf(c).map(s=>{const r=G.peek(e.id,s.id);return r?.status==='written'?r.points:r?.status??null})),n.replaced||0,studentsOf(c).map(s=>G.peekAdj(c,s.id,'','T1')?.value??null)]}"
    got = ev(IMP, ['g.xlsx', G])
    ok('into the planner; two students with one name keep their own marks', got[:2] == [5, [[45, 'absent', 0, 33, 42], [12.5, 'ill', 12.75, None, 31], [50, None, None, None, None]]], got)
    ev("()=>{const c=S.classes.find(c=>c.name==='5G9').id;const s=studentsOf(c);G.adjustment(c,s[2].id,'','T1').value=3;G.peek(S.exams.find(e=>e.classId===c).id,s[0].id).points=40}")
    got = ev(IMP, ['g.xlsx', G])
    ok('the same file again: nothing double, one mark changed, an empty cell takes nothing away', got[0] == 5 and len(got[1]) == 3 and got[2] == 1 and got[3][2] == 3, got)
    for name, top, h in (('French', [['Classe :', '5G9'], ['1er trimestre']], ['Matricule', 'Nom', 'Prénom', 'Devoir 1', 'Moyenne']), ('German', [['Klasse:', '5G9'], ['2. Semester']], ['Nr', 'Nachname', 'Vorname', 'Prüfung 1', 'Durchschnitt'])):
        r = ev(DETECT, ['n.xlsx', b64(book({'5G9': top + [h, [1, 'ADAM', 'Zoé', 45, 45]]}))])
        ok(name + ' gradebook', r['type'] == 'gradebook' and r['frag']['exams'][0]['period'] == ('T1' if name == 'French' else 'S2'), r)
    r = ev("x=>{const fr=newFrag('t');['5G8','5AG8'].forEach(n=>fr.classes.push({key:n,name:n}));return Object.values(resolveClassMap(fr))}")
    ok('“5G8” and “5AG8” in one file: only one of them is my class', r == ['c2', ''], r)

    # ---------- and back into the workbook of the school
    got = ev("""async x=>{""" + FILE + """const buf=await file(x).arrayBuffer();const c=S.classes.find(c=>c.name==='5G9').id;const s=studentsOf(c);
      G.peek(S.exams.find(e=>e.classId===c&&e.period==='T2').id,s[0].id).points=51.5;
      const p=await planWorkbookFill(buf,{marks:true,comps:true,adj:true,abs:true});const r=await applyWorkbookFill(buf,p);const u=new Uint8Array(await r.blob.arrayBuffer());return [p.skipped,btoa(String.fromCharCode(...u))]}""", ['g.xlsx', G])
    ws = openpyxl.load_workbook(io.BytesIO(base64.b64decode(got[1]))).active
    ok('one cell changed, the others as before', ws['D12'].value == 51.5 and ws['D5'].value == 45 and ws['D9'].value == 42 and ws['I6'].value == 'Bon trimestre', [[c.value for c in r] for r in ws.iter_rows()])
    ok('the absent student is named', any('BAUER' in x for x in got[0]), got[0])

    # ---------- year plans
    P = "s=>parsePlanText(s).map(i=>[i.date,i.topic,i.kind,i.done,i.hours])"
    got = ev(P, '| Datum | Thema | Std | Erledigt |\n|---|---|---|---|\n| 15/09/2026 | Funktion mit x und y | 2 | x |\n| 22/09/2026 | Ja / Nein-Fragen | 1,5 | nein |')
    ok('“x” and “Ja” in a topic', got == [['2026-09-15', 'Funktion mit x und y', 'lesson', True, 2], ['2026-09-22', 'Ja / Nein-Fragen', 'lesson', False, 1.5]], got)
    got = ev(P, '- 15.09. Variablen\n- Mo 21.9. Schleifen\n- 12.01. Felder\n- 1.2 kein Datum')
    ok('days without a year', [x[:2] for x in got] == [['2026-09-15', 'Variablen'], ['2026-09-21', 'Schleifen'], ['2027-01-12', 'Felder']], got)
    got = ev(P, '- 15/09/2026 Wiederholung nach den Ferien\n- 01/11/2026 Allerheiligenferien\n- 02/11/2026 Vacances de la Toussaint\n- 10/11/2026 Bilan avant les vacances')
    ok('holidays are left out, lessons around them are not', [x[1] for x in got] == ['Wiederholung nach den Ferien', 'Bilan avant les vacances'], got)
    got = ev(PLAN, ['p.xlsx', b64(book({'P': [['Jahresplan Thema Informatik'], ['Woche', 'Datum', 'Thema'], ['KW 38', D(2026, 9, 14), 'A'], [None, D(2026, 9, 16), None], ['KW 39', D(2026, 9, 21), 'C']]}, ['A3:A4', 'C3:C4']))])
    ok('a title above, cells merged over two lessons', got == [['2026-09-14', 'A'], ['2026-09-16', 'A'], ['2026-09-21', 'C']], got)
    got = ev("""()=>{let out;const o=exportRows,p=popMenu;exportRows=r=>{out=r};const c='c1';S.plans=S.plans.filter(p=>p.classId!==c);
      const items=[{id:'1',date:'2026-09-15',topic:'Test einer Bedingung',kind:'lesson',hours:1.5,done:true,notes:'Buch'},{id:'2',date:'2026-09-22',topic:'Ohne Computer',kind:'test',hours:2,done:false,notes:''}];
      S.plans.push({id:'p9',classId:c,title:'x',items});popMenu=(e,l)=>l.find(x=>x.icon==='download').act();A.planMore({dataset:{id:c}});exportRows=o;popMenu=p;
      const back=parsePlanRows(out).items;return JSON.stringify(back.map(({date,topic,kind,hours,done,notes})=>({date,topic,kind,hours,done,notes})))===JSON.stringify(items.map(({date,topic,kind,hours,done,notes})=>({date,topic,kind,hours,done,notes})))}""")
    ok('the exported year plan comes back the same', got is True)

    # ---------- calendars as CSV
    C = "s=>csvEvents(parseCsv(s)).map(e=>[e.date,e.endDate,e.start,e.end,e.summary,e.allDay])"
    got = ev(C, '"Betreff","Beginnt am","Beginnt um","Endet am","Endet um","Ort"\n"Sitzung","5.10.2026","14:00:00","5.10.2026","15:30:00","B1"\n"Ausflug","12.10.2026","00:00:00","14.10.2026","00:00:00",""')
    ok('Outlook', got == [['2026-10-05', '2026-10-05', '14:00', '15:30', 'Sitzung', False], ['2026-10-12', '2026-10-13', '', '', 'Ausflug', True]], got)
    got = ev(C, 'Subject,Start Date,Start Time,End Date,End Time\nMeeting,10/05/2026,2:00 PM,10/05/2026,3:30 PM\nTrip,10/13/2026,,10/14/2026,')
    ok('Google, with American dates', got == [['2026-10-05', '2026-10-05', '14:00', '15:30', 'Meeting', False], ['2026-10-13', '2026-10-14', '', '', 'Trip', True]], got)

    # ---------- files that are not as they should be
    wb = openpyxl.Workbook()
    wb.active.title = '5G9'
    for r in lists['two columns']:
        wb.active.append(r)
    wb.active['XFD1048576'].fill = PatternFill('solid', fgColor='FF0000')
    b = io.BytesIO()
    wb.save(b)
    r = ev(DETECT, ['Klasse.xlsx', b64(b.getvalue())])
    ok('a sheet coloured down to the last row', r['type'] == 'classlist' and len(r['frag']['students']) == 2, r)
    for n, data in (('leer.xlsx', b''), ('kaputt.xlsx', b'PK\3\4abc'), ('leer.csv', b''), ('x.json', b'null'), ('y.json', b'[1,'), ('z.docx', b'abc'), ('w.zip', b'abc'), ('q.ics', b''), ('p.pdf', b'%PDF-1.4 bad'), ('t.txt', b'\xff\xfeA\0B\0'), ('ohne', b'abc')):
        r = ev(DETECT, [n, b64(data)])
        ok('no crash: ' + n, r['type'] in ('file', 'doc', 'ics') and not r.get('frag'), r)
    slow = ev("""async()=>{const S0={'one line':'a b '.repeat(50000),spaces:' '.repeat(200000),lines:'\\n'.repeat(200000),dashes:'-'.repeat(200000),braces:'{'.repeat(100000),table:('| a '.repeat(30)+'|\\n').repeat(3000),plan:'15.09.2026 – Thema\\n'.repeat(20000),points:'a) Kriterium ....... / 4\\n'.repeat(5000)},out=[];
      for(const [k,s] of Object.entries(S0))for(const x of ['txt','md','csv','tex','ics']){const t=performance.now();const d=await detectFile(new File([s],'bareme '+k+'.'+x));const ms=performance.now()-t;if(ms>3000||d.error)out.push([k,x,Math.round(ms),d.error])}
      const t=performance.now();readStudents(parseCsv(S0.lines));Object.values(S0).forEach(s=>{parseLooseDate(s);parseLooseTime(s);planDate(s,true)});if(performance.now()-t>3000)out.push('dates');return out}""")
    ok('very long files are read quickly', slow == [], slow)
    ok('no errors', not a.errors, a.errors)
sys.exit(bad)
