# A reachable kiosk is no use when the wheelchair cannot get in: public entrance data must hold back "Works" and the suggestion.
import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time,json
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8172','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
def ok(n,v,x=''):print('OK' if v else 'FAIL',n,x)
now=int(time.time()*1000);K=['low','space','pay','voice','keys','big','time','staff'];U='http://localhost:8172/'
def rep(pid,n,la,yes,no=()):return dict(id='friend1_'+pid,pid=pid,name=n,lat=la,lng=120.685,c={k:'yes' if k in yes else 'no' if k in no else 'unk' for k in K},ts=now-1000,h=None)
W=['low','space','pay','big'];R=[rep('n1','階梯店',24.1502,W),rep('n2','平路店',24.1520,W),rep('n3','不明店',24.1525,W),rep('n4','壞店',24.1497,['space'],['low'])]
D={'n1':'no','n2':'yes','n4':'no'};shops=[dict(pid=r['pid'],name=r['name'],lat=r['lat'],lng=r['lng'],**({'door':D[r['pid']]} if r['pid'] in D else {})) for r in R]
def rt(r):
    try:
        if 'localhost' in r.request.url and '/data/' not in r.request.url:r.continue_()
        else:r.abort()
    except Exception:pass
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    def page(needs,lang='zh',sch='light',size=0,route=rt,withshops=True):
        c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',color_scheme=sch);c.route('**/*',route)
        d={'kioskreach-v1':R,'kioskreach-pref':{'seen':True,'needs':needs,'lang':lang,'size':size},'kioskreach-view':[24.151,120.685,16]}
        if withshops:d['kioskreach-shops']={'t':now,'l':shops}
        c.add_init_script("if(!localStorage['kioskreach-v1']){const s=%s;for(const k in s)localStorage[k]=JSON.stringify(s[k])}"%json.dumps(d))
        g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.goto(U);g.wait_for_timeout(700);return g
    def end(g):g.context.unroute_all(behavior='ignoreErrors');g.context.close()
    row=lambda g,i:g.inner_text('#list [data-p=%s] .st'%i)
    for sch in('light','dark'):
        g=page(['wheel'],sch=sch);seen=[g.inner_text('#pick h2')]
        while g.locator('#pknext').count() and len(seen)<6:
            g.click('#pknext');n=g.inner_text('#pick h2')
            if n in seen:break
            seen.append(n)
        ok('only stores one can enter are suggested',sorted(seen)==['不明店','平路店'],seen)
        ok('list says why',row(g,'n1')=='門口輪椅可能進不去',row(g,'n1'));ok('others still work',row(g,'n2')==row(g,'n3')=='適合');ok('a kiosk that does not work stays so',row(g,'n4')=='不適合')
        o=g.evaluate("[...document.querySelectorAll('#list .place')].map(x=>x.dataset.p)");ok('below the ones that work',o.index('n1')==2,o)
        g.locator('#list').scroll_into_view_if_needed();g.screenshot(path='/tmp/en_list_%s.png'%sch)
        g.evaluate("document.querySelector('#list [data-p=n1]').click()");g.wait_for_timeout(700);x=g.inner_text('#dbody')
        ok('sheet warns with its source','門口輪椅可能進不去' in x and '出發前先問店家' in x and '適合' not in x,x);g.screenshot(path='/tmp/en_sheet_%s.png'%sch)
        g.add_script_tag(path='node_modules/axe-core/axe.min.js');v=g.evaluate("axe.run().then(r=>r.violations.map(v=>[v.id,v.nodes[0].html.slice(0,100)]))");ok('axe',not v,v)
        g.click('#dlg>[data-close]');g.wait_for_timeout(400);g.check('#only');g.wait_for_timeout(200);ok('filter leaves it out',g.locator('#list [data-p=n1]').count()==0 and g.locator('#list .place').count()==2);end(g)
    g=page(['lowv']);ok('other needs are not affected',row(g,'n1')=='適合',row(g,'n1'));end(g)
    for l in('en','ja','ko','es'):
        g=page(['wheel'],lang=l,size=2);g.evaluate("document.querySelector('#list [data-p=n1]').click()");g.wait_for_timeout(300);x=g.inner_text('#vb')
        ok('translated '+l,'OpenStreetMap' in x and '門口輪椅' not in x and 'f_door' not in x,x);ok('fits '+l,g.evaluate("document.documentElement.scrollWidth<=390&&document.getElementById('dlg').scrollWidth<=document.getElementById('dlg').clientWidth"));end(g)
    # Entrance data that arrives while the sheet is already open must still reach the reader.
    held=[]
    def late(r):
        try:
            u=r.request.url
            if u.endswith('/data/index.json'):r.fulfill(json={'tiles':['4_24']})
            elif u.endswith('/data/4_24.json'):held.append(r)
            else:rt(r)
        except Exception:pass
    g=page(['wheel'],route=late,withshops=False);g.evaluate("document.querySelector('#list [data-p=n1]').click()");a=g.inner_text('#vb');ok('list is still on its way',len(held)==1,len(held));[r.fulfill(json=[['n1','階梯店',24.1502,120.685,'n','']]) for r in held];g.wait_for_timeout(600);z=g.inner_text('#vb')
    ok('late entrance data updates the open sheet','適合' in a and '進不去' in z,[a,z]);end(g);ok('no errors',not er,er)
s.kill()
