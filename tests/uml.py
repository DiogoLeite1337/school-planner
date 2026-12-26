"""UML class diagrams from the code: reading the classes, comparing with the solution, the tab, pictures."""
import base64, io, pathlib, sys, zipfile

from h import app, go

FX = pathlib.Path(__file__).parent / 'fixtures'
SHOTS = '--shots' in sys.argv
bad = 0
SOL = {
    'Personne.java': 'public abstract class Personne {\n  private String nom;\n  protected int age;\n  public Personne(String pNom) { nom = pNom; }\n  public Personne(String pNom, int pAge) { nom = pNom; age = pAge; }\n  public abstract String getRole();\n  public String getNom() { return nom; }\n}\n',
    'Eleve.java': 'public class Eleve extends Personne implements Comparable<Eleve> {\n  private double[] notes = {1, 2};\n  public Eleve(String pNom) { super(pNom); }\n  public String getRole() { return "élève"; }\n  public double moyenne() { return 0; }\n}\n',
    'Prof.java': 'public class Prof extends Personne {\n  private String branche;\n  public Prof(String pNom, String pBranche) { super(pNom); }\n  public String getRole() { return "prof"; }\n}\n',
    'Classe.java': 'import java.util.*;\npublic class Classe {\n  private String nom;\n  private ArrayList<Eleve> eleves = new ArrayList<>();\n  private Prof regent;\n  private Niveau niveau;\n  private static int nombre = 0;\n  public void ajouter(Eleve pEleve) { eleves.add(pEleve); }\n  public Map<String, Integer> compter(final int pMin, String... pNoms) { return null; }\n}\n',
    'Niveau.java': 'public enum Niveau { SEPTIEME, SIXIEME("6e"), CINQUIEME; }\n',
    'Main.java': 'public class Main {\n  public static void main(String[] args) { new Classe(); }\n}\n',
}
STU = dict(SOL)
STU['Personne.java'] = SOL['Personne.java'].replace('  public Personne(String pNom, int pAge) { nom = pNom; age = pAge; }\n', '').replace('private String nom', 'public String nom')
STU['Eleve.java'] = SOL['Eleve.java'].replace('moyenne()', 'moyene()').replace('double[] notes', 'int[] notes')
STU['Classe.java'] = SOL['Classe.java'].replace('  private Prof regent;\n', '  private String salle;\n')
del STU['Niveau.java']
STU['Test.java'] = 'class Test {}\n'


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


def umz(files):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        for n, s in files.items():
            z.writestr('Ecole/src/' + n, s)
    return b.getvalue()


pathlib.Path('/tmp/uml').mkdir(exist_ok=True)
pathlib.Path('/tmp/uml/Lea Steffen.umz').write_bytes(umz(STU))
pathlib.Path('/tmp/uml/Ecole.umz').write_bytes(umz(SOL))
BOXES = """s=>[...document.querySelectorAll(s+' svg')].map(v=>{const r=v.getBoundingClientRect();return [...v.querySelectorAll('text')].every(t=>{const b=t.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1&&b.bottom<=r.bottom+1})})"""

for mode, plat, lang in (('desktop', 'browser', 'en'), ('phone', 'android', 'fr'), ('fhd', 'desktop', 'de')):
    with app(mode, plat=plat, style='frost', lang=lang) as a:
        pg = a.pg
        ev = pg.evaluate
        M = mode + ': '

        def shot(n):
            if SHOTS:
                ev("document.querySelector('.uml-bar')?.scrollIntoView({block:'start'});scrollBy(0,-170)")
                pg.wait_for_timeout(250)
                pg.screenshot(path=f'/tmp/sh/uml-{mode}-{n}.png')

        ev("()=>{window.__saved=[];window.__print=[];downloadBlob=async(b,n)=>{const u=new Uint8Array(await b.arrayBuffer());let s='';u.forEach(x=>s+=String.fromCharCode(x));__saved.push([n,btoa(s)])};window.open=()=>({document:{write:h=>__print.push(h),close(){}}})}")
        if mode == 'desktop':
            q = lambda src: ev("s=>javaOutline(s).map(c=>[c.name,c.kind,!!c.abstract,c.ext,c.impl,c.values||null,c.attrs.map(umlAttr),c.methods.map(umlMethod)])", src)
            got = q(SOL['Eleve.java'])[0]
            ok('extends, implements, array', got == ['Eleve', 'class', False, ['Personne'], ['Comparable'], None, ['− notes : double[]'], ['+ Eleve(pNom : String)', '+ getRole() : String', '+ moyenne() : double']], got)
            got = q(SOL['Classe.java'])[0]
            ok('generics, final, String...', got[7] == ['+ ajouter(pEleve : Eleve)', '+ compter(pMin : int, pNoms : String...) : Map<String,Integer>'], got[7])
            ok('enum values', q(SOL['Niveau.java'])[0][5] == ['SEPTIEME', 'SIXIEME', 'CINQUIEME'], q(SOL['Niveau.java']))
            ok('enum with a method', q('enum A { X, Y; int n; int get() { return n; } }')[0][5:] == [['X', 'Y'], ['~ n : int'], ['~ get() : int']], q('enum A { X, Y; int n; int get() { return n; } }'))
            ok('record, interface', [x[:5] + [x[6]] for x in q('record P(int x, int y) {}\ninterface I extends A, B { void f(); }')] == [['P', 'record', False, [], [], ['− x : int', '− y : int']], ['I', 'interface', False, ['A', 'B'], [], []]], q('record P(int x, int y) {}\ninterface I extends A, B { void f(); }'))
            links = ev("fs=>umlLinks(fs.flatMap(s=>javaOutline(s))).map(l=>[l.up,l.down,l.kind,l.mult||''])", list(SOL.values()))
            ok('lines between the classes', sorted(links) == [['Classe', 'Eleve', 'has', '0..*'], ['Classe', 'Niveau', 'has', '1'], ['Classe', 'Prof', 'has', '1'], ['Personne', 'Eleve', 'ext', ''], ['Personne', 'Prof', 'ext', '']], links)
            ok('a circle of classes does not hang', 'svg' in ev("umlDiagram(javaOutline('class A { B b; A a; } class B { C c; } class C { A a; }'))"))
            ok('nothing overlaps', ev("""fs=>{const out=[];for(const w of [200,500,1200]){const cs=fs.flatMap(s=>javaOutline(s)),b=cs.map(c=>({id:c.name,...umlBox(c)}));const p=umlPlaces(b,umlLinks(cs),w);const r=b.map(x=>p.at.get(x.id));out.push(r.every((x,i)=>r.every((y,j)=>i===j||x.x+x.w<=y.x||y.x+y.w<=x.x||x.y+x.h<=y.y||y.y+y.h<=x.y)))}return out}""", list(SOL.values())) == [True] * 3)
        # ---------- the tab
        go(pg, 'code', 250)
        pg.set_input_files('[data-cr-files]', '/tmp/uml/Lea Steffen.umz')
        pg.wait_for_function('CR&&CR.projects&&location.hash.length>7')
        pg.wait_for_timeout(300)
        pg.click('[data-f=__uml]')
        pg.wait_for_timeout(200)
        ok(M + 'one drawing without a solution', pg.locator('[data-uml] svg').count() == 1 and pg.locator('.uml-bar [data-a=crSolution]').count() == 1)
        shot('one')
        ev("""async b=>{const r=curReview();const u=Uint8Array.from(atob(b),c=>c.charCodeAt(0));const id=uid();S.files.push({id,name:'Ecole.umz',size:u.length,type:'application/zip',created:'2026-12-14',category:'other'});await store.put('files',id,new Blob([u]));r.solutionFileId=id;r.solutionName='Ecole.umz';CR=null;commit()}""", base64.b64encode(umz(SOL)).decode())
        pg.wait_for_function("CR&&CR.sol&&document.querySelector('[data-uml] svg')")
        pg.wait_for_timeout(200)
        two = mode != 'phone'
        ok(M + 'student and solution', pg.locator('[data-uml] svg').count() == (2 if two else 1))
        ok(M + 'text inside the drawing', all(ev(BOXES, '[data-uml]')), ev(BOXES, '[data-uml]'))
        ok(M + 'page fits', ev('document.documentElement.scrollWidth<=innerWidth+1'), ev('document.documentElement.scrollWidth'))
        shot('two')
        marks = ev("()=>{const d=umlCompare(umlOutline(curReview(),umlProject()),CR.sol);const f=(s,m)=>{const x=new DOMParser().parseFromString(s,'image/svg+xml');return [...x.querySelectorAll('g')].filter(g=>g.querySelector('rect').getAttribute('fill').includes('--uml-'+m)).map(g=>g.textContent)};return {smod:f(d.stu,'mod'),more:f(d.stu,'more'),lmod:f(d.sol,'mod'),miss:f(d.sol,'miss'),ghost:d.stu.includes('Niveau'),same:d.same}}")
        ok(M + 'differences of the student', sorted(marks['smod']) == sorted(['+ nom : String', '− notes : int[]', '+ moyene() : double']) and sorted(marks['more']) == ['Test', '− salle : String'], marks)
        ok(M + 'differences in the solution', sorted(marks['lmod']) == sorted(['− nom : String', '− notes : double[]', '+ moyenne() : double']) and sorted(marks['miss']) == sorted(['+ Personne(pNom : String, pAge : int)', '− regent : Prof', 'Niveau']), marks)
        ok(M + 'missing class keeps its place', marks['ghost'] and not marks['same'])
        ok(M + 'the same classes stand at the same place', ev("""()=>{const d=umlCompare(umlOutline(curReview(),umlProject()),CR.sol);const y=(s,n)=>{const x=new DOMParser().parseFromString(s,'image/svg+xml');const t=[...x.querySelectorAll('text')].find(t=>t.textContent===n);return [Math.round(t.getAttribute('x')),t.getAttribute('y')].join()};return ['Personne','Eleve','Prof','Classe','Main'].every(n=>y(d.stu,n)===y(d.sol,n))}"""))
        iss = ev('compareOutline(umlProject().outline,CR.sol).length')
        ok(M + 'the list of checks says the same', iss == 6, ev('compareOutline(umlProject().outline,CR.sol).map(x=>x.text)'))
        ok(M + 'identical code: nothing marked', ev('umlCompare(CR.sol,CR.sol).same'))
        if mode == 'phone':
            pg.click('.uml-pick [data-v=sol]')
            pg.wait_for_timeout(200)
            ok(M + 'switch to the solution', 'Niveau' in pg.locator('[data-uml]').inner_text() or ev("document.querySelector('[data-uml]').textContent.includes('SEPTIEME')"))
            shot('sol')
            pg.click('.uml-pick [data-v=stu]')
            pg.wait_for_timeout(200)
        else:
            pg.click('[data-a=umlBig]')
            pg.wait_for_timeout(250)
            ok(M + 'bigger window', pg.locator('.uml-modal .uml-scroll svg').count() == 2)
            shot('big')
            pg.keyboard.press('Escape')
            pg.wait_for_timeout(150)
        pg.click('[data-a=umlPrint]')
        pg.wait_for_timeout(100)
        ok(M + 'print: both drawings', ev('__print.length') == 1 and ev('__print[0]').count('<svg') == 2)
        pg.click('[data-a=umlSave]')
        pg.wait_for_timeout(200)
        pg.locator('.menu button').last.click()
        pg.wait_for_function('__saved.length===1')
        n, b = ev('__saved[0]')
        png = base64.b64decode(b)
        ok(M + 'picture for Word', n.endswith('.png') and png[:4] == b'\x89PNG' and len(png) > 20000, (n, len(png)))
        if SHOTS:
            pathlib.Path(f'/tmp/sh/uml-{mode}.png').write_bytes(png)
        pg.locator('.uml-go', has_text='moyene').first.click()
        pg.wait_for_timeout(300)
        ok(M + 'a tap on a line goes to the code', ev('crFile').endswith('Eleve.java') and ev("document.querySelector('.cr-ln.flash')?.dataset.n") == '5', (ev('crFile'), ev("document.querySelector('.cr-ln.flash')?.outerHTML.slice(0,80)")))
        # ---------- from Files
        ev("()=>openViewer(curReview().solutionFileId)")
        pg.wait_for_selector('[data-uml-of]')
        pg.click('[data-uml-of]')
        pg.wait_for_selector('.uml-modal .uml-scroll svg')
        ok(M + 'UML of a file', ev("document.querySelector('.uml-modal .uml-scroll svg').textContent.includes('SEPTIEME')"))
        shot('file')
        ok(M + 'no errors', not a.errors, a.errors)
print('bad', bad)
sys.exit(bad > 0)
