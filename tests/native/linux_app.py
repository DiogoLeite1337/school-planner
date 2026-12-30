"""The real Linux app against stand-ins for the desktop (file dialog portal, notifications, tray):
xvfb-run -a dbus-run-session -- python3 tests/native/linux_app.py   (BIN=path of a build with --features tauri/custom-protocol;
needs webkit2gtk-driver, xdotool, dbus-next, python-xlib)"""
import asyncio, json, os, subprocess, sys, time, urllib.request, signal, shutil
from dbus_next.aio import MessageBus
from dbus_next.service import ServiceInterface, method, signal as sig, dbus_property
from dbus_next import Variant, PropertyAccess, Message, MessageType
BIN=os.environ.get('BIN','src-tauri/target/debug/school-planner'); LOG=[]; HOME='/tmp/sphome'
class Notif(ServiceInterface):
    def __init__(s): super().__init__('org.freedesktop.Notifications'); s.n=0
    @method()
    def Notify(s,app:'s',rid:'u',icon:'s',summ:'s',body:'s',acts:'as',hints:'a{sv}',exp:'i')->'u':
        s.n+=1; LOG.append(('notify',app,icon,summ,body,acts,{k:v.value for k,v in hints.items()},s.n)); return s.n
    @method()
    def GetCapabilities(s)->'as': return ['body','actions']
    @method()
    def GetServerInformation(s)->'ssss': return ['mock','x','1','1.2']
    @method()
    def CloseNotification(s,i:'u'): pass
    @sig()
    def ActionInvoked(s,i,a)->'us': return [i,a]
    @sig()
    def NotificationClosed(s,i,r)->'uu': return [i,r]
class Watcher(ServiceInterface):
    def __init__(s): super().__init__('org.kde.StatusNotifierWatcher'); s.items=[]
    @method()
    def RegisterStatusNotifierItem(s,x:'s'): s.items.append(x); LOG.append(('tray',x))
    @method()
    def RegisterStatusNotifierHost(s,x:'s'): pass
    @dbus_property(access=PropertyAccess.READ)
    def RegisteredStatusNotifierItems(s)->'as': return s.items
    @dbus_property(access=PropertyAccess.READ)
    def IsStatusNotifierHostRegistered(s)->'b': return True
    @dbus_property(access=PropertyAccess.READ)
    def ProtocolVersion(s)->'i': return 0
    @sig()
    def StatusNotifierHostRegistered(s): pass
def wd(m,p,d=None,t=60):
    r=urllib.request.Request('http://127.0.0.1:4777'+p,method=m,data=None if d is None else json.dumps(d).encode(),headers={'Content-Type':'application/json'})
    return json.load(urllib.request.build_opener(urllib.request.ProxyHandler({})).open(r,timeout=t))['value']
async def main():
    bus=await MessageBus().connect(); N=Notif(); W=Watcher(); bus.export('/org/freedesktop/Notifications',N); bus.export('/StatusNotifierWatcher',W)
    await bus.request_name('org.freedesktop.Notifications'); await bus.request_name('org.kde.StatusNotifierWatcher')
    REPLY={}
    def portal(msg):
        if msg.interface=='org.freedesktop.portal.FileChooser' and msg.member in('OpenFile','SaveFile'):
            o={k:v.value for k,v in msg.body[2].items()}; tok=o.get('handle_token','t'); path='/org/freedesktop/portal/desktop/request/'+msg.sender[1:].replace('.','_')+'/'+tok
            LOG.append(('portal',msg.member,msg.body[1],o)); rep=Message.new_method_return(msg,'o',[path]); uris=REPLY.get(msg.member)
            async def later():
                await asyncio.sleep(.3); await bus.send(Message(destination=msg.sender,message_type=MessageType.SIGNAL,path=path,interface='org.freedesktop.portal.Request',member='Response',signature='ua{sv}',body=[0 if uris else 1,{'uris':Variant('as',uris or [])}]))
            asyncio.ensure_future(later()); return rep
        if msg.interface=='org.freedesktop.DBus.Properties' and msg.path=='/org/freedesktop/portal/desktop' and msg.member=='Get': return Message.new_method_return(msg,'v',[Variant('u',4)])
        if msg.interface=='org.freedesktop.DBus.Properties' and msg.path=='/org/freedesktop/portal/desktop' and msg.member=='GetAll': return Message.new_method_return(msg,'a{sv}',[{'version':Variant('u',4)}])
    bus.add_message_handler(portal); await bus.request_name('org.freedesktop.portal.Desktop')
    shutil.rmtree(HOME,ignore_errors=True); os.makedirs(HOME); env={**os.environ,'HOME':HOME,'XDG_DATA_HOME':HOME+'/d','XDG_CACHE_HOME':HOME+'/c','XDG_CONFIG_HOME':HOME+'/cfg','TZ':'Europe/Luxembourg','WEBKIT_DISABLE_COMPOSITING_MODE':'1','TAURI_AUTOMATION':'true','TAURI_WEBVIEW_AUTOMATION':'true'}
    fake=HOME+'/bin'; os.makedirs(fake); open(fake+'/xdg-open','w').write('#!/bin/sh\necho "$@|$LD_LIBRARY_PATH|$APPDIR|$PATH" >> '+HOME+'/opened\n'); os.chmod(fake+'/xdg-open',0o755)
    env['PATH']=fake+':'+env['PATH']; env.update(APPIMAGE='/x/School Planner.AppImage',APPDIR='/tmp/.mount_SP'); env['LD_LIBRARY_PATH']='/tmp/.mount_SP/usr/lib'
    dr=subprocess.Popen(['WebKitWebDriver','--port=4777'],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); loop=asyncio.get_event_loop(); run=lambda f,*a:loop.run_in_executor(None,f,*a); await asyncio.sleep(1)
    s=await run(wd,'POST','/session',{'capabilities':{'alwaysMatch':{'webkitgtk:browserOptions':{'binary':BIN,'args':sys.argv[1:]}}}}); sid='/session/'+s['sessionId']
    js=lambda c:run(wd,'POST',sid+'/execute/async',{'script':'const cb=arguments[0];(async()=>{'+c+'})().then(cb,e=>cb("ERR "+e))','args':[]})
    ok=lambda n,c,x='':print('ok ' if c else 'BAD',n,'' if c else x)
    await asyncio.sleep(5); ok('started',await js("return IS_APP_DESKTOP&&!!S"))
    r=await js("const out={};document.createElement('script');const cdn=[];const add=document.head.appendChild.bind(document.head);document.head.appendChild=e=>{if(/^http/.test(e.src||''))cdn.push(e.src);return add(e)};for(const n of ['xlsx','mammoth','katex','qrcode','jsqr','hljs']){try{out[n]=!!await loadLib(n)}catch(e){out[n]=String(e)}}out.pdf=!!(await loadPdfMake()).vfs;out.fonts=(await unpackLib('codefonts')).length>1000;out.css=(await katexCss()).length>1000;out.cdn=cdn.length;return out"); ok('libraries come from the app, not from the internet',r['cdn']==0 and all(v is True for k,v in r.items() if k!='cdn'),r)
    r=await js("const d=document.createElement('div');d.innerHTML='<img src=\"data:,\" onerror=\"window.__run=1\"><a id=js href=\"javascript:window.__run=2\">x</a>';document.body.append(d);document.querySelector('#js').click();await new Promise(r=>setTimeout(r,500));return String(window.__run)"); ok('code in a text is not run',r=='undefined',r)
    r=await js("const box=document.createElement('div');document.body.append(box);const got=new Promise(r=>addEventListener('message',e=>{if(e.data&&e.data.probe)r(e.data.probe)}));runHtml(box,'<script>let s;try{s=parent.S.version}catch(e){s=\"locked out\"}parent.postMessage({probe:s+\" \"+!!(window.__TAURI__&&window.__TAURI__.core)},\"*\")<\\/script>');const v=await Promise.race([got,new Promise(r=>setTimeout(()=>r('timeout'),9000))]);box.remove();return v"); ok('“Run scripts” works and is locked out',str(r).startswith('locked out'),r); print('  ',r)
    # file dialog
    p=HOME+'/Klasse 3GIG.csv'; open(p,'w').write('a;b\n'); from urllib.parse import quote
    REPLY['OpenFile']=['file://'+quote(p)]
    r=await js("const i=document.createElement('input');i.type='file';i.accept='.csv,.xlsx';const p=new Promise(r=>i.onchange=()=>r(i.files[0].name));i.click();return Promise.race([p,new Promise(r=>setTimeout(()=>r('timeout'),8000))])"); ok('open: dialog of the desktop',r=='Klasse 3GIG.csv',r); print('  ',[x for x in LOG if x[0]=='portal'][-1:])
    REPLY['SaveFile']=['file://'+HOME+'/out.txt']; await js("await P.saveBlob(new Blob(['hello']),'out.txt')"); await asyncio.sleep(.5); ok('save: dialog of the desktop',os.path.exists(HOME+'/out.txt') and open(HOME+'/out.txt').read()=='hello',LOG[-1]); print('  ',[x for x in LOG if x[0]=='portal'][-1:])
    REPLY['OpenFile']=['file://'+HOME]; r=await js("const d=await P.pickFolder('Folder');return d&&d.name"); ok('folder dialog',r=='sphome',r); REPLY.clear(); r=await js("return String(await P.pickFolder('Folder'))"); ok('cancelled',r=='null',r)
    r=await js("P.openUrl('https://example.org/a?b=1');const [f]=await addFiles([new File(['abc'],'Notes é.txt')]);await openOutside(f.id);return outside.get(f.id).path"); await asyncio.sleep(1); o=open(HOME+'/opened').read().split('\n'); ok('programs get a clean environment',len(o)==3 and o[0].startswith('https://example.org/a?b=1||') and 'Notes é.txt||' in o[1] and '.mount' not in ''.join(o),o); ok('copy written',open(r).read()=='abc',r)
    r=await js("try{await tinvoke('open_path',{path:'../x'});return 'no'}catch(e){return e}"); ok('odd path refused',r=='Invalid path',r)
    r=await js("S.classes.push({id:'zz',name:'9Z9',color:'#888'});S.students.push({id:'z1',classId:'zz',name:'ADLER Kim',order:0},{id:'z2',classId:'zz',name:'BUCHE Lou',order:1});const zip=zipStore([{name:'T/Kim/a.txt',data:'1'},{name:'T/Buche/a.txt',data:'2'},{name:'T/x.txt',data:'3'}]);const h=await storeHandIns([new File([zip],'T.zip')],{classId:'zz'});commit();const f=filesOf('student:z1')[0];return [h.saved,h.students.size,h.open,f.name,await (await getBlob(f.id)).text(),filesOf('student:z2').length]"); ok('files go to their students',r==[3,2,1,'a.txt','1',1],r)
    # notifications
    await js("localStorage.setItem('sp-remind',JSON.stringify({on:true,bg:true}));S.tasks.push({id:'q',title:'Copy <tests> & more',due:todayISO(),done:false,priority:'low',checklist:[]});commit();remindSend(true)")
    await asyncio.sleep(3); await js("await tinvoke('remind_plan',{items:[{key:'k1',at:Date.now()-1000,until:Date.now()+60000,title:'Tomorrow: 2 things due',body:'• A <b>\\n• B & C',open:'go:tasks'},{key:'old',at:1000,until:2000,title:'too late',body:'',open:''},{key:'k2',at:Date.now()+12000,until:Date.now()+60000,title:'later',body:'',open:'go:notes'}]})"); await asyncio.sleep(2)
    n=[x for x in LOG if x[0]=='notify']; print('  ',n); ok('due now is shown, too late not',[x[3] for x in n][-1]=='Tomorrow: 2 things due' and not any(x[3]=='too late' for x in n)); ok('page remembers',await js("return !!remindDone.all().k1&&!!remindDone.all().old"))
    ok('name and icon',n[-1][1]=='School Planner' and os.path.exists(n[-1][2])); ok('tray icon',len(W.items)>=1,W.items)
    N.ActionInvoked(n[-1][7],'default'); await asyncio.sleep(1.5); ok('click leads to the page',await js("return route.page")=='tasks',await js("return route.page"))
    # buttons
    await js("S.tasks.push({id:'btn',title:'Button',due:todayISO(),done:false,priority:'low',checklist:[]});commit();remindNow({title:'With buttons',open:'ref:task:btn',acts:remindActs({kind:'task',id:'btn',date:todayISO()},todayISO())})"); await asyncio.sleep(1.5)
    n=[x for x in LOG if x[0]=='notify'][-1]; ok('buttons on the notification',n[5][:2]==['default',''] and [n[5][i] for i in range(2,len(n[5]),2)][0]=='done:task:btn' and len(n[5])==8,n); N.ActionInvoked(n[7],'done:task:btn'); await asyncio.sleep(1); ok('“Done” ticks the task',await js("return S.tasks.find(t=>t.id==='btn').done")); 
    await js("remindNow({title:'Again',acts:[SNOOZE()]})"); await asyncio.sleep(1.5); n=[x for x in LOG if x[0]=='notify'][-1]; N.ActionInvoked(n[7],'snooze'); await asyncio.sleep(1); ok('“In 1 hour” is planned',await js("return snoozed.all().length")==1)
    vis=lambda:subprocess.run("xdotool search --onlyvisible --name 'School Planner' | wc -l",shell=True,capture_output=True,text=True).stdout.strip()
    v0=vis(); await js("remindSend=()=>{};await tinvoke('remind_plan',{items:[{key:'k3',at:Date.now()+9000,until:Date.now()+60000,title:'later',body:'',open:'go:notes'}]})"); subprocess.run(['python3',os.path.join(os.path.dirname(os.path.abspath(__file__)),'wclose.py')]); await asyncio.sleep(1.5); ok('closing hides the window',v0!='0' and vis()=='0',(v0,vis())); n=[x for x in LOG if x[0]=='notify']; ok('says that it keeps running',n[-1][3]=='School Planner keeps running',n[-1])
    await asyncio.sleep(20); n=[x for x in LOG if x[0]=='notify']; ok('reminds with the window hidden',n[-1][3]=='later',n[-1]); N.ActionInvoked(n[-1][7],'default'); await asyncio.sleep(1.5); ok('click brings the window back',vis()!='0'); ok('… on the right page',await js("return route.page")=='notes')
    r=await js("await tinvoke('autostart_set',{on:true});return tinvoke('autostart_get')"); import glob; f=glob.glob(HOME+'/**/autostart/*',recursive=True,include_hidden=True); ok('starts with the computer',r is True and f,(r,f)); print('  ',open(f[0]).read() if f else ''); await js("await tinvoke('autostart_set',{on:false})"); ok('and not any more',not glob.glob(HOME+'/**/autostart/*',recursive=True,include_hidden=True))
    # window on the beamer: a second screen beside the first one
    sh=lambda c:subprocess.run(c,shell=True,capture_output=True,text=True).stdout.strip()
    n=await js("return tinvoke('projector_screens')"); print('   screens:',n) # two of them: an Xorg with the dummy driver, xrandr --output DUMMY1 --right-of DUMMY0, and a window manager
    if n>1:
        r=await js("const l={id:'pj',classId:S.classes[0].id,date:todayISO(),start:'00:00',end:'23:59',status:'planned',topic:'Loops',goal:'What a loop does',phases:[{title:'Start',min:5},{title:'Work',min:9}]};S.lessons.push(l);commit();startTeach('pj');await new Promise(r=>setTimeout(r,900));A.teachProjector();await new Promise(r=>setTimeout(r,3500));return projWin&&projWin.kind"); ok('window for the beamer',r=='app',r)
        g=sh("for w in $(xdotool search --onlyvisible --name '^Projector$'); do xdotool getwindowgeometry --shell $w | tr '\\n' ' '; done"); ok('… on the other screen, full size','X=1920' in g and 'WIDTH=1920' in g and 'HEIGHT=1080' in g,g); print('  ',g); sh('import -window root '+HOME+'/two.png')
        sh("xdotool search --onlyvisible --name '^Projector$' windowactivate --sync"); await asyncio.sleep(.5); sh('xdotool key Right'); await asyncio.sleep(1.2); ok('its keys reach the planner',await js("return S.lessons.find(l=>l.id==='pj').live.phase")==1)
        sh("xdotool search --onlyvisible --name '^Projector$' windowclose"); await asyncio.sleep(1.5); ok('closed by hand: the planner knows',await js("return projWin===null"))
        await js("A.teachProjector()"); await asyncio.sleep(3); sh('import -window root '+HOME+'/two.png'); await js("projEnd();S.lessons=S.lessons.filter(l=>l.id!=='pj');commit()"); await asyncio.sleep(1); ok('closed by the planner',sh("xdotool search --onlyvisible --name '^Projector$'")=='')
    # size of the window: kept for the next start
    sh("xdotool search --onlyvisible --name 'School Planner' windowsize --sync 1100 740"); await asyncio.sleep(12); f=glob.glob(HOME+'/**/window.json',recursive=True); z=json.load(open(f[0])) if f else {}; ok('size is kept',z.get('w')==1100 and z.get('h')==740,z); await js("commit()")
    # tray menu
    if W.items:
        it=W.items[-1]; dest=it if not it.startswith('/') else None; obj='/StatusNotifierItem'
        async def call(path,iface,member,sg='',body=[]): return await bus.call(Message(destination=dest,path=path,interface=iface,member=member,signature=sg,body=body))
        r=await call(obj,'org.freedesktop.DBus.Properties','Get','ss',['org.kde.StatusNotifierItem','Menu']); mp=r.body[0].value; r=await call(mp,'com.canonical.dbusmenu','GetLayout','iias',[0,-1,[]]); ch=[(c.value[0],c.value[1].get('label',Variant('s','')).value) for c in r.body[1][2]]; L=[x[1] for x in ch]; ok('tray menu',L[-2:]==['Open School Planner','Quit'] and 'New task' in L and 'Teach now' in L,ch); print('  ',L)
        await js("modalStack.slice().forEach(m=>m.close());go('today')"); await call(mp,'com.canonical.dbusmenu','Event','isvu',[ch[L.index('Timetable')][0],'clicked',Variant('s',''),0]); await asyncio.sleep(1.5); ok('tray: a short way',await js("return route.page")=='timetable',await js("return route.page"))
        await js("S.classes.push({id:'nx',name:'7X7',color:'#888'});const d=addDaysISO(todayISO(),0);S.lessons.push({id:'nxl',classId:'nx',date:d,start:'00:00',end:'23:59',status:'planned',room:'Q1'});commit();linksSend()"); await asyncio.sleep(1); r=await call(mp,'com.canonical.dbusmenu','GetLayout','iias',[0,-1,[]]); ch=[(c.value[0],c.value[1].get('label',Variant('s','')).value) for c in r.body[1][2]]; ok('tray: the lesson that runs stands first','7X7' in ch[0][1],ch)
        subprocess.run(['python3',os.path.join(os.path.dirname(os.path.abspath(__file__)),'wclose.py')]); await asyncio.sleep(1); r=await call(obj,'org.kde.StatusNotifierItem','Activate','ii',[0,0]); await asyncio.sleep(1); ok('tray click opens',vis()!='0',(r.body,vis()))
        await call(mp,'com.canonical.dbusmenu','Event','isvu',[ch[-1][0],'clicked',Variant('s',''),0]); await asyncio.sleep(3); ok('tray: quit',subprocess.run(['pgrep','-x','school-planner'],capture_output=True).returncode!=0)
    dr.terminate()
    # started with the computer: hidden, page running, a second start shows it
    env.pop('TAURI_AUTOMATION'); env.pop('TAURI_WEBVIEW_AUTOMATION'); LOG.clear(); W.items.clear()
    p1=subprocess.Popen([BIN,'--hidden'],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); await asyncio.sleep(7); ok('--hidden: no window',vis()=='0',vis()); ok('--hidden: planner works, tray icon there',bool(W.items),LOG)
    subprocess.Popen([BIN],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); await asyncio.sleep(3); ok('second start shows the window',vis()!='0'); g=sh("xdotool search --onlyvisible --name 'School Planner' getwindowgeometry"); ok('as large as it was left','1100x740' in g,g); p1.terminate()
asyncio.run(main())
