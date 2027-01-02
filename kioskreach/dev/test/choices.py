import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import json,subprocess,time
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8150','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
def ok(n,v,x=''):print('OK' if v else 'FAIL',n,x)
S=lambda i,d,b=None:dict(pid='n%d'%i,name='S%d'%i,lat=24.1498+i*4e-4,lng=120.685,door=d,**({'b':b} if b else {}))
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',permissions=['geolocation'],geolocation={'latitude':24.1498,'longitude':120.685});c.route('**/*',lambda r:r.continue_() if 'localhost' in r.request.url and '/data/' not in r.request.url else r.abort())
    g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.add_init_script("if(!localStorage['kioskreach-shops'])localStorage.setItem('kioskreach-shops',JSON.stringify({t:Date.now(),l:%s}))"%json.dumps([S(1,'limited','m'),S(2,'yes'),S(3,'yes','m'),S(4,'no','m')]));g.goto('http://localhost:8150/')
    n=lambda:g.inner_text('#pick h2');g.click('#st1');g.click('#needs button >> nth=0');g.wait_for_selector('#pick h2');g.wait_for_timeout(500)
    ok('full entrance and known kiosk first',n()=='S3',n());ok('counts choices','1 / 3' in g.inner_text('#pknext'),g.inner_text('#pknext'))
    seen=[n()]
    for i in range(3):g.click('#pknext');seen.append(n())
    ok('goes through all, never a closed door, then back',seen==['S3','S1','S2','S3'],seen);ok('focus stays',g.evaluate("document.activeElement.id")=='pknext')
    g.click('#pknext');ok('mark follows',g.evaluate("(()=>{const h=document.querySelector('.halo').getBoundingClientRect();return [...document.querySelectorAll('.shop')].find(x=>x.title==='S1').getBoundingClientRect().top>h.top-1})()"))
    g.click('.leaflet-control-zoom-in');g.wait_for_timeout(600);ok('choice kept when the map redraws',n()=='S1',n())
    g.click('#needs button >> nth=2');g.click('#needs button >> nth=2');ok('starts again with new needs',n()=='S3',n())
    def rep(v):
        g.click('#pick .acts button');g.wait_for_selector('dialog[open]');g.locator('dialog[open] button',has_text='回報').first.click();g.click('#k_low');g.check('input[name=c_low][value=%s]'%v);g.click('#save');g.wait_for_selector('#dlg[open]');g.wait_for_timeout(400);g.click('#dlg>[data-close]');g.wait_for_timeout(500)
    rep('yes');x=g.inner_text('#pick');ok('a good report keeps the store','S3' in x and '確認過一部分' in x and '坐著碰得到' in x,x)
    g.add_script_tag(path='node_modules/axe-core/axe.min.js');v=g.evaluate("axe.run().then(r=>r.violations.map(v=>[v.id,v.nodes[0].html.slice(0,100)]))");ok('axe',not v,v);g.screenshot(path='/tmp/c1.png')
    g.click('#pknext');ok('next is S1',n()=='S1',n());rep('no');l=[n()]
    for i in range(2):
        if g.locator('#pknext').count():g.click('#pknext');l.append(n())
    ok('a bad report removes it','S1' not in l,l);ok('no errors',not er,er)
s.kill()
