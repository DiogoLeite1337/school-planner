"""Two devices with one sync folder (made-up file system): both edits, deletions, conflict files, old damaged copies."""
from h import *
import base64, pathlib, posixpath, time, re, sys
D={}; dirs={'/sync'}; CNT=[0]
def fs(cmd,a):
    p=a.get('path','')
    if cmd=='fs_stat': return {'mtime':D[p][1],'size':len(D[p][0])} if p in D else ({'mtime':1,'size':0,'dir':True} if p in dirs else None)
    if cmd=='fs_list': 
        out={}
        for k in list(D)+list(dirs):
            if k.startswith(p.rstrip('/')+'/'): n=k[len(p.rstrip('/'))+1:].split('/')[0]; out[n]=(p.rstrip('/')+'/'+n) in dirs
        return [{'name':n,'dir':d} for n,d in out.items()]
    if cmd=='fs_mkdir': dirs.add(p); return None
    CNT[0]+=1
    if cmd=='fs_write_text': D[p]=(a['text'].encode(),CNT[0]); return None
    if cmd=='fs_write_b64': D[p]=(base64.b64decode(a['data']),CNT[0]); return None
    if cmd=='fs_read_b64': return base64.b64encode(D[p][0]).decode()
    if cmd=='fs_read_text': return D[p][0].decode()
    if cmd=='fs_remove': 
        for k in [k for k in D if k==p or k.startswith(p+'/')]: del D[k]
        return None
    return None
BAD=[]
def ok(n,c,i=''):
    if not c: BAD.append(n)
    print('ok  ' if c else 'FAIL',n,'' if c else str(i)[:300])
old=json.load(open(pathlib.Path(__file__).parent/'fixtures'/'damaged.json'))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']); pgs=[]; errs=[]
    for i in (0,1):
        ctx=b.new_context(viewport={'width':1366,'height':800},timezone_id='Europe/Luxembourg'); pg=ctx.new_page(); pg.expose_function('__fs',fs); pg.on('pageerror',lambda e:errs.append(str(e)))
        ctx.add_init_script(MOCK_TAURI.replace("invoke:async(c,a)=>{","invoke:async(c,a)=>{if(c.startsWith('fs_'))return window.__fs(c,a);").replace("open:async o=>null","open:async o=>'/sync'"))
        pg.clock.set_system_time('2026-12-15T10:20:00+01:00'); pg.goto(APP); pg.wait_for_timeout(900); pg.evaluate("()=>{modalStack.slice().forEach(m=>m.close('x2'));S.settings.onboarded=true;S.settings.lastExport=new Date().toISOString();commit()}"); pgs.append(pg)
    A,B=pgs
    def load(pg,d): pg.evaluate("d=>{window.__p=importBackupData(d)}",d); pg.wait_for_selector('[data-yes]'); pg.click('[data-yes]'); pg.wait_for_timeout(400)
    def tick(pg,ms): pg.wait_for_timeout(ms)
    def settle():
        for _ in range(3):
            for pg in pgs: pg.evaluate("async()=>{await persistNow();const r=await checkFolderNewer({auto:true});await writeFolderBackup();return String(r)}"); pg.wait_for_timeout(250)
    load(A,json.loads(json.dumps(old))); A.evaluate("()=>{A.linkBackupDir()}"); A.wait_for_timeout(1200); print('folder',sorted(D)[:4])
    B.evaluate("()=>{A.linkBackupDir()}"); B.wait_for_timeout(1500); print('B dialog:',B.evaluate("[...document.querySelectorAll('.modal h2')].map(x=>x.textContent)")); settle()
    cnt="[S.lessons.length,S.tasks.length,S.students.length,S.examResults.length]"; ok('second device has everything',A.evaluate(cnt)==B.evaluate(cnt),(A.evaluate(cnt),B.evaluate(cnt)))
    ok('file content arrived',B.evaluate("async()=>{const f=S.files[0];const b=await getBlob(f.id);return b?await b.text():''}")=='x')
    A.evaluate("()=>{S.tasks.push({id:'fromA',title:'A',priority:'low',checklist:[]});commit()}"); A.clock.set_system_time('2026-12-15T10:21:00+01:00'); B.clock.set_system_time('2026-12-15T10:21:05+01:00'); B.evaluate("()=>{S.tasks.push({id:'fromB',title:'B',priority:'low',checklist:[]});S.tasks=S.tasks.filter(t=>t.id!=='k3');S.lessons.find(l=>l.topic==='Version 2').homework='changed on B';commit()}"); settle()
    for n,pg in zip('AB',pgs): r=pg.evaluate("[!!S.tasks.find(t=>t.id==='fromA'),!!S.tasks.find(t=>t.id==='fromB'),!S.tasks.find(t=>t.id==='k3'),S.lessons.filter(l=>l.topic==='Version 2').map(l=>l.homework).join()]"); ok(n+': both edits, deletion, lesson text',r==[True,True,True,'changed on B'],r)
    # a device still on 10.12 writes its damaged copy into the folder as a conflict file
    dd=json.loads(json.dumps(old)); dd.update(device='old-phone',exported='2026-12-15T09:30:00.000Z'); D['/sync/planner-data.sync-conflict-20261215-103000-ABCDEFG.json']=(json.dumps(dd).encode(),CNT[0]+1); n0=A.evaluate("S.lessons.length"); settle()
    r=[pg.evaluate("[S.lessons.length,S.lessons.filter(l=>/^v:/.test(l.id)||l.virtual).length,occurrencesOn('2026-12-15').filter(o=>o.classId==='c1').map(o=>o.topic+'/'+o.homework)]") for pg in pgs]; ok('old damaged copy merged without doubles',r[0]==r[1] and r[0][0]==n0 and r[0][1]==0,(n0,r)); print(r[0][2])
    # typing on one device while the other one saves: the half word stays, the change comes afterwards
    A.evaluate("()=>{S.tasks.push({id:'late',title:'late',priority:'low',checklist:[]});commit()}"); A.evaluate("async()=>{await persistNow();await writeFolderBackup()}")
    B.evaluate("()=>{const i=document.createElement('input');i.id='__t';document.body.append(i);i.focus();i.value='half a wo'}"); ok('nothing arrives while typing',B.evaluate("async()=>[await checkFolderNewer({auto:true}),document.querySelector('#__t').value,S.tasks.some(t=>t.id==='late')]")==['busy','half a wo',False])
    B.evaluate("()=>document.querySelector('#__t').remove()"); settle(); ok('and then it does',B.evaluate("S.tasks.some(t=>t.id==='late')"))
    # the entry of a document arrives before the document
    A.evaluate("async()=>{await addFiles([new File(['later'],'later.txt')]);commit();await persistNow();await writeFolderBackup()}"); k=next(x for x in D if x.endswith('later.txt')); keep=D[k]; settle(); G="async()=>{const f=S.files.find(f=>f.name==='later.txt');const b=await getBlob(f.id);return b?await b.text():''}"
    B.evaluate("()=>store.del('files',S.files.find(f=>f.name==='later.txt').id)"); D.pop(k,None); ok('not there yet',B.evaluate(G)==''); D[k]=keep; ok('there when it is needed',B.evaluate(G)=='later')
    # a password: only locked copies; a device that does not know it writes nothing readable
    A.evaluate("()=>{A.setBackupPassword()}"); A.wait_for_selector('[data-pw]'); A.fill('[data-pw]','Geheim-2026'); A.fill('[data-pw2]','Geheim-2026'); A.click('.modal [data-ok]'); A.wait_for_function("cryptOn()"); A.evaluate("async()=>{await persistNow();await writeFolderBackup()}"); A.wait_for_timeout(500)
    plain=lambda:[x for x in D if x.startswith('/sync') and (x.endswith('.json') and 'keyinfo' not in x or '/files/' in x and not x.endswith('.enc'))]; ok('locked folder: nothing readable',not plain() and any(x.endswith('.spenc') for x in D),plain())
    crypt=A.evaluate("S.settings.crypt"); B.evaluate("async c=>{S.settings.crypt=c;cryptKey=null;folderHold=null;commit();await persistNow();window.__w=await writeFolderBackup({force:true})}",crypt); ok('without the password this device writes nothing',B.evaluate("__w")==False and not plain(),plain())
    ok('no page errors',not errs,errs); b.close()
sys.exit(bool(BAD))
