import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8147','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
N=lambda i,la,n,**t:{"type":"node","id":i,"lat":la,"lon":120.685,"tags":dict(name=n,**t)}
M={"brand:wikidata":"Q38076"}
def ok(n,v,x=''):print('OK' if v else 'FAIL',n,x)
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    def new(loc='zh-TW',w=390,sch='light'):
        c=b.new_context(viewport={'width':w,'height':844},locale=loc,color_scheme=sch,permissions=['geolocation'],geolocation={'latitude':24.15,'longitude':120.685})
        def rt(r):
            u=r.request.url
            if '/data/' in u:r.fulfill(status=404)
            elif 'localhost' in u:r.continue_()
            elif 'overpass' in u:r.fulfill(json={"elements":[N(1,24.1501,"近店",wheelchair="no"),N(2,24.1505,"中店",wheelchair="yes"),N(3,24.1508,"遠店",wheelchair="yes")]},headers={'access-control-allow-origin':'*'})
            else:r.abort()
        c.route('**/*',rt);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8147/');g.wait_for_timeout(400);return g
    g=new();ok('start shown',g.is_visible('#start'));ok('no suggestion before a need',not g.is_visible('#pick'))
    g.add_script_tag(path='node_modules/axe-core/axe.min.js');axe=lambda:g.evaluate("axe.run().then(r=>r.violations.map(v=>[v.id,v.nodes[0].html.slice(0,100)]))")
    v=axe();ok('axe start',not v,v)
    g.click('#st1');ok('start closed',not g.is_visible('#start'));g.click('#needs button >> nth=0');g.wait_for_selector('#pick h2')
    g.wait_for_function("document.querySelector('#pick h2')&&document.querySelector('#pick h2').textContent==='中店'",timeout=8000);x=g.inner_text('#pick')
    ok('nearest with a usable door, marked unchecked','中店' in x and '還沒有人在現場確認' in x,x)
    ok('on first screen',g.evaluate("document.querySelector('#pick').getBoundingClientRect().bottom<innerHeight-60"))
    ok('directions',"24.1505" in g.get_attribute('#pick a','href'))
    g.wait_for_timeout(600);v=axe();ok('axe pick',not v,v);g.screenshot(path='/tmp/s1.png')
    g.click('#pick .acts button');ok('unknown brand: report button opens the form',g.is_visible('#v_report') and g.input_value('#name')=='中店');g.click('nav [data-v=map]');g.wait_for_timeout(300)
    g.click('#needs button >> nth=0');ok('gone without needs',not g.is_visible('#pick'))
    g.click('#needs button >> nth=1');g.wait_for_timeout(200);ok('nothing promised for blind use','溝通卡' in g.inner_text('#pick'),g.inner_text('#pick'));g.click('#pick .say');ok('the right sentence opens',g.is_visible('#cdlg') and '看不清楚' in g.inner_text('#big'));g.click('#cdlg [data-close]')
    g.wait_for_timeout(400) # closing a dialog goes back in the history first
    g.reload();g.wait_for_timeout(400);ok('start not repeated',not g.is_visible('#start'))
    g.click('nav [data-v=more]');g.click('#again');ok('start again',g.is_visible('#start'));g.click('#st2');ok('help tile',g.is_visible('#v_card'))
    g=new();g.click('#st3');ok('report tile',g.is_visible('#v_report'))
    g=new();g.evaluate("()=>{const o=(i,b)=>({pid:'n9'+i,name:'S'+i,lat:24.15+i*4e-4,lng:120.685,door:'yes',b});localStorage['kioskreach-shops']=JSON.stringify({t:Date.now(),l:[o(1),o(2,'m')]});localStorage['kioskreach-view']='[24.151,120.685,17]'}");g.reload();g.wait_for_timeout(500);g.click('#needs button >> nth=0');g.wait_for_timeout(200);x=g.inner_text('#pick');ok('known kiosk feature first','S2' in x and '查看' in x,x);g.click('#pick .acts button');ok('opens the store',g.is_visible('dialog[open]'))
    for i,(l,w) in enumerate((('es-ES',320),('en-US',320),('ja-JP',360),('ko-KR',360),('zh-TW',1280))):
        g=new(l,w,'dark' if i%2 else 'light');g.evaluate("document.documentElement.dataset.size='2'" if w==320 else "0");g.wait_for_timeout(100)
        ok('no sideways scroll '+l,g.evaluate("document.documentElement.scrollWidth<=innerWidth"));g.screenshot(path='/tmp/s_%d.png'%i)
        g.click('#st1');g.click('#needs button >> nth=0');g.wait_for_selector('#pick h2');g.wait_for_timeout(700);ok('pick fits '+l,g.evaluate("document.documentElement.scrollWidth<=innerWidth"));g.screenshot(path='/tmp/p_%d.png'%i)
    ok('no errors',not er,er)
s.kill()
