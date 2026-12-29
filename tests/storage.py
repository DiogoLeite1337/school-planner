"""Many documents over a long time: the folder is tidied, a backup that is too big says so, times are those of the school"""
import sys

from h import app, go

bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


DIR = """()=>{const dir=()=>{const m=new Map();return {m,kind:'directory',
  async getFileHandle(n,o={}){if(!m.has(n)){if(!o.create)throw new DOMException('x','NotFoundError');m.set(n,new Blob([]))}return {getFile:async()=>new File([m.get(n)],n),createWritable:async()=>{let b=[];return {write:async x=>{b.push(x)},close:async()=>{m.set(n,new Blob(b))}}}}},
  async getDirectoryHandle(n,o={}){if(!m.has(n)){if(!o.create)throw new DOMException('x','NotFoundError');m.set(n,dir())}return m.get(n)},
  async removeEntry(n){m.delete(n)},async *keys(){yield* [...m.keys()]},async *entries(){yield* [...m.entries()]},async *values(){yield* [...m.values()]},
  async queryPermission(){return 'granted'},async requestPermission(){return 'granted'}}};
 window.__dir=dir();window.__files=()=>[...(__dir.m.get('files')?.m.keys()||[])].map(n=>n.split('__')[1])}"""

with app('desktop', lang='de') as a:
    pg, ev = a.pg, a.pg.evaluate
    ev(DIR)
    ev("""async()=>{await addFiles([new File(['one'],'bleibt.txt')],{classId:'c1'});await addFiles([new File(['two'],'geht.txt')],{owner:'student:c1-s1',classId:'c1'});
      commit();backupDir=__dir;await writeFolderBackup({force:true})}""")
    ok('the documents are in the folder', sorted(ev('__files()')) == ['bleibt.txt', 'geht.txt'], ev('__files()'))
    ev("async()=>{__dir.m.get('files').m.set('fremd.txt',new Blob(['x']));S.files=S.files.filter(f=>f.name!=='geht.txt');await store.put('kv','snapIndex',[]);commit()}")

    def day(d):
        pg.clock.set_system_time(d + 'T09:00:00+01:00')
        ev("async()=>{_nowCache.at=0;folderWriting=false;S.settings.x=Date.now();await writeFolderBackup({force:true})}")
        return ev("[...__dir.m.get('files').m.keys()].map(n=>n.split('__').pop()).sort()")

    ok('a deleted one stays for the daily copies', day('2026-12-16') == ['bleibt.txt', 'fremd.txt', 'geht.txt'])
    ok('three weeks later too', 'geht.txt' in day('2027-01-08'))
    got = day('2027-01-20')
    ok('then it goes, and nothing else', got == ['bleibt.txt', 'fremd.txt'], got)

    # ---------- too big for one file
    ev("()=>{window.__dl=[];downloadBlob=async(b,n)=>{__dl.push([n,b.size])};S.files[0].size=400*1048576;commit()}")
    ev("()=>{exportBackup(true)}")
    pg.wait_for_selector('.modal')
    ok('says that it is too big, with a comma', '400 MB' in pg.inner_text('.modal') and 'ohne' in pg.inner_text('.modal'), pg.inner_text('.modal'))
    pg.locator('.modal .btn').last.click()
    pg.wait_for_function('__dl.length>0')
    ok('and saves the data without them', 'nofiles' in ev('__dl[0][0]'), ev('__dl'))

    # ---------- the clock of the school
    got = ev("[dayOf('2026-12-15T23:30:00Z'),clockOf('2026-12-15T23:30:00Z'),clockOf('2026-07-01T10:05:00Z'),dayOf('2026-12-15'),dayOf(''),dayOf(undefined),clockOf('')]")
    ok('stored moments on the clock of the school', got == ['2026-12-16', '00:30', '12:05', '2026-12-15', '', '', ''], got)
    ev("()=>{S.settings.untisIcsUrl='https://x/ics';S.settings.untisSyncedAt='2026-12-15T08:10:00.000Z';commit()}")
    go(pg, 'import', 200)
    ok('last update of the timetable', '09:10' in pg.inner_text('#view'), pg.inner_text('#view')[:900])

    # ---------- needed points follow the bulletin
    look = """()=>[...document.querySelectorAll('#view tbody tr')].slice(0,1).map(r=>[r.cells[1].textContent.trim(),!!r.cells[1].style.color])[0]"""
    pg.clock.set_system_time('2026-12-15T10:00:00+01:00')
    ev('()=>{_nowCache.at=0;invalidateCaches()}')
    go(pg, 'tools/needed', 200)
    now = ev("G.periodGrade('c1','c1-s0','',currentPeriod('c1')).final")
    for want, red in ((29.6, False), (29.4, True)):
        ev("([v])=>{S.adjustments=S.adjustments.filter(x=>x.studentId!=='c1-s0');S.adjustments.push({id:'adj9',classId:'c1',studentId:'c1-s0',subjectId:'',period:currentPeriod('c1'),value:v});commit()}", [want - now])
        got = ev(look)
        ok(f'{want} is {"not " if red else ""}enough, the bulletin rounds', got == [str(want).replace('.', ','), red], got)
    ok('no errors', not a.errors, a.errors)
sys.exit(bad)
