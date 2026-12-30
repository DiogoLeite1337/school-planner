"""Test helper: opens the built planner with made-up classes, marks and lessons (seed.js) at a fixed date.
Needs: pip install playwright, Google Chrome (CHROME=path) or `playwright install webkit`."""
import sys, json, os, contextlib, pathlib
import time
from playwright.sync_api import sync_playwright, Error, Page

def wait_for(self, expression, arg=None, timeout=30000, polling=None):
    """Playwright's own version puts the condition into the page as text (eval), which the policy of the planner forbids"""
    end = time.time() + timeout / 1000
    while True:
        try:
            r = self.evaluate(expression, arg)
            if r:
                return r
        except Error:  # the page is just being loaded
            pass
        if time.time() > end:
            seen = self.evaluate("[...document.querySelectorAll('.modal,.toast')].map(e=>e.innerText.slice(0,300))")
            raise TimeoutError(f'never true: {expression[:200]} — on the page: {seen}')
        self.wait_for_timeout(40)

Page.wait_for_function = wait_for

APP=os.environ.get('APP', (pathlib.Path(__file__).resolve().parent.parent / 'School-Planner.html').as_uri())
SEED=(pathlib.Path(__file__).parent / 'seed.js').read_text(encoding='utf-8')
MODES={
 'desktop':dict(viewport={'width':1366,'height':800}),
 'wide':dict(viewport={'width':2560,'height':1371}),
 'fhd':dict(viewport={'width':1920,'height':1000}),
 'small':dict(viewport={'width':1280,'height':620}),
 'tablet':dict(viewport={'width':900,'height':1180},has_touch=True,is_mobile=True),
 'phone':dict(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2),
 'mini':dict(viewport={'width':360,'height':640},has_touch=True,is_mobile=True,device_scale_factor=2),
 'land':dict(viewport={'width':844,'height':390},has_touch=True,is_mobile=True,device_scale_factor=2),
}
MOCK_TAURI="""
window.__calls=[];window.__disk=window.__disk||{};
window.__TAURI__={core:{invoke:async(c,a)=>{window.__calls.push([c,a]);
 if(c==='fs_stat'){const p=a.path;return window.__disk[p]!=null?{mtime:1,size:1}:null} if(c==='fs_list')return[]; if(c==='fs_mkdir')return null;
 if(c==='fs_write_text'){window.__disk[a.path]=a.text;return null} if(c==='fetch_text')throw 'offline'; return null}},
 dialog:{save:async o=>{window.__calls.push(['save',o]);return '/tmp/'+o.defaultPath},open:async o=>null},
 fs:{writeFile:async(p,d)=>{window.__calls.push(['writeFile',p,d.length]);}},opener:{openUrl:async u=>{window.__calls.push(['url',u])},openPath:async()=>{}},
 notification:{isPermissionGranted:async()=>false,requestPermission:async()=>'denied',sendNotification(){}},app:{getVersion:async()=>'10.12.0'},updater:{check:async()=>null},process:{relaunch:async()=>{}},event:{listen:async()=>()=>{}},window:{getCurrentWindow:()=>({innerSize:async()=>({width:innerWidth,height:innerHeight}),scaleFactor:async()=>1})},webview:{getCurrentWebview:()=>({setZoom:async()=>{},onDragDropEvent:async()=>()=>{}})}};
"""
MOCK_AND="window.SPAndroid={storageState:()=>JSON.stringify({granted:true,allFiles:true}),requestStorage(){},pickFolder(id){setTimeout(()=>window.__spAndroidReply(id,{cancelled:true}),5)},setBars(){}};"
class App:
    pass
@contextlib.contextmanager
def app(mode='desktop',lang='en',seed=True,now='2026-12-15T10:20:00+01:00',engine='chromium',plat='browser',theme=os.environ.get('THEME','light'),glass=False,style='',extra=None,page_clock=True):
    with sync_playwright() as p:
        kw=dict(MODES[mode]); kw['timezone_id']='Europe/Luxembourg'; kw['locale']='en-GB'; kw['accept_downloads']=True
        if plat=='android': kw['user_agent']='Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0 Mobile Safari/537.36'
        if engine=='webkit':
            import tempfile; kw.pop('accept_downloads',None); ctx=p.webkit.launch_persistent_context(tempfile.mkdtemp(),**kw); b=ctx
        else: b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox','--allow-file-access-from-files'])
        if engine!='webkit': ctx=b.new_context(**kw)
        if plat!='browser': ctx.add_init_script(MOCK_TAURI+(MOCK_AND if plat=='android' else ''))
        pg=ctx.new_page(); a=App(); a.pg=pg; a.ctx=ctx; a.errors=[]
        pg.on('pageerror',lambda e:a.errors.append('PAGEERR '+str(e)[:300]))
        pg.on('console',lambda m:a.errors.append('CONSOLE '+m.text[:300]) if m.type=='error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text else None)
        if now: pg.clock.set_system_time(now)
        pg.goto(APP); pg.wait_for_selector('#view')
        pg.wait_for_function("document.querySelector('#view').children.length>0")
        if seed:
            pg.wait_for_timeout(450); pg.evaluate('modalStack.slice().forEach(m=>m.close())'); pg.evaluate(SEED); pg.evaluate("([l,t,g])=>{window.seedMock();S.settings.language=l;S.settings.theme=t;localStorage.setItem('sp-style',g||'standard');applyTheme();rebuildShell();invalidateCaches();commit();}",[lang,theme,style or os.environ.get('STYLE') or ('glass' if glass else '')])
        yield a
        b.close()
def go(pg,h,ms=60):
    pg.evaluate("h=>{location.hash='#/'+h}",h); pg.wait_for_timeout(ms)
