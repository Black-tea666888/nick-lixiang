import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
# Planning a trip: the person is in Taichung and looks at Osaka. Distances and "nearest" must follow the place on the map.
import subprocess,time
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8163','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
def ok(n,v,x=''):print('OK' if v else 'FAIL',n,x)
A={'access-control-allow-origin':'*'}
N=lambda i,la,lo,n:{"type":"node","id":i,"lat":la,"lon":lo,"tags":{"name":n,"wheelchair":"yes"}}
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    for sch in ('light','dark'):
        c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',color_scheme=sch,permissions=['geolocation'],geolocation={'latitude':24.15,'longitude':120.685});osaka=[]
        def rt(r):
            u=r.request.url
            if u.endswith('/data/index.json'):r.fulfill(json={"tiles":["6_27"]})
            elif u.endswith('/data/6_27.json'):r.fulfill(json=[["n70",'遠一點的店',34.70,135.60,"y",""]])
            elif '/data/' in u:r.fulfill(status=404)
            elif 'localhost' in u:r.continue_()
            elif 'nominatim' in u:r.fulfill(json=[{"name":"大阪","display_name":"大阪, 日本","lat":"34.70","lon":"135.50"}],headers=A)
            elif 'overpass' in u:r.fulfill(json={"elements":osaka if '34.' in r.request.post_data else [N(1,24.1502,120.685,"台中店")]},headers=A)
            else:r.abort()
        c.route('**/*',rt);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8163/');g.click('#st1');g.click('#needs button >> nth=0');g.wait_for_selector('#pick h2');g.wait_for_timeout(500)
        x=g.inner_text('#pick');ok('at home: distance from you','台中店' in x and '20 m' in x,x)
        go=lambda q:(g.fill('#q',q),g.click('#go'),g.wait_for_timeout(1200))
        go('大阪');x=g.inner_text('#pick');ok('nothing on the screen there: names the nearest one there',g.locator('#pick .pri').count()==1 and '9.1 km' in x and '離地圖中間最近' in x,x);g.screenshot(path='/tmp/e_far_%s.png'%sch)
        g.add_script_tag(path='node_modules/axe-core/axe.min.js');v=g.evaluate("axe.run().then(r=>r.violations.map(v=>[v.id,v.nodes[0].html.slice(0,100)]))");ok('axe',not v,v)
        g.click('#pick .pri');g.wait_for_timeout(1000);x=g.inner_text('#pick');ok('one tap goes there','遠一點的店' in x,x)
        # The west one is nearer to Taichung, the other is nearer to the place searched for.
        osaka[:]=[N(11,34.70,135.4985,"西店"),N(12,34.7003,135.50,"中心店")];g.reload();g.wait_for_timeout(800);go('大阪')
        x=g.inner_text('#pick');ok('suggests the one nearest to the place searched for','中心店' in x,x);ok('no distance from another country','km' not in x,x)
        x=g.inner_text('#osm');ok('list follows the place too',x.index('中心店')<x.index('西店') and 'km' not in x,x);g.screenshot(path='/tmp/e_pick_%s.png'%sch)
        g.click('#me');g.wait_for_timeout(1200);x=g.inner_text('#pick');ok('back home: distance from you again','台中店' in x and '20 m' in x,x)
    ok('no errors',not er,er)
s.kill()
