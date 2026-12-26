"""The files of the students: whose file is it, are they still there after a restart, and what happens when a name is not clear"""
import base64, io, json, os, subprocess, sys, zipfile

from h import app, go

bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


SHOTS = os.environ.get('SHOTS', '')
ROOT = __file__.rsplit('/tests/', 1)[0]
PROJECTS = json.loads(subprocess.check_output(['node', '-e', '''
const {proj}=require("./tests/scratch/programs.cjs");
const make=n=>proj({list:[{name:"Fisch",x:0,scripts:[[["event_whenflagclicked"],["motion_movesteps",{STEPS:n}]]]}]},{});
console.log(JSON.stringify([...Array(9).keys()].map(make)))'''], cwd=ROOT))


def sb3(n, when=(2026, 12, 1, 8, 0, 0)):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        z.writestr(zipfile.ZipInfo('project.json', when), json.dumps(PROJECTS[n]))
    return b.getvalue()


def zipped(files):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        for name, data in files.items():
            z.writestr(name, data)
    return b.getvalue()


FILES = """list=>list.map(([path,b64])=>{const f=new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],path.split('/').pop());if(path.includes('/'))f.relPath=path;return f})"""


def files(d):
    return [[k, base64.b64encode(v if isinstance(v, bytes) else v.encode()).decode()] for k, v in d.items()]


CLASS = """()=>{const mk=(c,names)=>{S.students=S.students.filter(s=>s.classId!==c);names.forEach((n,i)=>S.students.push({id:c+'-'+i,classId:c,name:n,order:i}))};
 const c=S.classes.find(x=>x.name==='5G8');S.classes.push({...c,id:'k6',name:'5G9'},{...c,id:'k4',name:'5G7'});
 mk('k6',['BRAUN Kilian','DA ZARCO Ana','FISCHER Tom','KLEIN Leo','KLEIN Mia','LI Bo','MEYER Jean-Paul','WEBER Noé']);
 mk('k4',['ADAM Zoé','BAUER Nils','PINTO Rui','DUPONT Eva']);commit()}"""
WHO = "([names,title])=>{const st=studentsOf('k6');return studentsOfPaths(names,st,[title||'','5G9']).map(x=>[x.id?studentOf(x.id).name:'',x.sure,x.maybe.length])}"
STORED = "()=>S.files.filter(f=>f.handin).map(f=>[f.name,f.owner?studentOf(f.owner.slice(8)).name:'',!!f.handin.check,!!f.handin.base,f.handin.paths.length])"

for eng in sys.argv[1:] or ('chromium',):
    M = eng + ': '
    with app('desktop', lang='en', engine=eng) as a:
        pg, ev = a.pg, a.pg.evaluate
        ev(CLASS)

        # ---------- names
        def who(*names, title=''):
            return ev(WHO, [list(names), title])

        ok(M + 'a last name of five letters', who('Braun.docx') == [['BRAUN Kilian', True, 0]], who('Braun.docx'))
        ok(M + 'a first name', who('Kilian.sb3', 'test_kilian_v2.sb3') == [['BRAUN Kilian', True, 0]] * 2, who('Kilian.sb3', 'test_kilian_v2.sb3'))
        ok(M + 'without accents', who('noe.zip', 'WEBER NOE.pdf') == [['WEBER Noé', True, 0]] * 2)
        ok(M + 'a name in two parts', who('DaZarco Ana.docx', 'zarco.docx', 'jean-paul.docx', 'Jean Paul Meyer/x.docx') == [['DA ZARCO Ana', True, 0]] * 2 + [['MEYER Jean-Paul', True, 0]] * 2, who('DaZarco Ana.docx', 'zarco.docx', 'jean-paul.docx', 'Jean Paul Meyer/x.docx'))
        ok(M + 'two students with this last name: nobody is chosen', who('Klein.docx') == [['', False, 2]], who('Klein.docx'))
        ok(M + 'the first name tells them apart', who('Klein Mia.docx', 'leo.docx') == [['KLEIN Mia', True, 0], ['KLEIN Leo', True, 0]])
        ok(M + 'a very short name only in full', who('Bo.docx') == [['', False, 0]] and who('Li Bo.docx') == [['LI Bo', True, 0]], who('Bo.docx', 'Li Bo.docx'))
        ok(M + 'another first name: to check', who('Weber Luc.docx') == [['WEBER Noé', False, 0]] and who('Weber Paul.docx') == [['', False, 2]], who('Weber Luc.docx'))
        ok(M + 'a slip of the pen', who('Fisher.docx') == [['FISCHER Tom', True, 0]], who('Fisher.docx'))
        ok(M + 'nobody', who('Projekt1.sb3', 'Scratch.sb3', 'Aufgabe 3.docx') == [['', False, 0]] * 3)
        got = who('5G9 Test/Braun Kilian_123_assignsubmission_file/Klein.sb3', '5G9 Test/Weber Noé_124_assignsubmission_file/Klein.sb3', title='Test')
        ok(M + 'the folder counts, not the exercise', [g[:2] for g in got] == [['BRAUN Kilian', True], ['WEBER Noé', True]], got)
        got = who('Braun/A1.sb3', 'Braun/Weber.sb3')
        ok(M + "somebody else's name in the folder: to check", got == [['BRAUN Kilian', True, 0], ['BRAUN Kilian', False, 0]], got)
        got = who('Übung 1/Kilian.docx', 'Übung 2/Kilian.docx', 'Übung 1/Tom.docx')
        ok(M + 'a folder for each exercise', [g[0] for g in got] == ['BRAUN Kilian', 'BRAUN Kilian', 'FISCHER Tom'], got)

        # ---------- Scratch: what is opened is kept
        go(pg, 'scratch')
        ev("()=>{SBX.classId='k4'}")  # the viewer proposes a class; the names say another one
        cls = zipped({'Klasse/Braun Kilian/spiel.sb3': sb3(1), 'Klasse/Braun Kilian/start.sb3': sb3(0), 'Klasse/FISCHER Tom/spiel.sb3': sb3(2), 'Klasse/FISCHER Tom/start.sb3': sb3(0, (2026, 12, 2, 9, 0, 0)),
                      'Klasse/Mia/spiel.sb3': sb3(3), 'Klasse/Mia/start.sb3': sb3(0), 'Klasse/Klein/spiel.sb3': sb3(4), 'Klasse/__MACOSX/x.sb3': b'no'})
        ev("async l=>{const f=(" + FILES + ")(l);await sbFromFiles(f)}", files({'Scratch 5G9.zip': cls}))
        pg.wait_for_timeout(300)
        got = sorted(ev(STORED))
        ok(M + 'every student has the project', [g[:3] for g in got if g[0] == 'spiel.sb3'] == [['spiel.sb3', '', True], ['spiel.sb3', 'BRAUN Kilian', False], ['spiel.sb3', 'FISCHER Tom', False], ['spiel.sb3', 'KLEIN Mia', False]], got)
        ok(M + 'the starter project once', [g for g in got if g[3]] == [['start.sb3', '', False, True, 3]], got)
        ok(M + 'the class of the names', ev("SBX.classId") == 'k6' and ev("S.files.filter(f=>f.handin).every(f=>f.classId==='k6')"))
        ok(M + 'the viewer shows it', ev("[...document.querySelectorAll('.sb-student-head h2')].map(x=>x.textContent)") == ['Braun Kilian', 'FISCHER Tom', 'Klein', 'KLEIN Mia (Mia)'], ev("[...document.querySelectorAll('.sb-student-head h2')].map(x=>x.textContent)"))
        ok(M + 'and says that it is saved', 'Saved' in ev("document.querySelector('#view .callout').innerText"), ev("document.querySelector('#view').innerText.slice(0,400)"))
        n = ev("S.files.length")
        ev("async l=>{const f=(" + FILES + ")(l);await sbFromFiles(f)}", files({'Scratch 5G9.zip': cls}))
        ok(M + 'the same zip again: nothing double', ev("S.files.length") == n, ev(STORED))

        # who has what: give the open one to somebody
        if SHOTS:
            pg.screenshot(path=SHOTS + '1.png')
        sid = ev("SBX.handin")
        ev("id=>openHandIns(id)", sid)
        first = ev("document.querySelector('.hi-row').className+' '+[...document.querySelectorAll('.hi-row select')][0].options[1].text")
        if SHOTS:
            pg.wait_for_timeout(300)
            pg.screenshot(path=SHOTS + '2.png')
        ok(M + 'the unclear one comes first, with the two names on top', 'check' in first and first.endswith('KLEIN Leo'), first)
        pg.locator('.hi-row select').first.select_option('k6-3')
        ok(M + 'given by hand', ['spiel.sb3', 'KLEIN Leo', False, False, 1] in ev(STORED), ev(STORED))
        pg.locator('[data-hi-ok]').click()
        ev("async l=>{const f=(" + FILES + ")(l);await sbFromFiles(f)}", files({'Scratch 5G9.zip': cls}))
        ok(M + 'the choice stays with the next upload', ev("S.files.length") == n and ['spiel.sb3', 'KLEIN Leo', False, False, 1] in ev(STORED), ev(STORED))
        ok(M + 'the viewer knows it too', ev("SBX.students.find(s=>s.folder==='Klein').studentId") == 'k6-3')

        # after a restart
        ev("async()=>{commit();await saveNow?.()}") if ev("typeof saveNow") == 'function' else pg.wait_for_timeout(1500)
        pg.wait_for_timeout(800)
        pg.reload()
        pg.wait_for_function("document.querySelector('#view')?.children.length>0&&typeof S==='object'&&S?.files?.length>0")
        go(pg, 'scratch', 300)
        ok(M + 'after a restart the hand-ins are listed', 'Scratch 5G9' in ev("document.querySelector('#view').innerText"))
        pg.locator('[data-a=sbStored]').first.click()
        pg.wait_for_function("document.querySelectorAll('.sb-student').length===4")
        ok(M + 'and open again with their students', ev("SBX.students.map(s=>s.studentId)") == ['k6-0', 'k6-2', 'k6-3', 'k6-4'], ev("SBX.students.map(s=>s.studentId)"))
        ev("()=>openStudentProfile('k6-0')")
        ok(M + 'on the page of the student', 'spiel.sb3' in ev("document.querySelector('.modal').innerText") and 'Scratch 5G9' in ev("document.querySelector('.modal').innerText"))
        ev("()=>modalStack.slice().forEach(m=>m.close())")
        ev("()=>A.sbReview()")
        pg.wait_for_function("route.page==='code'&&S.reviews.length>0&&CR?.projects?.length===4")
        ok(M + 'to the correction', ev("CR.projects.length") == 4 and ev("S.reviews.at(-1).classId") == 'k6' and ev("S.files.filter(f=>f.handin).length") == n - ev("S.files.filter(f=>!f.handin&&!f.owner?.startsWith('review')).length"))

        # ---------- any file for a hand-in
        ev("()=>{S.assignments.push({id:'as1',classId:'k6',title:'Text',due:'2026-12-20',submissions:{},description:''});commit();openAssignment('as1')}")
        pg.locator('.modal [data-a=hiUpload]').click()
        docs = {'Kilian Text.docx': b'one', 'fischer.docx': b'two', 'Klein.docx': b'three', 'Notizen.docx': b'four', 'Tom 2.docx': b'five'}
        pg.locator('[data-hi-files]').set_input_files([{'name': k, 'mimeType': '', 'buffer': v} for k, v in docs.items()])
        pg.wait_for_function("document.querySelectorAll('.hi-row').length===5")
        got = {g[0]: g[1:3] for g in ev(STORED)}
        ok(M + 'documents go to their students', got['Kilian Text.docx'] == ['BRAUN Kilian', False] and got['fischer.docx'] == ['FISCHER Tom', False] and got['Tom 2.docx'] == ['FISCHER Tom', False], got)
        ok(M + 'unclear ones are kept and shown', got['Klein.docx'] == ['', True] and got['Notizen.docx'] == ['', True], got)
        ok(M + 'the hand-in is ticked', ev("Object.entries(S.assignments.find(a=>a.id==='as1').submissions).map(([k,v])=>k+v.status).sort()") == ['k6-0submitted', 'k6-2submitted'])
        ok(M + 'who is missing', 'WEBER Noé' in ev("document.querySelector('.modal').innerText"))
        pg.locator('.modal [data-hi-del]').click()
        pg.locator('.modal').last.get_by_role('button', name='Delete').last.click()
        pg.wait_for_function("!S.files.some(f=>f.name==='fischer.docx')")
        pg.locator('.toast button').first.click()
        pg.wait_for_function("S.files.some(f=>f.name==='fischer.docx')")
        ok(M + 'delete, and one step back', len(ev(STORED)) >= 5)

        # ---------- one zip per student, a folder with very many files, the wrong class
        many = {f'Weber Noe/projekt/src/K{i}.java': f'class K{i}' + '{}' for i in range(30)} | {'Weber Noe/lies.txt': 'x', 'Kilian/A.java': 'class A{}'}
        ev("()=>modalStack.slice().forEach(m=>m.close())")
        ev("async l=>{await uploadHandIns((" + FILES + ")(l),{classId:'k6'})}", files(many))
        got = [g for g in ev(STORED) if g[0] in ('Weber Noe.zip', 'A.java')]
        ok(M + 'a folder with many files stays together', sorted(g[:2] for g in got) == [['A.java', 'BRAUN Kilian'], ['Weber Noe.zip', 'WEBER Noé']], got)
        ev("()=>modalStack.slice().forEach(m=>m.close())")
        ev("async l=>{await uploadHandIns((" + FILES + ")(l),{classId:'k6',title:'Zips'})}", files({'Kilian.zip': zipped({'a.txt': '1'}), 'Tom.zip': zipped({'a.txt': '2'})}))
        ok(M + 'one zip per student', sorted(g[1] for g in ev(STORED) if g[0] == 'a.txt') == ['BRAUN Kilian', 'FISCHER Tom'], ev(STORED))
        ev("()=>modalStack.slice().forEach(m=>m.close())")
        ev("async l=>{await uploadHandIns((" + FILES + ")(l),{classId:'k4',title:'Falsch'})}", files({'Kilian b.txt': 'b1', 'Fischer b.txt': 'b2'}))
        ok(M + 'the wrong class is noticed', '5G9' in ev("document.querySelector('.modal .callout')?.innerText||''"))
        pg.locator('[data-hi-other]').click()
        ok(M + 'and changed with one tap', sorted(g[1] for g in ev(STORED) if g[0].endswith(' b.txt')) == ['BRAUN Kilian', 'FISCHER Tom'], ev(STORED))
        got = ev("async()=>zipList(new Uint8Array(await (await handInZip(S.files.at(-1).handin.id)).arrayBuffer())).map(e=>e.name).sort()")
        ok(M + 'back as a zip, a folder per student', got == ['BRAUN Kilian/Kilian b.txt', 'FISCHER Tom/Fischer b.txt'], got)

        # ---------- the same file for two tests, days later, one half of the class
        ev("()=>modalStack.slice().forEach(m=>m.close())")
        ev("()=>{S.assignments.push({id:'as2',classId:'k6',title:'A',due:'2026-12-01',submissions:{}},{id:'as3',classId:'k6',title:'B',due:'2026-12-01',submissions:{}});commit()}")
        for i in ('as2', 'as3'):
            ev("async([l,to])=>{await uploadHandIns((" + FILES + ")(l),{classId:'k6',title:to,to:'assign:'+to})}", [files({'Kilian same.txt': 'same'}), i])
            ev("()=>modalStack.slice().forEach(m=>m.close())")
        got = ev("()=>S.files.filter(f=>f.name==='Kilian same.txt').map(f=>f.handin.to).sort()")
        ok(M + 'a file that belongs to another hand-in stays there', got == ['assign:as2', 'assign:as3'], got)
        got = ev("()=>['as2','as3'].map(i=>S.assignments.find(a=>a.id===i).submissions['k6-0']?.status)")
        ok(M + 'put in after the last day: handed in, not late', got == ['submitted'] * 2, got)
        ev("()=>{classOf('k6').groups=2;studentsOf('k6').forEach((s,i)=>s.group=i%2?'2':'1');commit()}")
        ev("async l=>{await uploadHandIns((" + FILES + ")(l),{classId:'k6',title:'Half'})}", files({'Kilian h.txt': 'h1', 'Tom h.txt': 'h2'}))
        got = ev("()=>[classGroups('k6').join(),studentOf('k6-0').group,document.querySelector('.modal').innerText.split('Without a file')[1]||'']")
        ok(M + 'one half of the class: only this half is missing', 'KLEIN Mia' in got[2] and 'DA ZARCO' not in got[2], got)

        # ---------- a zip in which every student has a zip; one with a password, one as .rar, one damaged
        ev("()=>{modalStack.slice().forEach(m=>m.close());document.querySelectorAll('.toast').forEach(x=>x.remove())}")
        java = 'public class Auto {\n  private int km;\n}\n'
        locked = bytearray(zipped({'Auto.java': java}))
        locked[6] |= 1
        locked[locked.index(b'PK\x01\x02') + 8] |= 1
        nested = {'Projekt/Braun Kilian.zip': zipped({'Auto/src/Auto.java': java}), 'Projekt/Fischer Tom.zip': zipped({'Auto.java': java}), 'Projekt/Weber Noe.zip': bytes(locked), 'Projekt/Li Bo.rar': b'Rar!', 'Projekt/Klein Mia.zip': b'PK broken'}
        ev("async l=>{await newReviewFrom((" + FILES + ")(l),{classId:'k6'})}", files({'Java 5G9.zip': zipped(nested)}))
        pg.wait_for_function("route.page==='code'&&CR?.projects?.length===2")
        ok(M + 'zips in a zip: every student is there', ev("CR.projects.map(p=>[p.name,p.files.map(f=>f.name).join(),studentOf(S.reviews.at(-1).projects[p.name].studentId).name])") == [['Braun Kilian', 'Auto.java', 'BRAUN Kilian'], ['Fischer Tom', 'Auto.java', 'FISCHER Tom']], ev("CR.projects.map(p=>[p.name,p.files.map(f=>f.name).join()])"))
        said = ev("[...document.querySelectorAll('.toast')].map(x=>x.innerText).join(' ')")
        ok(M + 'and what is missing is said by name', all(x in said for x in ('Weber Noe.zip', 'Li Bo.rar', 'Klein Mia.zip')), said)
        n = ev("S.reviews.length")
        for name, data in (('a.rar', b'Rar!'), ('b.zip', bytes(locked)), ('c.zip', zipped({'x.txt': '1'}))):
            ev("async l=>{await newReviewFrom((" + FILES + ")(l),{classId:'k6'})}", files({name: data}))
        ok(M + 'no empty correction for a file without a program', ev("S.reviews.length") == n)
        go(pg, 'scratch')
        ev("async l=>{await sbFromFiles((" + FILES + ")(l))}", files({'Scratch.zip': zipped({'Braun.zip': zipped({'a.sb3': sb3(1)}), 'Fischer.zip': zipped({'a.sb3': sb3(2)})})}))
        pg.wait_for_timeout(300)
        ok(M + 'the same for Scratch', ev("SBX.students.map(s=>s.studentId)") == ['k6-0', 'k6-2'], ev("SBX.students.map(s=>[s.folder,s.studentId])"))

        # ---------- nothing stays behind of a student who is deleted
        ev("()=>modalStack.slice().forEach(m=>m.close())")
        ev("()=>openStudentForm('k6-0')")
        pg.locator('.modal').get_by_role('button', name='Delete').click()
        pg.locator('.modal').last.get_by_role('button', name='Delete').last.click()
        pg.wait_for_function("!S.students.some(s=>s.id==='k6-0')")
        ok(M + 'the files of a deleted student go too', ev("S.files.filter(f=>f.owner==='student:k6-0').length") == 0)
        ok(M + 'no errors', not a.errors, a.errors)

    with app('phone', lang='de', engine=eng) as a:
        pg, ev = a.pg, a.pg.evaluate
        ev(CLASS)
        go(pg, 'class/k6/handins', 200)
        pg.locator('[data-a=hiUpload]').first.tap()
        pg.locator('[data-hi-files]').set_input_files([{'name': n, 'mimeType': '', 'buffer': n.encode()} for n in ('Kilian.pdf', 'Klein.pdf', 'ein sehr langer Name von einer Datei ohne Schüler darin 2026.pdf')])
        pg.wait_for_function("document.querySelectorAll('.hi-row').length===3")
        if SHOTS:
            pg.wait_for_timeout(300)
            pg.screenshot(path=SHOTS + '3.png')
        ok(M + 'phone: fits the screen', ev("document.querySelector('.modal-body').scrollWidth<=document.querySelector('.modal-body').clientWidth+1"))
        ok(M + 'phone: no errors', not a.errors, a.errors)
sys.exit(bad)
