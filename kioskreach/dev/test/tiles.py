import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import subprocess,time,sys;sys.path.insert(0,'.')
from fetch_stores import rows
from playwright.sync_api import sync_playwright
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
s.kill()
