import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import json,subprocess,time
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8149','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
def ok(n,v,x=''):print('OK' if v else 'FAIL',n,x)
S=lambda i,d,b=None:dict(pid='n%d'%i,name='S%d'%i,lat=24.1498+i*6e-4,lng=120.685,door=d,**({'b':b} if b else {}))
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    def new(l,loc='zh-TW',w=390,h=844,**k):
        c=b.new_context(viewport={'width':w,'height':h},locale=loc,permissions=['geolocation'],geolocation={'latitude':24.1498,'longitude':120.685},**k);c.route('**/*',lambda r:r.continue_() if 'localhost' in r.request.url and '/data/' not in r.request.url else r.abort())
        g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.add_init_script("if(!localStorage['kioskreach-shops'])localStorage.setItem('kioskreach-shops',JSON.stringify({t:Date.now(),l:%s}))"%json.dumps(l));g.goto('http://localhost:8149/');return g
    run="document.getAnimations().filter(a=>a.playState==='running').length"
    g=new([S(1,'yes','m'),S(2,'no','o')]);ok('scene waits',g.locator('#hk .done').count()==0);g.wait_for_timeout(4600);ok('scene ends',g.locator('#hk .done').count()==1);ok('home comes to rest',g.evaluate(run)==0,g.evaluate("document.getAnimations().map(a=>a.animationName||a.transitionProperty)"))
    g.click('#hk .k3');g.wait_for_timeout(100);ok('tap plays again',g.locator('#hk .done').count()==0)
    g.click('#st1');g.click('#needs button >> nth=0');g.wait_for_selector('.tr1',state='attached');g.wait_for_timeout(900);ok('card acts out the known feature',g.locator('#pick .k3.lowmode').count()==1);ok('one mark, one line',g.locator('.halo').count()==1 and g.locator('.tr1').count()==1)
    g.evaluate("document.querySelector('#pick .k3').x=1;window.dispatchEvent(new Event('resize'))");g.click('.leaflet-control-zoom-in');g.wait_for_timeout(700);ok('card does not restart when the map moves',g.evaluate("document.querySelector('#pick .k3').x===1"))
    g.click('.leaflet-control-zoom-out');g.wait_for_timeout(5600);ok('map comes to rest',g.evaluate("document.getAnimations().filter(a=>a.playState==='running'&&!a.effect.target.closest('.k3')).length")==0,g.evaluate("document.getAnimations().map(a=>a.animationName+' '+a.effect.target.className)"))
    ok('kiosk comes to rest',g.evaluate(run)==0)
    g.click('#needs button >> nth=0');ok('mark gone without needs',g.locator('.halo').count()==0)
    g=new([S(1,'yes')]);g.click('#st1');g.click('#needs button >> nth=0');g.wait_for_selector('#pick h2');ok('no kiosk picture when nothing is known about it',g.locator('#pick .k3').count()==0)
    g=new([S(1,'yes','m')],reduced_motion='reduce');g.wait_for_timeout(200);ok('reduced motion shows the end at once',g.locator('#hk .done').count()==1 and g.evaluate(run)==0)
    for i,(l,w,z,sc) in enumerate((('zh-TW',1280,0,'light'),('es-ES',320,0,'light'),('en-US',320,2,'light'),('ja-JP',360,1,'dark'),('ko-KR',390,0,'dark'))):
        g=new([S(1,'yes','m')],l,w,color_scheme=sc);g.evaluate("z=>{if(z)document.documentElement.dataset.size=z}",z);g.wait_for_timeout(3200);fit="document.documentElement.scrollWidth<=innerWidth";a=g.evaluate(fit);g.screenshot(path='/tmp/v%d.png'%i);g.click('#st1');g.click('#needs button >> nth=0');g.wait_for_selector('#pick h2');g.wait_for_timeout(1500);ok('fits '+l,a and g.evaluate(fit));g.screenshot(path='/tmp/w%d.png'%i)
        if i in(0,3):g.add_script_tag(path='node_modules/axe-core/axe.min.js');v=g.evaluate("axe.run().then(r=>r.violations.map(v=>[v.id,v.nodes[0].html.slice(0,100)]))");ok('axe '+l,not v,v)
    ok('no errors',not er,er)
s.kill()
