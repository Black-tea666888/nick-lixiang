import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
# The public store lookup is down or slow: a report near you must still work.
import subprocess,time
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8153','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
def ok(n,v,x=''):print('OK' if v else 'FAIL',n,x)
LIST=[["n1","甲店",24.1499,120.685,"y","m"],["n2","乙店",24.1510,120.685,"","m"],["n3","遠店",24.1700,120.685,"","m"]]
LIVE={"elements":[{"type":"node","id":9,"lat":24.1500,"lon":120.685,"tags":{"name":"小店"}}]}
with sync_playwright() as p:
    b=p.chromium.launch();er=[];held=[];over=[]
    def new(mode,shipped=True,l='zh-TW',dark='light'):
        c=b.new_context(viewport={'width':390,'height':844},locale=l,color_scheme=dark,permissions=['geolocation'],geolocation={'latitude':24.1498,'longitude':120.685})
        def rt(r):
            u=r.request.url
            if u.endswith('data/index.json') and shipped:r.fulfill(json={"total":3,"tiles":["4_24"]})
            elif u.endswith('data/4_24.json') and shipped:r.fulfill(json=LIST)
            elif '/data/' in u:r.fulfill(status=404)
            elif 'localhost' in u:r.continue_()
            elif 'overpass' in u and mode=='live':r.fulfill(json=LIVE,headers={'access-control-allow-origin':'*'})
            elif 'overpass' in u and mode=='slow' and not over:held.append(r)
            else:r.abort()
        c.route('**/*',rt);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8153/');g.wait_for_timeout(300);return g
    def save(g):g.click('#checks fieldset.cur .seg label >> nth=0');g.click('#save');g.wait_for_timeout(500);return g.evaluate("JSON.parse(localStorage['kioskreach-v1']||'[]')")
    opts=lambda g:g.locator('#nearsel option').all_inner_texts()[1:]
    for dark in('light','dark'):
        g=new('down',dark=dark);g.click('#st3');g.click('#nearme');g.wait_for_selector('#near:not([hidden])',timeout=5000);o=opts(g);ok('lookup down: shipped stores, nearest first',[x[:2] for x in o]==['甲店','乙店'],o)
        g.wait_for_timeout(300);g.screenshot(path='/tmp/b_list_%s.png'%dark)
    ok('place kept',g.inner_text('#pos').startswith('24.14980'));g.select_option('#nearsel','n1');r=save(g);ok('report saved on the right store',len(r)==1 and r[0]['pid']=='n1' and r[0]['name']=='甲店',r)
    for dark in('light','dark'):
        g=new('down',False,dark=dark);g.click('#st3');g.click('#nearme');g.wait_for_function("document.activeElement.id==='name'",timeout=5000);g.wait_for_timeout(300);ok('no list at all: asks for the name',g.inner_text('#toast')=='位置選好了，請打店名。' and not g.is_visible('#near'),g.inner_text('#toast'));g.screenshot(path='/tmp/b_name_%s.png'%dark)
    g.fill('#name','巷口店');r=save(g);ok('typed store is saved where you are',len(r)==1 and r[0]['name']=='巷口店' and abs(r[0]['lat']-24.1498)<1e-6,r)
    g=new('down',False);g.click('#st3');g.fill('#name','巷口店');g.click('#nearme');g.wait_for_function("document.querySelector('#pos').textContent[0]==='2'");g.wait_for_timeout(400);ok('a typed name stays',g.input_value('#name')=='巷口店' and '答案還在' in g.inner_text('#toast'),g.inner_text('#toast'))
    g=new('slow');g.click('#st3');t=time.time();g.click('#nearme');g.wait_for_selector('#near:not([hidden])',timeout=12000);t=time.time()-t;ok('slow lookup: waits 6 seconds at most',5<t<8,round(t,1));over.append(1);[r.abort() for r in held];g.wait_for_timeout(300)
    g=new('live');g.click('#st3');g.click('#nearme');g.wait_for_selector('#near:not([hidden])',timeout=5000);ok('working lookup still adds stores',any(x.startswith('小店') for x in opts(g)),opts(g))
    g=new('down');g.click('#st1');g.click('#me');g.wait_for_timeout(1500);ok('my location names the known stores',g.inner_text('#toast').startswith('找到 2 家店'),g.inner_text('#toast'))
    g=new('down',False);g.click('#st1');g.click('#me');g.wait_for_timeout(1500);ok('nothing known: says so',g.inner_text('#toast').startswith('連線失敗'),g.inner_text('#toast'))
    ok('no errors',not er,er)
    g=new('down',False,'es-ES');g.click('#st3');g.click('#nearme');g.wait_for_timeout(800);ok('Spanish fits',g.evaluate("document.documentElement.scrollWidth<=innerWidth") and 'Escribe' in g.inner_text('#toast'),g.inner_text('#toast'))
s.kill()
