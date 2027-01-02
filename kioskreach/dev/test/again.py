# Reporting a store a second time, from the nearby list or by typing its name, must not wipe the answers given before.
import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time,json
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8174','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
def ok(n,v,x=''):print('OK' if v else 'FAIL',n,x)
now=int(time.time()*1000);K=['low','space','pay','voice','keys','big','time','staff'];D='dtester0001'
OLD=dict(low='yes',space='yes',pay='no',voice='no',keys='unk',big='yes',time='unk',staff='yes')
R=[dict(id=D+'_'+pid,pid=pid,name=n,lat=la,lng=120.685,c=OLD,ts=now-864e5*30,h=110) for pid,n,la in(('n1','老店',24.1500),('m241520_1206850','手打店',24.1520))]
shops=[['n1','老店',24.1500,120.685,'y',''],['n2','新店',24.1501,120.685,'y','']]
def rt(r):
    try:
        u=r.request.url
        if u.endswith('/data/index.json'):r.fulfill(json={'tiles':['4_24']})
        elif u.endswith('/data/4_24.json'):r.fulfill(json=shops)
        elif 'localhost' in u:r.continue_()
        else:r.abort()
    except Exception:pass
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    def page(sch='light',lang='zh',size=0,la=24.15):
        c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',color_scheme=sch,geolocation={'latitude':la,'longitude':120.685},permissions=['geolocation']);c.route('**/*',rt)
        d={'kioskreach-v1':R,'kioskreach-pref':{'seen':True,'needs':[],'lang':lang,'size':size,'did':D},'kioskreach-view':[la,120.685,17]}
        c.add_init_script("if(!localStorage['kioskreach-v1']){const s=%s;for(const k in s)localStorage[k]=JSON.stringify(s[k])}"%json.dumps(d))
        g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8174/');g.wait_for_timeout(700);g.click('nav [data-v=report]');return g
    def end(g):g.context.unroute_all(behavior='ignoreErrors');g.context.close()
    def pick(g,pid):
        if not g.is_visible('#nearsel'):g.click('#nearme');g.wait_for_selector('#near:not([hidden])',timeout=9000)
        g.select_option('#nearsel',pid);g.wait_for_timeout(120)
    def ans(g,k,v):g.click('#k_'+k);g.check('input[name=c_%s][value=%s]'%(k,v))
    def save(g):g.click('#save');g.wait_for_selector('#dlg[open]')
    got=lambda g,pid:g.evaluate("i=>JSON.parse(localStorage['kioskreach-v1']).filter(r=>r.pid===i)",pid)
    toast=lambda g:g.inner_text('#toast') if g.is_visible('#toast') else ''
    for sch in('light','dark'):
        g=page(sch);pick(g,'n1');x=toast(g);ok('says the earlier answers stay','回報過' in x and '保留' in x,x);g.screenshot(path='/tmp/ag_pick_%s.png'%sch)
        g.add_script_tag(path='node_modules/axe-core/axe.min.js');v=g.evaluate("axe.run().then(r=>r.violations.map(v=>[v.id,v.nodes[0].html.slice(0,100)]))");ok('axe',not v,v)
        ans(g,'pay','yes');save(g);r=got(g,'n1');ok('new answer in, old answers kept',len(r)==1 and r[0]['c']==dict(OLD,pay='yes') and r[0]['h']==110 and r[0]['ts']>now-6e4,r);g.screenshot(path='/tmp/ag_sheet_%s.png'%sch);end(g)
    g=page();pick(g,'n1');ans(g,'low','no');save(g);r=got(g,'n1');ok('an old height never contradicts a new answer',r[0]['c']['low']=='no' and r[0]['h'] is None,r);end(g)
    g=page();pick(g,'n1');g.wait_for_timeout(50);pick(g,'n2');ans(g,'pay','yes');save(g);r=got(g,'n2');ok('nothing leaks into another store',r[0]['c']==dict({k:'unk' for k in K},pay='yes') and r[0]['h'] is None and got(g,'n1')[0]['c']==OLD,r);end(g)
    g=page(la=24.152);g.click('#usemap');g.fill('#name','手打店');ans(g,'voice','yes');save(g);r=got(g,'m241520_1206850');ok('same store typed again keeps old answers',len(r)==1 and r[0]['c']==dict(OLD,voice='yes'),r);end(g)
    # On "Update" the old answers are on screen, so "not sure" is a real choice, also after the page was dropped and came back.
    for reload in(False,True):
        g=page();g.click('nav [data-v=map]');g.evaluate("document.querySelector('#list [data-p=n1]').click()");g.click('#dbody .acts .pri');ans(g,'big','unk')
        if reload:g.reload();g.wait_for_timeout(700)
        save(g);r=got(g,'n1');ok('update can still take an answer back%s'%(' after reload' if reload else ''),r[0]['c']==dict(OLD,big='unk'),r);end(g)
    for l in('en','ja','ko','es'):
        g=page(lang=l,size=2);pick(g,'n1');x=toast(g);ok('translated '+l,len(x)>10 and '回報過' not in x and x!='had',x);ok('fits '+l,g.evaluate("(()=>{const r=document.getElementById('toast').getBoundingClientRect();return r.left>=0&&r.right<=390&&document.documentElement.scrollWidth<=390})()"));end(g)
    ok('no errors',not er,er)
s.kill()
