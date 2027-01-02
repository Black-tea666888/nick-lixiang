import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import json,subprocess,time
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
R=lambda n,v:print('OK ' if v else 'FAIL',n)
# a server, not file://: Chromium can drop file:// storage on reload
srv=subprocess.Popen(['python3','-m','http.server','8148','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW');g=c.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)))
    shops=[dict(pid='n%d'%i,name='店%d'%i,lat=24.15+(i%20)*3e-4,lng=120.683+(i//20)*3e-4) for i in range(200)]
    g.add_init_script("if(!localStorage['kioskreach-shops'])localStorage.setItem('kioskreach-shops',JSON.stringify({t:Date.now(),l:%s}))"%json.dumps(shops))
    c.route('**/data/**',lambda r:r.fulfill(status=404));g.goto('http://localhost:8148/');g.wait_for_timeout(500)
    n=lambda s:g.locator(s).count();tot=lambda:sum(int(x) for x in g.locator('.clus').all_inner_texts())+n('.shop')
    R('crowded stores share a number',n('.clus')>0 and n('.shop')+n('.clus')<60);R('none lost',tot()==200);g.screenshot(path='/tmp/pins.png')
    z=g.evaluate("JSON.parse(localStorage['kioskreach-view']||'[0,0,14]')[2]");g.locator('.clus').first.click();g.wait_for_timeout(700);R('tap zooms in',g.evaluate("JSON.parse(localStorage['kioskreach-view'])[2]")>z)
    for i in range(4):
        if n('.shop'):break
        g.locator('.clus').first.click();g.wait_for_timeout(700)
    R('ends at single stores',n('.shop')>0);R('names for screen readers','放大' in (g.locator('.clus').first.get_attribute('title') if n('.clus') else '放大'))
    m=g.locator('#map').bounding_box();a=g.locator('.leaflet-control-attribution').bounding_box();u=g.locator('#load').bounding_box();R('buttons do not cover the map credit',u['y']+u['height']<=a['y']+1 and u['y']>m['y'])
    g.evaluate("()=>{const o=(i,d,b)=>({pid:'n9'+i,name:'S'+i,lat:24.15+i*4e-4,lng:120.685,door:d,b});localStorage['kioskreach-shops']=JSON.stringify({t:Date.now(),l:[o(1,'yes'),o(2,'no','m'),o(3,undefined),o(4,'limited')]});localStorage['kioskreach-view']='[24.151,120.685,17]'}");g.reload();g.wait_for_timeout(600)
    names=lambda:sorted(g.locator('#osm strong').all_inner_texts());R('all stores listed',len(names())==4)
    g.click('#needs button >> nth=0');g.check('#only');R('filter keeps doors a wheelchair can use',names()==['S1','S4'] and n('.shop')==2)
    g.click('#needs button >> nth=0');g.click('#needs button >> nth=1');R('says so when none fit',names()==[] and '還沒有確定' in g.inner_text('#osm'));g.uncheck('#only');g.click('#needs button >> nth=1');R('all back',len(names())==4 and n('.shop')==4)
    g.click('nav [data-v=report]');R('progress starts empty','轉一轉' in g.inner_text('#k3tip'));g.click('#k_pay');g.check('input[name=c_pay][value=yes]');R('progress counts','1 / 8' in g.inner_text('#k3tip'));R('no errors',not er)
srv.kill()
