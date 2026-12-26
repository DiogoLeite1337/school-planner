"""Big windows: automatic content size, use of the width, centred column, code size."""
from h import *
bad=0
def ok(n,c,x=''):
    global bad; bad+=not c; print('ok ' if c else 'BAD',n,'' if c else x)
W="()=>{const c=document.querySelector('#view').getBoundingClientRect();return Math.round(c.width)}"
A="()=>['wide','huge'].map(k=>document.documentElement.hasAttribute('data-'+k))"
with app('wide') as a:
    pg=a.pg; ev=pg.evaluate; go(pg,'tasks',200)
    ok('automatic size 125 %',ev('uiZoom()')==1.25,ev('uiZoom()')); ok('three-column room',ev(A)==[True,True],ev(A)); full=ev(W); ok('content fills',full>2100,full)
    ok('two columns',ev("()=>{const [x,y]=[...document.querySelectorAll('.split>div')].map(d=>d.getBoundingClientRect());return x.top===y.top&&y.left>x.right}"))
    ok('tabs over the content',(go(pg,'calendar',250),ev("()=>Math.abs(document.querySelector('.subnav').getBoundingClientRect().left-document.querySelector('#view').getBoundingClientRect().left)<1"))[1])
    for p in ('calendar','timetable'):
        go(pg,p,300); r=ev("()=>{const b=document.querySelector('.cal,.tt-table').getBoundingClientRect();return [Math.round(b.bottom),innerHeight,document.documentElement.scrollHeight]}"); ok(p+' fills the height',0.8*r[1]<r[0]<=r[1]*1.04,r)
    # a lesson can still be made where one clicks
    go(pg,'calendar',300); b=pg.locator('.day-col').nth(3).bounding_box(); hh=ev("+document.querySelector('.day-col').dataset.hh*pageZoom()"); h0=ev("+document.querySelector('.day-col').dataset.h0")
    pg.mouse.click(b['x']+60,b['y']+hh*(16-h0)+hh*.3); pg.wait_for_timeout(300); t=ev("document.querySelector('.menu .menu-title')?.textContent"); ok('click in the calendar = right time',str(t).endswith('16:15'),t); pg.mouse.click(700,40); pg.wait_for_timeout(200); ok('a click outside closes that menu',ev("!document.querySelector('.menu')"))
    go(pg,'settings',300); pg.click('[data-a=pickLayout][data-v=center]'); pg.wait_for_timeout(200); ok('centred column',abs(ev(W)-1480*1.25)<3 and ev(A)==[False,False],ev(W)); go(pg,'calendar',300); ok('centred: normal rows',ev("document.querySelector('.day-col').dataset.hh")=='54')
    pg.reload(); pg.wait_for_function("window.S||document.querySelector('#view').children.length"); ok('choice stays',ev('uiLayout()')=='center'); ev("setLayout('fill')")
    ev("A.zoomOut()"); ok('smaller',ev('uiZoom()')==1.1); ev("A.zoomReset()"); ok('Ctrl 0 = automatic',ev('[uiZoom(),zoomChoice()]')==[1.25,0]); ev("setZoom(1)"); ok('100 % can be chosen',ev('uiZoom()')==1); ev("localStorage.setItem('sp-zoom','1')"); ok('old reset = automatic',ev('uiZoom()')==1.25); ev("setZoom(0)")
    go(pg,'calendar',200); pg.set_viewport_size({'width':1366,'height':768}); pg.wait_for_timeout(500); ok('small window: normal size',ev('[uiZoom(),document.querySelector(".day-col").dataset.hh]')==[1,'54'] and ev(A)==[False,False],ev('uiZoom()'))
    pg.set_viewport_size({'width':3440,'height':1400}); pg.wait_for_timeout(500); ok('very wide: 150 %, no endless lines',ev('uiZoom()')==1.5 and ev(W)<=2240*1.5+2,ev(W)); ok('no page overflow',ev('document.documentElement.scrollWidth-document.documentElement.clientWidth')<=0)
    ok('no errors',not a.errors,a.errors)
# the app zooms natively: the window tells its size, the zoom must not chase itself
with app('wide',plat='tauri') as a:
    pg=a.pg; ev=pg.evaluate; pg.wait_for_timeout(300); ok('app: native zoom',ev("[uiZoom(),document.documentElement.style.zoom]")==[1.25,''],ev("[uiZoom(),document.documentElement.style.zoom]"))
    ev("()=>{window.__TAURI__.window.getCurrentWindow=()=>({innerSize:async()=>({width:2560,height:1371}),scaleFactor:async()=>1})}"); pg.set_viewport_size({'width':2048,'height':1097}); pg.wait_for_timeout(600); ok('app: stays after the zoom',ev('uiZoom()')==1.25,ev('uiZoom()')); ok('app: room',ev(A)==[True,True]); ok('app: no errors',not a.errors,a.errors)
for m in ('phone','tablet'):
    with app(m) as a: ok(m+' unchanged',a.pg.evaluate('[uiZoom(),document.documentElement.hasAttribute("data-wide")]')==[1,False])
print('bad',bad)
import sys; sys.exit(bad > 0)
