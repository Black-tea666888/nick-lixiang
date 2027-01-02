import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time,sys;sys.path.insert(0,'.')
from fetch_stores import rows
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8133','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
R=lambda n,v:print('OK ' if v else 'FAIL',n)
raw=[{"type":"node","id":1,"lat":24.1501,"lon":120.685,"tags":{"name":"麥當勞","branch":"一中店","wheelchair":"yes"}},{"type":"way","id":2,"center":{"lat":24.1505,"lon":120.685},"tags":{"brand":"McDonald's"}},{"type":"relation","id":3,"center":{"lat":1,"lon":1},"tags":{"name":"x"}},{"type":"node","id":4,"lat":24.15,"lon":120.6,"tags":{}}]
T=list(rows(raw,'m'));R('rows parsed',T==[["n1","麥當勞 一中店",24.1501,120.685,"y","m"],["w2","McDonald's",24.1505,120.685,"","m"]])
far=[["n%d"%(100+i),"遠店%d"%i,22.6+i*1e-4,120.3,"","m"] for i in range(900)]
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW')
    def rt(r):
        u=r.request.url
        if u.endswith('data/index.json'):r.fulfill(json={"total":2,"tiles":["4_24"]})
        elif u.endswith('data/4_24.json'):r.fulfill(json=T+far+[["bad","x",1,1,"","m"]])
        elif 'localhost' in u:r.continue_()
        else:r.abort()
    c.route('**/*',rt);g=c.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8133/');g.wait_for_selector('#osm li')
    R('stores without any outside service',g.locator('#osm strong').all_inner_texts().__len__()==2);R('door known',any('輪椅可進' in x for x in g.locator('#osm .sm').all_inner_texts()))
    R('brand facts attached',g.locator('#osm .bf').count()==2);R('no errors',not er)
    c.unroute('**/*');c.route('**/*',lambda r:r.fulfill(status=404) if 'data/' in r.request.url else(r.continue_() if 'localhost' in r.request.url else r.abort()));g.evaluate('localStorage.clear()');g.reload();g.wait_for_timeout(2500);R('works when files are missing',g.locator('nav button').count()==4 and not er)
    # The live lookup returns the same stores a moment later. It must not drop the branch that tells them apart.
    def live(tags,lang,**k):
        c=b.new_context(viewport={'width':390,'height':844},locale=lang,**k);n=[0]
        def rt2(r):
            if 'overpass' in r.request.url:n[0]+=1;r.fulfill(json={"elements":[dict(type='node',id=i+1,lat=24.1501+i*4e-4,lon=120.685,tags=x) for i,x in enumerate(tags)]},headers={'access-control-allow-origin':'*'})
            else:rt(r)
        c.route('**/*',rt2);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8133/');g.wait_for_selector('#osm li');t0=time.time()
        while not n[0] and time.time()-t0<8:g.wait_for_timeout(100)
        g.wait_for_timeout(400);R('live lookup ran',n[0]>0);return g,sorted(g.locator('#osm strong').all_inner_texts())
    M=[{"name":"麥當勞","branch":"一中店","name:en":"McDonald's","brand:wikidata":"Q38076"},{"name":"麥當勞 三民店","branch":"三民店","name:en":"McDonald's","branch:en":"Sanmin","brand:wikidata":"Q38076"},{"name":"小吃店","branch":"<b>x</b>"},{"name":"早餐店"}]
    g,n=live(M,'zh-TW');R('branch kept after live lookup, never twice, as text','麥當勞 一中店' in n and '麥當勞 三民店' in n and '小吃店 <b>x</b>' in n and '早餐店' in n)
    g.screenshot(path='/tmp/t1.png',full_page=True);g.locator('#osm button',has_text='一中店').click();g.wait_for_timeout(300);g.screenshot(path='/tmp/t2.png');g.locator('#dbody .pri').click();R('report names the branch',g.input_value('#name')=='麥當勞 一中店')
    g,n=live(M,'en-US',color_scheme='dark');R('branch in the chosen language when known',"McDonald's Sanmin" in n and "McDonald's 一中店" in n);g.screenshot(path='/tmp/t3.png',full_page=True);R('still no errors',not er)
s.kill()
