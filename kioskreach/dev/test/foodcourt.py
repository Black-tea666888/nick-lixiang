# Two stores typed by hand at the same spot (food court, or "use map centre" twice) are two reports. The second must not replace the first.
import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time,json
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8171','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
def ok(n,v,x=''):print('OK' if v else 'FAIL',n,x)
def rt(r):
    try:
        if 'localhost' in r.request.url and '/data/' not in r.request.url:r.continue_()
        else:r.abort()
    except Exception:pass
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    for sch in('light','dark'):
        c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',color_scheme=sch);c.route('**/*',rt);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8171/');g.wait_for_timeout(400);g.click('#st3')
        def rep(name,v):
            g.click('nav [data-v=report]');g.click('#usemap');g.fill('#name',name);g.evaluate("v=>{const i=document.querySelector('input[name=c_low][value='+v+']');i.checked=true;i.dispatchEvent(new Event('change',{bubbles:true}))}",v);g.click('#save')
            g.wait_for_selector('#dlg[open]');t=g.inner_text('#dbody h2');g.click('#dlg [data-close]');g.wait_for_timeout(400);return t
        mine=lambda:g.evaluate("JSON.parse(localStorage['kioskreach-v1']).map(r=>[r.name,r.pid,r.c.low,r.lat,r.lng])")
        ok('first opens',rep('甲店','yes')=='甲店');first=mine();ok('second opens',rep('乙店','no')=='乙店');ok('third opens',rep('丙店','yes')=='丙店')
        m=mine();ok('three reports kept',sorted(x[0] for x in m)==['丙店','乙店','甲店'],m);ok('three different places',len({x[1] for x in m})==3,m)
        ok('first report unchanged',first[0] in m,first);ok('the place itself is not moved',len({(x[3],x[4]) for x in m})==1,m)
        ok('all listed',g.locator('#list .place').count()==3)
        g.screenshot(path='/tmp/fc_%s.png'%sch,full_page=True)
        rep('乙店','yes');m=mine();ok('same name updates its own report',len(m)==3 and [x[2] for x in m if x[0]=='乙店']==['yes'],m)
        g.reload();g.wait_for_timeout(500);ok('still there after reload',g.locator('#list .place').count()==3);c.unroute_all(behavior='ignoreErrors');c.close()
    ok('no errors',not er,er)
s.kill()
