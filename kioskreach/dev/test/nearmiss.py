# A finger or pointer that lands just beside a pin must open that store, not an empty report for an unnamed place.
# Chromium itself forgives about 8 px for touch and nothing for a mouse or head pointer, so both are tested beyond that.
import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time,json
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8175','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
def ok(n,v,x=''):print('OK' if v else 'FAIL',n,x)
now=int(time.time()*1000);C=dict(low='yes',space='yes',pay='yes',voice='unk',keys='unk',big='unk',time='unk',staff='unk')
R=[dict(id='other001_n3',pid='n3',name='回報過的店',lat=24.1510,lng=120.685,c=C,ts=now-864e5*30,h=None)]
shops=[['n1','沒資料的店',24.1500,120.6843,'y',''],['n2','有資料的店',24.1500,120.6850,'y','m'],['n4','隔壁店',24.1500,120.6854,'y','m']]+[['n%d'%(50+i),'擠%d'%i,24.1550+i*1e-5,120.685,'y',''] for i in range(4)]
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
    def page(sch='light',la=24.1503,z=17):
        c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',color_scheme=sch,has_touch=True,is_mobile=True);c.route('**/*',rt)
        d={'kioskreach-v1':R,'kioskreach-pref':{'seen':True,'needs':[],'lang':'zh','navt':True},'kioskreach-view':[la,120.685,z]}
        c.add_init_script("if(!localStorage['kioskreach-v1']){const s=%s;for(const k in s)localStorage[k]=JSON.stringify(s[k])}"%json.dumps(d))
        g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8175/');g.wait_for_selector('#map .shop,#map .clus');g.wait_for_timeout(700);return g
    def end(g):g.context.unroute_all(behavior='ignoreErrors');g.context.close()
    def tap(g,sel,dx,dy,mouse=False):
        g.evaluate("document.getElementById('map').scrollIntoView({block:'start'})");g.wait_for_timeout(150);r=g.locator(sel).first.bounding_box();(g.mouse.click if mouse else g.touchscreen.tap)(r['x']+r['width']/2+dx,r['y']+r['height']/2+dy);g.wait_for_timeout(450)
    title=lambda g:g.inner_text('#dbody h2') if g.is_visible('#dlg') else None
    form=lambda g:g.input_value('#name') if g.is_visible('#form') else None
    pin=lambda n:'#map [title="%s"]'%n
    for sch in('light','dark'):
        g=page(sch);tap(g,pin('有資料的店'),-4,28);ok('beside a store pin opens the store',title(g)=='有資料的店',(title(g),form(g)));g.screenshot(path='/tmp/nm_%s.png'%sch);end(g)
    g=page();tap(g,pin('有資料的店'),0,20,True);ok('also with a mouse or head pointer',title(g)=='有資料的店',(title(g),form(g)));end(g)
    g=page();tap(g,pin('回報過的店'),0,-30);ok('beside a reported pin opens its sheet',title(g)=='回報過的店',(title(g),form(g)));end(g)
    g=page();tap(g,pin('沒資料的店'),0,28);ok('beside a store nobody knows: its own report',form(g)=='沒資料的店',form(g));end(g)
    g=page();x=[g.locator(pin(n)).bounding_box()['x'] for n in('有資料的店','隔壁店')];ok('the two pins are close together',28<x[1]-x[0]<48,x);tap(g,pin('隔壁店'),-14,25);ok('between two pins the nearer one wins',title(g)=='隔壁店',title(g));end(g)
    g=page(la=24.155,z=14);z=lambda:g.evaluate("JSON.parse(localStorage['kioskreach-view'])[2]");tap(g,'#map .clus',0,-32);ok('beside a number zooms in',z()>14 and g.is_visible('#map'),z() );end(g)
    g=page();tap(g,pin('沒資料的店'),0,60);ok('an empty spot still starts a report there',form(g)=='' and '24.1' in g.inner_text('#pos'),form(g));end(g)
    # Placing a store typed by hand next to a listed one (a food court) must stay exact.
    g=page();g.click('nav [data-v=report]');g.fill('#name','手打店');g.click('nav [data-v=map]');tap(g,pin('沒資料的店'),0,28);ok('a report under way is placed exactly',form(g)=='手打店' and '24.15000' not in g.inner_text('#pos'),(form(g),g.inner_text('#pos')));end(g)
    ok('no errors',not er,er)
s.kill()
