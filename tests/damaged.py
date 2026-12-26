"""Hand-ins that are not as they should be: damaged Scratch projects, endless Java files, files that do not compile, UTF-16,
and a correction in which the class, the solution or the barème changes half way. One bad hand-in never stops the class,
and nothing uncertain is called wrong."""
import base64, io, json, zipfile

from h import app, go
from java_class import BAREME, SOL

bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


def packed(files):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        for n, s in files.items():
            z.writestr(n, s)
    return b.getvalue()


umz = lambda files: packed({f'T/src/{n}': s for n, s in files.items()})
COMPTE = SOL['Compte.java']
HEAD = 'public class Compte {'
assert HEAD in COMPTE
CLASS = {
    'Adam Alex': SOL,
    'Berg Bea': {**SOL, 'Compte.java': 'public class Compte { int f() { return ' + '(' * 3000 + '1' + ')' * 3000 + '; } }'},
    'Conti Carla': {**SOL, 'Compte.java': 'public class Compte { String f() { return ' + '+'.join(['"a"'] * 4000) + '; } }'},
    'Diaz Dany': {**SOL, 'Compte.java': COMPTE.replace(HEAD, 'public class Compte')},  # the { is forgotten
    'Engel Eva': {**SOL, 'Compte.java': COMPTE.encode('utf-16')},  # Notepad, “Unicode”
    'Faber Finn': {**SOL, 'Compte.java': COMPTE.replace('public double getSolde() {', 'public double getSolde( {')},
}
HAND_INS = packed({f'{n}/{n}.umz': umz(f) for n, f in CLASS.items()})
SOLUTION = base64.b64encode(umz(SOL)).decode()

stage = {'isStage': True, 'name': 'Stage', 'costumes': [], 'sounds': [], 'variables': {}, 'lists': {}, 'blocks': {}, 'currentCostume': 0}
block = lambda op, nxt=None, parent=None, **k: {'opcode': op, 'next': nxt, 'parent': parent, 'inputs': {}, 'fields': {}, 'shadow': False, 'topLevel': parent is None, **k}
SCRATCH = {
    'a circle of blocks': {'targets': [stage, {'name': 'A', 'blocks': {'a': block('event_whenflagclicked', 'b'), 'b': block('motion_ifonedgebounce', 'c', 'a'), 'c': block('motion_ifonedgebounce', 'b', 'b')}}]},
    'blocks inside themselves': {'targets': [stage, {'name': 'A', 'blocks': {'a': block('control_forever', None, None, inputs={'SUBSTACK': [2, 'a']})}}]},
    'no stage, no costumes': {'targets': [{'name': 'A', 'blocks': {'a': block('event_whenflagclicked')}}]},
    'empty parts': {'targets': [{'isStage': True}, None, {'blocks': {'x': None, 'y': {}, 'z': 7, 'q': [12, 'v', 'id']}, 'variables': None, 'costumes': [None]}]},
}

with app('desktop') as a:
    pg = a.pg
    ev = pg.evaluate

    # ---------- Scratch: reading, comparing, playing and drawing every damaged project
    for name, project in SCRATCH.items():
        got = ev(
            """async p=>{const z=zipStore([{name:'project.json',data:new TextEncoder().encode(p)}]),b=z instanceof Blob?z:new Blob([z]);
              const q=await sbRead(new Uint8Array(await b.arrayBuffer())),s=sbShared(q,q),d=document.createElement('div');d.append(sbProject('x',q));
              return {stage:q.targets.filter(t=>t.isStage).length,named:q.targets.every(t=>t.name),s}}""",
            json.dumps(project),
        )
        ok('Scratch, ' + name, got['stage'] == 1 and got['named'] and got['s'] == (name != 'empty parts'), got)
    ok('Scratch, nothing in it: said, not shown', 'targets' not in (ev("async()=>{const z=zipStore([{name:'project.json',data:new TextEncoder().encode('{\"targets\":[]}')}]),b=z instanceof Blob?z:new Blob([z]);try{await sbRead(new Uint8Array(await b.arrayBuffer()));return 'targets'}catch(e){return e.message}}")))

    # ---------- a class of Java hand-ins
    ev(
        """bar=>{const c=S.classes.find(x=>studentsOf(x.id).length>5);window.cid=c.id;
           for(const id of ['ex9','ex8'])S.exams.push({id,classId:c.id,title:'Test '+id,date:todayISO(),maxPoints:26,status:'planned',weight:1,bareme:bar.map(([label,max,q],i)=>({id:id+'b'+i,label,max,q}))});commit()}""",
        BAREME,
    )
    go(pg, 'code', 250)
    pg.set_input_files('[data-cr-files]', files=[dict(name='Class.zip', mimeType='application/zip', buffer=HAND_INS)])
    pg.wait_for_function('CR&&CR.projects&&location.hash.length>7')
    ev("async b=>{const r=curReview();r.classId=cid;r.examId='ex9';r.solutionFileId=await saveBlob(new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))]));r.solutionName='S.umz';commit()}", SOLUTION)
    pg.wait_for_function('CR&&CR.sol')
    ok('a new solution is read by itself', ev('crReady(curReview())&&CR.solFiles.length') == len(SOL))
    ok('UTF-16 is read as text', 'class Compte' in ev("CR.projects.find(p=>p.name==='Engel Eva').files.find(f=>f.name==='Compte.java').text"))

    # suggestions while the page is drawn again
    rid = ev('curReview().id')
    go(pg, f'code/{rid}/checks/setup', 200)
    pg.click('[data-a=ckSuggest]')
    ev('rerender()')
    pg.wait_for_function('(curReview().checks||[]).length>8', timeout=60000)
    ok('suggestions arrive although the page was drawn again', True)
    go(pg, f'code/{rid}/checks', 200)
    pg.wait_for_function('CR.ck&&!CR.ck.busy&&!ckOpen(curReview()).length', timeout=60000)
    res = ev("""()=>{const r=curReview(),s=ckProgram(CR.solFiles);return Object.fromEntries(CR.projects.map(p=>{const g=ckProgram(p.files);return [p.name,Object.fromEntries(r.checks.map(c=>[c.title,ckCheck(c,s,g).st]))]}))}""")
    ok('the right hand-ins are right', all(set(res[n].values()) == {'pass'} for n in ('Adam Alex', 'Engel Eva')), res)
    for n in ('Berg Bea', 'Conti Carla'):
        ok(f'{n}: far too deep, the other class is still checked', res[n]['estPair()'] == 'pass', res[n])
    ok('the forgotten { : nothing is called wrong', 'fail' not in res['Diaz Dany'].values(), res['Diaz Dany'])
    ok('does not compile: look yourself, not “missing”', 'fail' not in res['Faber Finn'].values() and res['Faber Finn']['getSolde()'] != 'pass', res['Faber Finn'])

    # ---------- changes half way
    ev("""()=>{const r=curReview(),st=r.projects['Adam Alex'];S.exams.find(x=>x.id==='ex9').bareme.forEach((b,i)=>setReviewCrit(r,st,b,{on:[],from:i?1:2}));commit()}""")
    before = ev("curReview().projects['Adam Alex'].points")
    after = ev("""()=>{const e=S.exams.find(x=>x.id==='ex9');changeBareme(e,()=>{e.bareme[0].max=1});return curReview().projects['Adam Alex'].points}""")
    ok('a lowered maximum: points and total follow', before and float(after) == float(before) - 1, (before, after))
    gone = ev("""()=>{const e=S.exams.find(x=>x.id==='ex9');changeBareme(e,()=>{e.bareme.pop()});return curReview().projects['Adam Alex'].points}""")
    ok('a deleted question: the total follows', float(gone) == float(after) - 1, (after, gone))

    go(pg, f'code/{rid}', 300)
    pg.wait_for_function('crReady(curReview())')
    other = ev("(()=>{const c=S.classes.find(x=>x.id!==cid&&studentsOf(x.id).length>5);return c.id})()")
    ev("id=>{window.__n=0;const o=readReview;window.readReview=r=>{window.__n++;return o(r)};curReview().classId=id;commit();openReview(curReview());openReview(curReview())}", other)
    pg.wait_for_function('crReady(curReview())')
    ok('another class: read again, and with everything', ev('CR.solFiles.length') == len(SOL))
    ok('nothing went wrong on the way', not a.errors, a.errors[:3])

print('failed:', bad)
raise SystemExit(bool(bad))
