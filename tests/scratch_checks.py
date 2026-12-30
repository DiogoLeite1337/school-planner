"""Automatic checks of Scratch hand-ins: the runner against the real Scratch, other ways to the same result, a whole class with
the expected results, setting up, stage, points into the barème, reading the files."""
import base64, pathlib, subprocess, sys

import scratch_class as C
from h import app, go

HERE = pathlib.Path(__file__).resolve().parent
SHOTS = '--shots' in sys.argv
bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


for script, name in (('compare.cjs', 'the runner does what the real Scratch does: '), ('other_ways.cjs', 'the same in another way is never wrong: ')):
    r = subprocess.run(['node', HERE / 'scratch' / script], capture_output=True, text=True)
    ok(name + (r.stdout.strip().splitlines() or ['?'])[-1], r.returncode == 0, r.stdout[-900:] + r.stderr[-500:])

tmp = pathlib.Path('/tmp/scratch-checks')
tmp.mkdir(exist_ok=True)
D = C.load(tmp)
C.pack(C.folders(D), tmp / '5G8 Klassenarbeit.zip')
C.pack(C.flat(D), tmp / 'flach.zip')
SOL = [(n, base64.b64encode(b).decode()) for n, b in C.solution(D).items()]
for n, b in C.solution(D).items():
    (tmp / n).write_bytes(b)

CLASS = """([names,b])=>{names.forEach((n,i)=>S.students.push({id:'x'+i,classId:'c2',name:n,order:50+i,notes:'',group:''}));S.classes.find(c=>c.id==='c2').groups=0;
  const e=S.exams.find(x=>x.id==='e3');e.maxPoints=60;e.bareme=b.map((x,i)=>({id:'b'+i,label:x[0],max:x[1],q:x[2]}));commit()}"""
SAVE = "async s=>{const r=curReview();r.classId='c2';r.examId='e3';await saveSolution(r,s.map(([n,b])=>new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],n)));CR=null;commit()}"
WIDE = "document.scrollingElement.scrollWidth-innerWidth"

for mode, plat, lang in (('desktop', 'browser', 'en'), ('phone', 'android', 'fr'), ('fhd', 'desktop', 'de')):
    with app(mode, plat=plat, lang=lang, style='frost') as a:
        pg = a.pg
        ev = pg.evaluate
        M = mode + ': '

        def shot(n):
            if SHOTS:
                pg.wait_for_timeout(300)
                pg.screenshot(path=f'/tmp/sh/sk-{mode}-{n}.png')

        def ready():
            pg.wait_for_function('CR&&CR.projects&&(!curReview().solutionFileId||CR.solFiles.length)&&(!CR.ck||!CR.ck.busy)&&(!curReview().checks?.length||!ckOpen(curReview()).length)', timeout=60000)
            pg.wait_for_timeout(120)

        ev(CLASS, [list(D['students']), D['bareme']])
        go(pg, 'code', 200)
        pg.set_input_files('[data-cr-files]', str(tmp / ('flach.zip' if mode == 'phone' else '5G8 Klassenarbeit.zip')))
        ready()
        got = ev("[curReview().kind,CR.projects.map(p=>[projName(curReview(),p),p.files.length])]")
        want = [[n, 1 if n == 'Jan Kremer' else 2] for n in D['students']]
        ok(M + 'every student with his projects, without the starter project', got == ['scratch', want], got)

        rid = ev('curReview().id')
        go(pg, f'code/{rid}/checks', 200)
        ok(M + 'without a solution: first the solution', pg.locator('[data-a=crSolution]').count() == 1)
        go(pg, f'code/{rid}', 100)
        ev(SAVE, SOL)
        ready()
        go(pg, f'code/{rid}/checks', 200)
        pg.click('[data-a=ckSuggest]')
        pg.wait_for_function('curReview().checks?.length>3', timeout=30000)
        pg.wait_for_timeout(300)
        crit = ev('curReview().checks.map(c=>c.crit)')
        ok(M + 'a check for every line of the barème', sorted(crit) == sorted(f'b{i}' for i in range(15)), crit)
        ok(M + 'the solution does every one', pg.locator('.sk-sol .ck-badge.ok').count() == 15, pg.locator('.sk-sol').all_inner_texts())
        ok(M + 'set up: nothing wider than the window', ev(WIDE) <= 0, ev(WIDE))
        shot('setup')

        go(pg, f'code/{rid}/checks', 100)
        ready()
        res = ev("CR.projects.map(p=>[projName(curReview(),p),Object.fromEntries(curReview().checks.map(c=>[c.crit.slice(1),ckResult(curReview(),p,c).st]))])")
        for n, r in res:
            w = D['students'][n]['want']
            wrong = {k: (v, w.get(k, 'pass')) for k, v in r.items() if v != w.get(k, 'pass')}
            ok(M + f'{n}: results as expected', not wrong, wrong)
        ok(M + 'results: nothing wider than the window', ev(WIDE) <= 0, ev(WIDE))
        shot('results')

        # ---------- points
        pg.click('[data-a=ckTakeClass]')
        pg.wait_for_timeout(200)
        pg.locator('.modal .btn.primary').last.click()
        pg.wait_for_timeout(300)
        pts = ev("Object.fromEntries(CR.projects.map(p=>[projName(curReview(),p),projState(curReview(),p.name).points]))")
        full = {n: sum(b[1] for i, b in enumerate(D['bareme']) if s['want'].get(str(i), 'pass') == 'pass') for n, s in D['students'].items()}
        ok(M + 'right questions have their points, nothing else has', {k: float(v or 0) for k, v in pts.items()} == full, (pts, full))

        # ---------- one student
        ev("()=>{crSel=CR.projects.find(p=>projName(curReview(),p)==='Kim Faber').name;crFile='__checks'}")
        go(pg, f'code/{rid}', 300)
        ready()
        ok(M + 'says that another figure does it', 'Wolke' in pg.locator('[data-cktab]').inner_text())
        pg.locator('[data-a=skShow]:visible').first.click()
        pg.wait_for_timeout(700)
        ok(M + 'watch: both stages are drawn', ev("$$('[data-skstage] canvas').map(c=>{const d=c.getContext('2d').getImageData(480,200,1,1).data;return d[2]>200&&d[0]<200})") == [True, True])
        shot('watch')
        pg.locator('.cr-tabs .tab').nth(2).click()
        pg.wait_for_timeout(300)
        at = "(()=>{const c=$('[data-stages] canvas'),d=c.getContext('2d').getImageData(0,0,960,600).data;let n=0,x=0;for(let i=0;i<d.length;i+=16)if(d[i]>110&&d[i]<125&&d[i+1]>135&&d[i+1]<155&&d[i+2]>245){n++;x+=(i/4)%960}return n?x/n:-1})()"
        x0 = ev(at)
        pg.locator('[data-sgflag]').first.click()
        pg.wait_for_timeout(900)
        x1 = ev(at)
        pg.wait_for_timeout(900)
        ok(M + 'stage: the flag starts the student’s project', x0 > 0 and x1 > 0 and abs(x0 - x1) > 20 and ev(at) != x1, (x0, x1))
        ok(M + 'stage: nothing wider than the window', ev(WIDE) <= 0, ev(WIDE))
        shot('stage')
        pg.locator('.cr-tabs .tab').nth(1).click()
        pg.wait_for_timeout(300)
        ok(M + 'blocks next to the solution', pg.locator('.sb-duo').count() == 1)
        shot('blocks')

        pg.locator('[data-a=crStep][data-d="-1"]').first.click()
        pg.wait_for_timeout(200)
        pg.locator('[data-a=crStep][data-d="-1"]').first.click()
        pg.wait_for_timeout(200)
        ok(M + 'the next student opens with the same exercise', 'Rakete' in ev('crFile'), ev('[crSel,crFile]'))

        # ---------- a file belongs to another exercise
        n = ev("()=>{const p=CR.projects.find(x=>x.name===crSel);return skExerciseOf(curReview(),p,p.files[0])}")
        ev("()=>{const s=$('[data-c=skPair]');s.value='';s.dispatchEvent(new Event('change',{bubbles:true}))}")
        pg.wait_for_timeout(200)
        ready()
        m = ev("()=>{const p=CR.projects.find(x=>x.name===crSel);return [...skPairs(curReview(),p)].map(([k,v])=>[k,v&&v.file.name])}")
        ok(M + 'the exercise of a file can be changed by hand', n and any(v is None for _, v in m), (n, m))

        go(pg, f'code/{rid}/print', 300)
        ok(M + 'print: every student with his blocks', pg.locator('#sbOut .sb-student').count() == 11 and pg.locator('#sbOut .script').count() > 20)
        ev("window.print=()=>{window.__printed=[document.querySelectorAll('#sbOut .script').length,document.querySelectorAll('#sbOut .script > .so-svg').length]};0")
        pg.click('[data-a=sbPrint]')
        pg.wait_for_function('window.__printed', timeout=30000)
        n = ev('window.__printed')
        ok(M + 'print: every script with the original blocks', n[0] == n[1], n)

        if mode == 'desktop':
            # ---------- changing a check
            go(pg, f'code/{rid}/checks/setup', 400)
            box = pg.locator('[data-k=text]').first
            box.fill('Hallo')
            box.press('Tab')
            pg.wait_for_timeout(500)
            ok('a check that the solution does not do is told', pg.locator('.sk-sol .ck-badge.look').count() == 1 and 'Guten Tag!' in pg.locator('.sk-sol', has=pg.locator('.look')).inner_text())
            go(pg, f'code/{rid}/checks', 300)
            ready()
            ok('… and judges nobody', ev("()=>{const c=curReview().checks.find(c=>c.text==='Hallo');return CR.projects.every(p=>ckResult(curReview(),p,c).st==='sol')}"))
            for w in ('moves', 'place', 'upright', 'turns', 'costume', 'size', 'show', 'hide', 'says', 'asks', 'clones', 'pen', 'there', 'backdrop', 'value', 'sound', 'stops', 'reacts', 'block'):
                go(pg, f'code/{rid}/checks/setup', 60)
                pg.locator('[data-k=what]').nth(1).select_option(w)
                pg.wait_for_timeout(120)
            ok('every kind of check can be chosen', ev("curReview().checks[1].what") == 'block' and not a.errors, a.errors)
            pg.locator('[data-a=ckUse][data-k=need]').first.click()
            pg.wait_for_timeout(200)
            ok('a block can be asked for', ev("skCheck(curReview().checks[1],ckSolution(),ckSolution()).st") == 'pass')

            # ---------- copies: the same hidden numbers
            c = ev("()=>{const a=CR.projects[0].files[0],q=JSON.parse(JSON.stringify(a.project)),l=CR.projects.map(p=>({...p,files:[...p.files]}));l[4].files[0]={...a,project:q};return skCopies(l,CR.solFiles).map(x=>x.flag)}")
            ok('a copied file is found, the others are not', c == [i in (0, 4) for i in range(11)], c)

            # ---------- from the Scratch viewer
            go(pg, 'scratch', 200)
            ev("()=>{SBX.classId='c2'}")
            pg.set_input_files('[data-sb-files]', str(tmp / '5G8 Klassenarbeit.zip'))
            pg.wait_for_selector('[data-a=sbReview]', timeout=20000)
            pg.click('[data-a=sbReview]')
            pg.wait_for_function("route.page==='code'&&CR&&CR.id===route.args[0]&&CR.projects", timeout=20000)
            ok('from the viewer to a review', ev("[curReview().kind,CR.projects.length,curReview().classId]") == ['scratch', 11, 'c2'])
        ok(M + 'no errors', not a.errors, a.errors[:4])

print('scratch checks', 'ok' if not bad else f'{bad} BAD')
sys.exit(bool(bad))
