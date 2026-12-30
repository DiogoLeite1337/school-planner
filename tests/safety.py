"""Nothing gets lost: going back to an older copy while a second device syncs, two open tabs, documents and the clean-up at the start."""
from h import *
import base64, pathlib, tempfile, http.server, threading, functools

D, DIRS, CNT, BAD = {}, {'/sync'}, [0], []


def fs(cmd, a):
    """the made-up folder of the app: the same answers as src-tauri/src/lib.rs"""
    p = a.get('path', '')
    if cmd == 'fs_stat':
        return {'mtime': D[p][1], 'size': len(D[p][0])} if p in D else ({'mtime': 1, 'size': 0, 'dir': True} if p in DIRS else None)
    if cmd == 'fs_list':
        root = p.rstrip('/') + '/'
        names = {k[len(root):].split('/')[0] for k in [*D, *DIRS] if k.startswith(root)}
        return [{'name': n, 'dir': root + n in DIRS} for n in sorted(names)]
    if cmd == 'fs_mkdir':
        DIRS.add(p)
    CNT[0] += 1
    if cmd == 'fs_write_text':
        D[p] = (a['text'].encode(), CNT[0])
    if cmd == 'fs_write_b64':
        D[p] = (base64.b64decode(a['data']), CNT[0])
    if cmd == 'fs_read_b64':
        return base64.b64encode(D[p][0]).decode()
    if cmd == 'fs_read_text':
        return D[p][0].decode()
    if cmd == 'fs_remove':
        for k in [k for k in D if k == p or k.startswith(p + '/')]:
            del D[k]
    return None


def ok(name, cond, info=''):
    if not cond:
        BAD.append(name)
    print('ok  ' if cond else 'FAIL', name, '' if cond else str(info)[:300])


MOCK = MOCK_TAURI.replace('invoke:async(c,a)=>{', "invoke:async(c,a)=>{if(c.startsWith('fs_'))return window.__fs(c,a);").replace(
    'open:async o=>null', "open:async o=>'/sync'"
)
READY = "()=>{modalStack.slice().forEach(m=>m.close('x2'));S.settings.onboarded=true;S.settings.lastExport=new Date().toISOString();commit()}"
TASK = "id=>{S.tasks.push({id,title:id,priority:'low',checklist:[]});commit()}"
HAS = 'ids=>ids.map(id=>S.tasks.some(t=>t.id===id))'


def clock(pages, minute):
    for i, pg in enumerate(pages):
        pg.clock.set_system_time(f'2026-12-{15 + minute // 60:02d}T10:{minute % 60:02d}:0{i}+01:00')


def two_devices(browser):
    pages = []
    for _ in range(2):
        ctx = browser.new_context(viewport={'width': 1366, 'height': 800}, timezone_id='Europe/Luxembourg')
        pg = ctx.new_page()
        pg.expose_function('__fs', fs)
        ctx.add_init_script(MOCK)
        pg.clock.set_system_time('2026-12-15T10:00:00+01:00')
        pg.goto(APP)
        pg.wait_for_timeout(700)
        pg.evaluate(READY)
        pages.append(pg)
    A, B = pages

    def settle():
        for _ in range(3):
            for pg in pages:
                pg.evaluate('async()=>{await persistNow();await checkFolderNewer({auto:true});await writeFolderBackup()}')

    for id in ('old1', 'old2'):
        A.evaluate(TASK, id)
    A.evaluate('()=>{A.linkBackupDir()}')
    A.wait_for_timeout(900)
    B.evaluate('()=>{A.linkBackupDir()}')
    B.wait_for_timeout(1200)
    settle()
    ok('both devices have the first tasks', A.evaluate(HAS, ['old1', 'old2']) == B.evaluate(HAS, ['old1', 'old2']) == [True, True])
    backup = A.evaluate('async()=>JSON.stringify(await buildBackup(true))')

    # the next day something is deleted by mistake, both devices know it
    clock(pages, 65)
    A.evaluate("()=>{S.tasks=S.tasks.filter(t=>t.id!=='old1');S.tasks.find(t=>t.id==='old2').title='spoilt';commit()}")
    B.evaluate(TASK, 'later')
    settle()
    want = ['old1', 'old2', 'later']
    ok('the mistake is on both devices', A.evaluate(HAS, want) == B.evaluate(HAS, want) == [False, True, True])
    state = "[S.tasks.map(t=>t.id+':'+t.title).sort().join(),S.tasks.length]"

    # back to the copy of the day before: it stays, on both devices
    clock(pages, 70)
    A.evaluate("()=>{window.__r=restoreFromDir(backupDir)}")
    A.wait_for_selector('.modal [data-i]')
    A.click('.modal .list-row:last-child')
    A.click('[data-yes]')
    A.wait_for_timeout(500)
    settle()
    r = [A.evaluate(state), B.evaluate(state)]
    ok('a copy of the folder history: goes back on this device', r[0][0] == 'old1:old1,old2:old2', r)
    ok('… and on the other one', r[1] == r[0], r)

    # the same with a backup file
    clock(pages, 80)
    A.evaluate("()=>{S.tasks=S.tasks.filter(t=>t.id!=='old1');commit()}")
    settle()
    clock(pages, 85)
    A.evaluate('t=>{window.__r=importBackupData(JSON.parse(t))}', backup)
    A.click('[data-yes]')
    A.wait_for_timeout(500)
    settle()
    r = [A.evaluate(state), B.evaluate(state)]
    ok('a backup file: goes back on this device', r[0][0] == 'old1:old1,old2:old2', r)
    ok('… and on the other one', r[1] == r[0], r)
    # the clock of one device is ten minutes ahead: an edit made after its change arrived is still the newer one
    A.clock.set_system_time('2026-12-20T10:10:00+01:00')
    B.clock.set_system_time('2026-12-20T10:00:00+01:00')
    A.evaluate("()=>{S.tasks.find(t=>t.id==='old2').title='from A';commit()}")
    settle()
    B.clock.set_system_time('2026-12-20T10:01:00+01:00')
    B.evaluate("()=>{S.tasks.find(t=>t.id==='old2').title='from B, later';commit()}")
    settle()
    r = [pg.evaluate("S.tasks.find(t=>t.id==='old2').title") for pg in pages]
    ok('clocks that differ: the later edit wins', r == ['from B, later'] * 2, r)
    # a password: a document that only exists in the folder gets its locked copy before the readable one goes
    A.evaluate("async()=>{await addFiles([new File(['only here'],'far.txt')]);commit()}")
    settle()
    A.evaluate("()=>store.del('files',S.files[0].id)")
    READ = "async()=>{await store.del('files',S.files[0].id);const b=await getBlob(S.files[0].id);return b?b.text():''}"
    for pw in ('Geheim-2026', 'Anders-2027'):
        A.evaluate('()=>{A.setBackupPassword()}')
        A.wait_for_selector('[data-pw],[data-yes]')
        if A.query_selector('[data-yes]'):
            A.click('[data-yes]')
            A.wait_for_selector('[data-pw]')
        A.fill('[data-pw]', pw)
        A.fill('[data-pw2]', pw)
        A.click('.modal [data-ok]')
        A.wait_for_timeout(2500)
        A.evaluate('async()=>{await persistNow();await writeFolderBackup()}')
        A.wait_for_timeout(300)
        docs = [k for k in D if '/files/' in k]
        ok(f'password {pw[:6]}: only locked documents', docs and all(k.endswith('.enc') for k in docs), docs)
        ok('… and they can be read', A.evaluate(READ) == 'only here')
    # nothing new: the big file in the folder is not read again and again
    n = A.evaluate(
        """async()=>{await checkFolderNewer({auto:true});const f=window.__TAURI__.core.invoke;let n=0;window.__TAURI__.core.invoke=(c,a)=>{if(/fs_read/.test(c)&&/planner-data/.test(a.path))n++;return f(c,a)};
        for(let i=0;i<5;i++)await checkFolderNewer({auto:true});window.__TAURI__.core.invoke=f;return n}"""
    )
    ok('a folder without news is not read again', n == 0, n)


def two_tabs(browser):
    ctx = browser.new_context(viewport={'width': 1366, 'height': 800}, timezone_id='Europe/Luxembourg')
    one = ctx.new_page()
    one.goto(URL)
    one.wait_for_timeout(700)
    one.evaluate(READY)
    one.wait_for_timeout(600)
    two = ctx.new_page()
    two.goto(URL)
    two.wait_for_timeout(700)
    # a dialog is open in the first tab while the second one saves
    one.evaluate("()=>{window.__m=modal({title:'x',body:'<input>'})}")
    two.evaluate(TASK, 'second tab')
    two.wait_for_timeout(700)
    one.evaluate(TASK, 'first tab')
    one.wait_for_timeout(700)
    want = ['first tab', 'second tab']
    stored = "async()=>(await store.get('kv','state')).tasks.map(t=>t.id)"
    ok('two tabs: the later save keeps what the other tab saved', set(want) <= set(one.evaluate(stored)), one.evaluate(stored))
    one.evaluate("()=>__m.close('x')")
    one.wait_for_timeout(1500)
    ok('… and both show it', one.evaluate(HAS, want) == two.evaluate(HAS, want) == [True, True], [one.evaluate(HAS, want), two.evaluate(HAS, want)])
    # a document of the other tab, not yet in the data of this one, survives the clean-up of the start
    fid = two.evaluate("async()=>{const id=await saveBlob(new Blob(['x']));return id}")
    one.evaluate('()=>gcBlobs()')
    ok('the clean-up leaves the documents of another tab', two.evaluate("async id=>!!(await store.get('files',id))", fid))
    two.evaluate("async()=>{const id=await saveBlob(new Blob(['x']));await gcBlobs();window.__k=!!(await store.get('files',id))}")
    ok('… and one that is just being added', two.evaluate('__k'))


def versions(browser):
    """versions whose entry in the list got lost do not stay for ever"""
    ctx = browser.new_context(timezone_id='Europe/Luxembourg')
    pg = ctx.new_page()
    pg.goto(URL)
    pg.wait_for_timeout(700)
    pg.evaluate(READY)
    r = pg.evaluate(
        """async()=>{await store.put('kv','snap:2020-01-01:1','{}');await Promise.all([maybeSnapshot('a'),maybeSnapshot('b'),maybeSnapshot('c')]);await gcBlobs();
        const k=(await store.keys('kv')).filter(k=>String(k).startsWith('snap:')),i=(await store.get('kv','snapIndex'));return [k.length,i.length,['a','b','c'].every(l=>i.some(x=>x.label===l)),k.includes('snap:2020-01-01:1')]}"""
    )
    ok('versions made at the same moment are all in the list, lost ones go', r[0] == r[1] and r[2] and not r[3], r)
    # a document without an entry goes a day later, not before
    r = pg.evaluate(
        """async()=>{const id=await saveBlob(new Blob(['x'])),here=async()=>!!(await store.get('files',id));await gcBlobs();const a=await here();
        await store.put('kv','orphans',{[id]:Date.now()-2*864e5});await gcBlobs();return [a,await here()]}"""
    )
    ok('a document nobody uses is deleted after a day', r == [True, False], r)


def closed_while_typing(browser):
    ctx = browser.new_context(viewport={'width': 1366, 'height': 800}, timezone_id='Europe/Luxembourg')
    pg = ctx.new_page()
    pg.goto(URL)
    pg.wait_for_timeout(700)
    pg.evaluate(READY)
    pg.evaluate(
        """()=>{S.classes.push({id:'c',name:'3A',color:'#2563eb',periodType:'trimester'});S.students.push({id:'s',classId:'c',name:'Lea Weber',order:0});
        S.exams.push({id:'e',classId:'c',title:'Test',date:todayISO(),period:'T1',maxPoints:60,weight:1,bareme:[],studentIds:[]});S=normalize(S);commit();location.hash='#/grades/c/exam/e'}"""
    )
    pg.wait_for_selector('[data-comment]')
    pg.fill('[data-crit]', '45')
    pg.click('[data-comment]')
    pg.keyboard.type('Relis la leçon 3')
    pg.evaluate("()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'))}")
    pg.wait_for_timeout(400)
    r = pg.evaluate("async()=>(await store.get('kv','state')).examResults.map(r=>[r.points,r.comment])")
    ok('the window closes while a remark is being typed: it is saved', r == [[45, 'Relis la leçon 3']], r)


def rules_of_the_page(browser):
    """what a file brings along is never run; a student's page runs in its own frame, without access to the planner"""
    ctx = browser.new_context(timezone_id='Europe/Luxembourg')
    pg = ctx.new_page()
    asked = []
    pg.on('request', lambda q: asked.append(q.url) if not q.url.startswith((URL, 'blob:', 'data:')) else None)
    pg.goto(URL)
    pg.wait_for_timeout(700)
    pg.evaluate(READY)
    pg.evaluate(
        """()=>{const d=document.createElement('div');d.innerHTML='<img src="data:," onerror="window.__run=1"><svg onload="window.__run=2"></svg><a id="js" href="javascript:window.__run=3">x</a>';
        document.body.append(d);document.querySelector('#js').click();const s=document.createElement('script');s.textContent='window.__run=4';document.body.append(s)}"""
    )
    pg.wait_for_timeout(200)
    ok('code in a text is not run', pg.evaluate('window.__run===undefined'))
    names = 'fflate hljs qrcode jsqr xlsx mammoth pdfmake pdffonts katex pdfwork pdfread scratch'.split()
    r = pg.evaluate("async ns=>{const o=[];for(const n of ns)try{await loadLib(n)}catch(e){o.push(n+' '+e)}return o}", names)
    ok('all libraries start, none from the internet', not r and not asked, [r, asked])
    page = '<h1 onclick="this.textContent=\'clicked\'">hi</h1><script>let s;try{s=parent.S.version}catch(e){s="locked out"}document.body.append("runs, "+s)</script>'
    pg.evaluate("async h=>{const [f]=await addFiles([new File([h],'page.html')]);commit();openViewer(f.id)}", page)
    pg.click('[data-mode=run]')
    pg.wait_for_timeout(2500)
    fr = pg.frames[-1]
    fr.evaluate("document.querySelector('h1').click()")
    r = fr.evaluate('document.body.innerText')
    ok('“Run scripts”: the page works, but cannot see the planner', 'clicked' in r and 'runs, locked out' in r, r)


if __name__ == '__main__':
    # tabs share their data only when the page has a real address
    page = pathlib.Path(APP.removeprefix('file://'))
    handler = type('H', (http.server.SimpleHTTPRequestHandler,), {'log_message': lambda *a: None})
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(handler, directory=str(page.parent)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    URL = f'http://127.0.0.1:{srv.server_port}/{page.name}'
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox', '--allow-file-access-from-files'])
        for part in (two_devices, two_tabs, versions, closed_while_typing, rules_of_the_page):
            part(b)
        b.close()
    sys.exit(bool(BAD))
