"""Automatic checks of Java hand-ins: the runner against the real Java, what the checks say about a whole class,
setting them up, points into the barème."""
import base64, io, pathlib, subprocess, sys, zipfile

from h import app, go
from java_class import BAREME, CLASS, SOL

HERE = pathlib.Path(__file__).resolve().parent
SHOTS = '--shots' in sys.argv
bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


def umz(files, root='Test'):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        for n, s in files.items():
            z.writestr(f'{root}/src/{n}', s)
    return b.getvalue()


r = subprocess.run(['node', HERE / 'java' / 'compare.cjs'], capture_output=True, text=True)
ok('the runner gives what the real Java gives: ' + (r.stdout.strip().splitlines() or ['?'])[-1], r.returncode == 0, r.stdout[-900:] + r.stderr[-500:])

tmp = pathlib.Path('/tmp/checks')
tmp.mkdir(exist_ok=True)
with zipfile.ZipFile(tmp / 'Test 2.zip', 'w') as z:
    for n, (f, _) in CLASS.items():
        z.writestr(f'{n}/{n.replace(" ", "_")}.umz', umz(f))
SOLUTION = base64.b64encode(umz(SOL)).decode()
files = lambda fs: [{'path': 'src/' + n, 'name': n, 'text': t} for n, t in fs.items()]
N = 'public class Nombre { private int valeur; public Nombre(int p) { valeur = p; } public int f(int a) { %s } }'

for mode, plat, lang in (('desktop', 'browser', 'en'), ('phone', 'android', 'fr'), ('fhd', 'desktop', 'de')):
    with app(mode, plat=plat, lang=lang, style='frost') as a:
        pg = a.pg
        ev = pg.evaluate
        M = mode + ': '

        def shot(n):
            if SHOTS:
                pg.wait_for_timeout(300)
                pg.screenshot(path=f'/tmp/sh/checks-{mode}-{n}.png')

        ready = lambda: pg.wait_for_function('CR&&CR.projects&&CR.sol&&(!CR.ck||!CR.ck.busy)&&(!curReview().checks?.length||!ckOpen(curReview()).length)', timeout=60000)

        # ---------- what the checks say, in one language
        if mode == 'desktop':
            got = ev("""([sol,cls])=>{const s=ckProgram(sol),l=ckSuggest(s,[{id:'a',label:'Attributs'}]);return {n:l.map(c=>[c.title,c.kind==='run'?ckStrength(c,s):null]),
              r:cls.map(f=>{const g=ckProgram(f);return Object.fromEntries(l.map(c=>[c.title,ckCheck(c,s,g).st]))})}}""", [files(SOL), [files(f) for f, _ in CLASS.values()]])
            ok('a check for every constructor, method and the attributes', [x[0] for x in got['n']] == ['Attributes of Compte', 'Compte()', 'getSolde()', 'deposer()', 'retirer()', 'anneesPour()', 'Attributes of Nombre', 'Nombre()', 'estPair()', 'somme()', 'afficherTable()'], got['n'])
            ok('the suggested values notice every small mistake', all(not x[1] or not x[1]['missed'] for x in got['n']), got['n'])
            for (name, (_, want)), res in zip(CLASS.items(), got['r']):
                if want is not None:
                    wrong = {k: (v, want.get(k, 'pass')) for k, v in res.items() if v != want.get(k, 'pass')}
                    ok(f'{name}: ' + (', '.join(f'{k} {v}' for k, v in want.items() if v != 'pass') or 'everything right'), not wrong, wrong)

            def judge(sol, stu, code, **more):
                x = ev('([a,b,c])=>{const r=ckCheck(c,ckProgram(a),ckProgram(b));return [r.st,ckText(r)]}', [files({'Nombre.java': N % sol}), files({'Nombre.java': N % stu} if isinstance(stu, str) else stu), {'kind': 'run', 'code': code, **more}])
                return x[0]

            CASES = [  # solution, student, result
                ('return a * 2;', 'return a + a;', 'pass'),
                ('return a / 2;', 'return (int) (a * 0.5);', 'pass'),
                ('return a;', 'while (true) { }', 'loop'),
                ('return a;', 'return f(a);', 'loop'),
                ('return a;', 'int[] t = new int[1]; return t[a];', 'crash'),
                ('return a;', 'String s = null; return s.length();', 'crash'),
                ('return a;', 'return a', 'repair'),
                ('return a;', 'return b;', 'broken'),
                ('return a;', '', 'broken'),
                ('System.out.println("Total: " + a); return a;', 'System.out.println("total " + a); return a;', 'near'),
                ('System.out.println("Total: " + a); return a;', 'System.out.print("Total: "); System.out.println(a + " "); return a;', 'pass'),
                ('System.out.println(a); return a;', 'return a;', 'fail'),
                ('return a;', 'return (int) (Math.random() * 100);', 'random'),
                ('return a;', 'return java.time.LocalDate.now().getYear();', 'hand'),
                ('return 1;', 'try { return 1; } finally { }', 'hand'),
            ]
            for sol, stu, want in CASES:
                got = judge(sol, stu, 'new Nombre(1).f(3)')
                ok(f'{want:6} {stu or "(empty method)"}', got == want, got)
            ok('0.1 + 0.2 is 0.3', ev("ckSameText('0.30000000000000004','0.3')") and not ev("ckSameText('0.31','0.3')") and not ev("ckSameText('1','2')"))
            ok('a while loop only when it is asked for', [ev('([a,c])=>{const g=ckProgram(a);return ckCheck(c,g,ckProgram(a)).st}', [files({'Nombre.java': N % 'for (int i = 0; i < a; i++) { } return a;'}), {'kind': 'uses', 'where': 'Nombre.f()', 'need': n, 'not': x}]) for n, x in ((['while'], []), (['loop'], []), ([], ['for']), (['for'], ['while']))] == ['fail', 'pass', 'fail', 'pass'])
            two = {'A/Nombre.java': N % 'return 0;', 'B/Nombre.java': N % 'return a;'}
            got = ev("""fs=>{const f=Object.entries(fs).map(([n,t])=>({path:n,name:n.split('/').pop(),text:t}));f.push({path:'B/Autre.java',name:'Autre.java',text:'class Autre {}'});const g=ckProgram(f,new Set(['Nombre','Autre']));return [g.files.map(x=>x.path),g.twice]}""", two)
            ok('the same class twice: the folder with more of the solution counts, and it is said', got[0] == ['B/Nombre.java', 'B/Autre.java'] and got[1][0]['left'] == ['A/Nombre.java'], got)
            got = ev("t=>ckFromText(t).map(c=>[c.title,c.code])", '## surface\nnew R(3).s()\nnew R(4).s()\n\n## périmètre\n# a remark\nR r = new R(2);\nr.p();\n')
            ok('tests written as text', got == [['surface', 'new R(3).s()\nnew R(4).s()'], ['périmètre', 'R r = new R(2);\nr.p();']], got)

        # ---------- set up
        ev("""bar=>{const c=S.classes.find(x=>studentsOf(x.id).length>5)||S.classes[0];window.cid=c.id;studentsOf(c.id)[0].name='Adam Alex';
          S.exams.push({id:'ex9',classId:c.id,title:'Test 2 Java',date:todayISO(),maxPoints:26,status:'planned',weight:1,bareme:bar.map(([label,max,q],i)=>({id:'b'+i,label,max,q}))});commit()}""", BAREME)
        go(pg, 'code', 250)
        pg.set_input_files('[data-cr-files]', str(tmp / 'Test 2.zip'))
        pg.wait_for_function('CR&&CR.projects&&location.hash.length>7')
        ev("()=>{const r=curReview();r.classId=cid;r.examId='ex9';commit()}")
        rid = ev('curReview().id')
        go(pg, f'code/{rid}/checks', 300)
        ok(M + 'without a solution it asks for one', pg.locator('[data-a=crSolution]').count() == 1)
        ev("async b=>{const r=curReview();r.solutionFileId=await saveBlob(new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))]));r.solutionName='Solution.umz';CR=null;commit()}", SOLUTION)
        ready()
        pg.wait_for_selector('[data-a=ckSuggest]')
        pg.click('[data-a=ckSuggest]')
        pg.wait_for_function('curReview().checks.length===10', timeout=30000)
        pg.wait_for_function("location.hash.endsWith('/setup')&&[...document.querySelectorAll('[data-ckout]')].every(x=>x.children.length)")
        links = ev("curReview().checks.map(c=>+(c.crit||'b-1').slice(1))")
        ok(M + 'linked with the barème by their words', links == list(range(10)), links)
        shot('setup')
        box = pg.locator('[data-check]').nth(8)
        box.locator('textarea').fill('new Nombre(3).somme()')
        pg.wait_for_function("document.querySelectorAll('[data-check]')[8].querySelector('.ck-hint')")
        ok(M + 'one value alone: a hint', box.locator('.ck-hint').count() == 1)
        box.locator('textarea').fill('new Nombre(3).sommme()')
        pg.wait_for_function("document.querySelectorAll('[data-check]')[8].querySelector('.ck-problem')")
        box.locator('textarea').fill('new Nombre(3).somme()\nnew Nombre(10).somme()')
        pg.wait_for_function("document.querySelectorAll('[data-check]')[8].querySelector('.ck-exp').textContent.includes('55')")
        box.locator('textarea').blur()
        ok(M + 'what the solution gives follows the typing', ev('curReview().checks[8].code') == 'new Nombre(3).somme()\nnew Nombre(10).somme()')
        ev('ckNew({kind:"uses",where:"Nombre.somme()",need:[],not:[]})')
        pg.locator('[data-check]').last.locator('[data-k=need][data-v=while]').click()
        ok(M + 'has to be used: while', ev('curReview().checks[10].need') == ['while'])

        # ---------- results
        go(pg, f'code/{rid}/checks', 200)
        ready()
        pg.wait_for_function("document.querySelector('[data-ckgrid]').children.length>0")
        st = "([s,i])=>ckResult(curReview(),CR.projects.find(p=>p.name.includes(s)),curReview().checks[i]).st"
        ok(M + 'the formula instead of the loop is right, but “while” was asked for', [ev(st, ['Berg', 8]), ev(st, ['Berg', 10])] == ['pass', 'fail'])
        ok(M + 'no doubt about the checks', pg.locator('[data-ckgrid] .callout').count() == 0)
        ev('()=>{curReview().checks[10].need=["do"];commit()}')
        ready()
        pg.wait_for_selector('[data-ckgrid] .callout')
        ok(M + 'most of the class has another result: look at the check', 'do' in pg.inner_text('[data-ckgrid] .callout'))
        ev('()=>{curReview().checks.pop();commit()}')
        ready()
        shot('results')
        if mode == 'phone':
            ok(M + 'a row for every student', pg.locator('.ck-card').count() == len(CLASS))
        else:
            ok(M + 'a table of students and checks', pg.locator('.ck-cell').count() == len(CLASS) * 10)
            pg.locator('.ck-grid tbody tr').nth(9).locator('.ck-cell').nth(7).click()
            pg.wait_for_selector('.ck-modal .ck-two')
            shot('cell')
            pg.click('.ck-modal [data-step="1"]')
            ok(M + 'one result, and on to the next student', 'Klein' in pg.inner_text('.ck-modal h2'))
            pg.keyboard.press('Escape')
            pg.wait_for_timeout(250)
        ok(M + 'nothing wider than the page', ev('document.documentElement.scrollWidth<=innerWidth'))

        # ---------- points
        ev("()=>{const st=projState(curReview(),CR.projects[0].name);setReviewCrit(curReview(),st,reviewCriteria(curReview())[0],{on:[],from:0.5});commit()}")
        n = ev('ckClear(curReview()).length')
        pg.click('[data-a=ckTakeClass]')
        pg.click('[data-yes]')
        pg.wait_for_function('ckClear(curReview()).length===0')
        pts = ev("()=>Object.fromEntries(CR.projects.map(p=>[p.name.split('/').pop(),projState(curReview(),p.name).points]))")
        by = lambda s: next(v for k, v in pts.items() if s in k)
        ok(M + 'right answers got their points, typed ones stayed', by('Adam') == '24.5' and by('Berg') == '26' and by('Conti') == '26' and by('Jung') == '17' and by('Haas') == '12', pts)
        ok(M + 'nobody got 0 or less for a mistake', ev("()=>CR.projects.every(p=>Object.values(projState(curReview(),p.name).crit||{}).every(v=>v>0))"))
        pg.locator('.toast button').last.click()
        pg.wait_for_function('ckClear(curReview()).length>0')
        ok(M + 'one step back takes all of them away', ev('ckClear(curReview()).length') == n and ev("projState(curReview(),CR.projects[0].name).points") == '0.5')

        # ---------- one copy
        ev("()=>{crSel=CR.projects.find(p=>p.name.includes('Jung')).name;crFile=CHECK_TAB;go('code/'+curReview().id)}")
        pg.wait_for_selector('[data-cktab] .ck-item')
        shot('copy')
        ok(M + 'open are only the checks that are not right', pg.locator('details.ck-item[open]').count() == 3 and pg.locator('.ck-item').count() == 10)
        pg.locator('[data-crit=b5] [data-a=ckTake]').click()
        ok(M + 'one line taken over', ev("(()=>{const s=projState(curReview(),crSel);return [s.crit.b5,s.auto]})()") == [5, {'b5': 1}])
        pg.click('[data-ckall] button')
        ok(M + 'the rest of this copy at once', ev('projState(curReview(),crSel).points') == '17')
        f = pg.locator('[data-crit=b5] input')
        f.fill('4')
        f.blur()
        ok(M + 'changed by hand: his points', ev("(()=>{const s=projState(curReview(),crSel);return [s.crit.b5,'b5' in s.auto]})()") == [4, False])
        ev("()=>{curReview().checks.find(c=>c.crit==='b2').code='new Compte(\"Lea\", 1).getSolde()+estPair';commit()}")
        ready()
        ev("()=>{const c=curReview().checks.find(c=>c.crit==='b2');c.code='new Nombre(4).estPair()';commit()}")
        ready()
        pg.wait_for_selector('.ck-stale')
        ok(M + 'points from a check that is not right any more are marked', pg.locator('.ck-stale').count() == 1)
        ev("()=>{const c=curReview().checks.find(c=>c.crit==='b2');c.code='new Compte(\"Lea\", 4.5).getSolde()\\nnew Compte(\"Tom\", 10).getSolde()';commit()}")
        ready()
        pg.locator('[data-crit=b8] [data-a=ckShow]').click()
        pg.fill('[data-try]', 'new Nombre(5).somme()')
        pg.click('[data-a=ckTryRun]')
        t = pg.inner_text('[data-tried]')
        ok(M + 'try something: solution and student', '15' in t and '10' in t, t)
        pg.click('[data-a=ckTryKeep]')
        pg.wait_for_function('curReview().checks.length===11')
        c = ev('curReview().checks[10]')
        ok(M + 'kept for everybody, with its line of the barème', c['title'] == 'somme()' and c['crit'] == 'b8', c)
        ready()
        # a click on a line leads into the code
        ev("()=>{crSel=CR.projects.find(p=>p.name.includes('Muller')).name;crFile=CHECK_TAB;rerender()}")
        pg.locator('[data-cktab] .ck-go').first.click()
        pg.wait_for_selector('.cr-ln.flash, .cr-ln')
        ok(M + 'a mistake leads to its line', ev("crFile!==CHECK_TAB&&crFile.endsWith('Nombre.java')||crFile==='__all'"), ev('crFile'))
        rows = ev('ckRows(curReview())')
        ok(M + 'the table for Excel', len(rows) == len(CLASS) + 1 and rows[1].count('✓') == 11, rows[:2])
        # a student whose files are left out is run again
        k = ev("()=>{const p=CR.projects.find(p=>p.name.includes('Orban'));const f=p.files[0];curReview().skip=[skipKey(p,f)];commit();return p.name}")
        ready()
        ok(M + 'files that do not count are not checked', ev("n=>ckResult(curReview(),CR.projects.find(p=>p.name===n),curReview().checks[1]).st", k) == 'missing')
        ok(M + 'no errors', not a.errors, a.errors[:4])

print('all good' if not bad else f'{bad} failed')
sys.exit(bool(bad))
