import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import json,subprocess,time
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8152','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
def ok(n,v,x=''):print('OK' if v else 'FAIL',n,x)
sh=[dict(pid='n1',name='S1',lat=24.1512,lng=120.6853,door='yes',b='m')]+[dict(pid='n%d'%i,name='T%d'%i,lat=24.149+i*1e-4,lng=120.686,door='yes') for i in range(3,16)]
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    def new(l='zh-TW',w=390,h=844,pref=None):
        c=b.new_context(viewport={'width':w,'height':h},locale=l,permissions=['geolocation'],geolocation={'latitude':24.1498,'longitude':120.685});c.route('**/*',lambda r:r.continue_() if 'localhost' in r.request.url and '/data/' not in r.request.url else r.abort())
        g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.add_init_script("if(!localStorage['kioskreach-shops'])localStorage.setItem('kioskreach-shops',JSON.stringify({t:Date.now(),l:%s}))"%json.dumps(sh));g.goto('http://localhost:8152/');g.click('#st1');g.click('#needs button >> nth=0');g.wait_for_selector('#pick h2');g.wait_for_timeout(600);return g
    fit="document.documentElement.scrollWidth<=innerWidth";off=lambda g:g.evaluate("document.body.classList.contains('navoff')")
    def down(g,n=10):
        for i in range(n):g.evaluate('scrollBy(0,50)');g.wait_for_timeout(30)
    g=new();top=lambda:g.evaluate("document.querySelector('#map').getBoundingClientRect().top");t0=top()
    g.click('#needt');ok('needs folded, still named',not g.is_visible('#needs') and '輪椅可用' in g.inner_text('#needt') and '更改' in g.inner_text('#needt'),g.inner_text('#needt'));ok('state for screen readers',g.get_attribute('#needt','aria-expanded')=='false')
    g.click('#pick .tog');x=g.inner_text('#pick');ok('suggestion folded, still named','S1' in x and '展開' in x,x);ok('focus stays',g.evaluate("!!document.activeElement.closest('#pick')"));ok('map moves up',top()<t0-300,(t0,top()))
    g.add_script_tag(path='node_modules/axe-core/axe.min.js');axe=lambda:g.evaluate("axe.run().then(r=>r.violations.map(v=>[v.id,v.nodes[0].html.slice(0,120)]))");v=axe();ok('axe folded',not v,v)
    g.click('#mapt');g.wait_for_timeout(400);r=g.evaluate("(()=>{const r=document.querySelector('#map').getBoundingClientRect();return [r.width,r.height]})()");ok('big map fills the screen',r[0]==390 and r[1]>690,r);ok('pins and name stay',g.locator('#map .shop').count()>0 and 'S1' in g.inner_text('#pick'));v=axe();ok('axe big map',not v,v);g.screenshot(path='/tmp/f1.png')
    g.keyboard.press('Escape');ok('Escape brings it back',g.is_visible('#sf'))
    g.click('#mapt');g.click('#pick .tog');g.wait_for_timeout(200);ok('opening the name leaves the big map',g.is_visible('#sf') and g.is_visible('#pick h2'))
    g.click('#mapt');g.click('nav [data-v=card]');ok('other pages are normal',g.is_visible('header') and g.is_visible('#cards'));g.click('nav [data-v=map]')
    ok('short list first',g.locator('#osm li').count()==5 and '再看' in g.inner_text('#osmt'),g.inner_text('#osmt'))
    down(g,6);ok('menu steps aside with a handle and a word',off(g) and g.is_visible('#navp') and '選單' in g.inner_text('#toast'));g.wait_for_timeout(300);v=axe();ok('axe menu away',not v,v)
    g.evaluate('scrollTo(0,0)');g.wait_for_timeout(80);down(g,6);g.click('#navp');ok('handle brings the menu',not off(g));g.evaluate("document.querySelector('#osmt').click()");n=g.locator('#osm li').count();ok('whole list',n>10 and '收起' in g.inner_text('#osmt'),n)
    down(g,4);a=off(g);g.evaluate('scrollBy(0,-40)');g.wait_for_timeout(80);ok('scrolling up brings the menu',a and not off(g))
    down(g,4);g.evaluate("document.querySelector('nav button').focus()");ok('keyboard brings the menu',not off(g))
    g.click('nav [data-v=more]');g.check('#navfix');g.click('nav [data-v=map]');g.evaluate('scrollTo(0,0)');down(g);ok('always show is kept',not off(g))
    g.reload();g.wait_for_timeout(500);ok('needs start folded next time',not g.is_visible('#needs') and g.is_visible('#needt'))
    g.click('nav [data-v=card]');ok('forms away, named',not g.is_visible('#oi') and '餐點先打好' in g.inner_text('#f_ord summary'));g.click('#f_ord summary');ok('form opens',g.is_visible('#oi'))
    g=new();g.click('#needs button >> nth=3');down(g);ok('menu stays for slow pace',not off(g))
    g=new();g.click('nav [data-v=report]');g.evaluate('scrollTo(0,0)');down(g);ok('menu stays while filling in a report',not off(g))
    for l,w in (('es-ES',320),('en-US',360),('ja-JP',320),('en-US',1280)):
        g=new(l,w);a=g.evaluate(fit);g.click('#needt');g.click('#pick .tog');a=a and g.evaluate(fit);g.click('#mapt');g.wait_for_timeout(200);a=a and g.evaluate(fit) and g.evaluate("document.querySelector('#map').clientHeight>400") and (w>900 or g.evaluate("document.querySelector('.leaflet-control-attribution').getBoundingClientRect().bottom<=document.querySelector('nav').getBoundingClientRect().top+1"));g.screenshot(path='/tmp/f_%s%d.png'%(l,w));g.click('#mapt');g.click('nav [data-v=more]');ok('fits %s %d'%(l,w),a and g.evaluate(fit))
    ok('no errors',not er,er)
    for c in b.contexts:c.unroute_all(behavior='ignoreErrors') # a request still open at exit is not a failure
s.kill()
