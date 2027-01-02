import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import json,subprocess,time
import sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import plain
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8151','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
def ok(n,v,x=''):print('OK' if v else 'FAIL',n,x)
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    def new(l='zh-TW',w=390,h=844,sc='light',size=0,data=None):
        c=b.new_context(viewport={'width':w,'height':h},locale=l,color_scheme=sc,permissions=['geolocation'],geolocation={'latitude':24.1498,'longitude':120.685})
        def rt(r):
            u=r.request.url
            if data and u.endswith('index.json'):r.fulfill(json={'tiles':['4_24']})
            elif data and '/data/' in u:r.fulfill(json=data)
            elif 'localhost' in u and '/data/' not in u:r.continue_()
            else:r.abort()
        c.route('**/*',rt);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)))
        g.add_init_script("speechSynthesis.speak=u=>{window.spoken=[u.text,u.lang]};speechSynthesis.getVoices=()=>[]");g.goto('http://localhost:8151/');g.evaluate("z=>{if(z)document.documentElement.dataset.size=z}",size);g.wait_for_timeout(300);return g
    fits="(()=>{const d=document.querySelector('#cdlg'),b=document.querySelector('#big');return d.scrollHeight<=d.clientHeight+1&&b.scrollWidth<=b.clientWidth+1})()"
    px=lambda g:float(g.evaluate("getComputedStyle(document.querySelector('#big')).fontSize")[:-2])
    g=new();g.click('#st2');g.select_option('#cl','ja');g.click('.say >> nth=1');g.wait_for_timeout(600)
    ok('large and fits',px(g)>=40 and g.evaluate(fits),px(g));ok('staff buttons in the staff language','お手伝い' in g.inner_text('#rep'));g.screenshot(path='/tmp/r1.png')
    g.add_script_tag(path='node_modules/axe-core/axe.min.js');axe=lambda:g.evaluate("axe.run('#cdlg').then(r=>r.violations.map(v=>[v.id,v.nodes[0].html.slice(0,100)]))");v=axe();ok('axe card',not v,v)
    g.click('.rps button >> nth=1');ok('answer in my language',g.inner_text('#big')=='請稍等一下。' and g.inner_text('#bigh')=='店員回覆');ok('focus kept',g.evaluate("document.activeElement.closest('#rep')!==null"));g.click('#speak');ok('reads the answer',g.evaluate('spoken')==['請稍等一下。','zh-TW'],g.evaluate('spoken'));g.wait_for_timeout(300);g.screenshot(path='/tmp/r2.png');v=axe();ok('axe answer',not v,v)
    g.click('#rep button');ok('back to my words','画面' in g.inner_text('#big'));g.click('#speak');ok('reads my words in the staff language',g.evaluate('spoken[1]')=='ja-JP',g.evaluate('spoken'));g.click('#cdlg [data-close]')
    g.click('.say >> nth=0');ok('starts with my words again',g.locator('.rps').count()==1);g.click('#cdlg [data-close]')
    g.fill('#oi','\n'.join('很長的餐點名稱加起司不要洋蔥 %d'%i for i in range(12)));g.click('#ordf button');g.wait_for_timeout(200);ok('long order readable',px(g)>=24 and g.evaluate("document.querySelector('#big').scrollWidth<=document.querySelector('#big').clientWidth+1"),px(g))
    for i,(l,w,h,z) in enumerate((('es-ES',320,568,0),('en-US',844,390,0),('ko-KR',360,740,2),('en-US',1280,800,0))):
        g=new(l,w,h,'dark',z);g.click('#st2');g.click('.say >> nth=0');g.wait_for_timeout(600);ok('fits %s %d'%(l,w),g.evaluate(fits),px(g));g.screenshot(path='/tmp/q%d.png'%i)
    far=[['n1','近的不行',24.1505,120.685,'n','m'],['n2','遠的可以',24.18,120.685,'y','m'],['n3','更遠',24.4,120.685,'y','m']]
    g=new(data=far);g.click('#st1');g.evaluate("map=0");g.click('#needs button >> nth=0');g.wait_for_function("/遠|3\\.\\d km/.test(document.querySelector('#pick').textContent)",timeout=6000);x=g.inner_text('#pick');ok('nearest further store',' km' in x and '3.4 km' in x and '碰不到螢幕' in x,x);g.wait_for_timeout(400);g.screenshot(path='/tmp/r3.png')
    g.click('#pick .pri');g.wait_for_timeout(700);ok('takes me there',g.locator('#pick h2').count()==1 and g.inner_text('#pick h2')=='遠的可以',g.inner_text('#pick'))
    ok('no errors',not er,er)
s.kill()
