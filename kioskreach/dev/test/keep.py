import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
# Answers typed before choosing a place must survive choosing it on the map.
import subprocess,time
import sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import plain
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8133','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
OV={"elements":[{"type":"node","id":11,"lat":24.1502,"lon":120.6851,"tags":{"name":"甲漢堡","amenity":"fast_food"}},{"type":"node","id":12,"lat":24.1496,"lon":120.6846,"tags":{"name":"乙咖啡","amenity":"cafe"}}]}
ck=lambda n,v:print('OK' if v else 'FAIL',n)
def rt(r):
    u=r.request.url
    if '/data/' in u:return r.fulfill(status=404) # shipped stores: tiles.py
    elif 'localhost' in u:return r.continue_()
    if 'overpass' in u:return r.fulfill(json=OV,headers={'access-control-allow-origin':'*'})
    r.abort()
try:
  with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    def page(**k):
        c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',permissions=['geolocation'],geolocation={'latitude':24.15,'longitude':120.685},**k);c.route('**/*',rt);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8133/');g.wait_for_timeout(300);return g
    A=lambda g,k:g.locator(f'input[name=c_{k}]:checked').get_attribute('value')
    tab=lambda g,v:g.click(f'nav [data-v={v}]')
    shop=lambda g,n:g.locator('#osm .place',has_text=n).click()
    tap=lambda g,x=200,y=150:g.click('#map',position={'x':x,'y':y})
    g=page();tab(g,'report');g.click('#k_low');g.check('input[name=c_low][value=no]');g.click('#k_staff');g.check('input[name=c_staff][value=yes]');tab(g,'map');tap(g)
    ck('map tap keeps answers',A(g,'low')=='no' and A(g,'staff')=='yes');ck('map tap sets place','24.' in g.inner_text('#pos'))
    g.wait_for_timeout(100);ck('told',g.inner_text('#toast')=='位置選好了，答案還在。');g.screenshot(path='/tmp/k1.png')
    g.fill('#name','手寫店');a=g.inner_text('#pos');tab(g,'map');tap(g,205,150);ck('nudging keeps name and answers',A(g,'low')=='no' and g.input_value('#name')=='手寫店' and g.inner_text('#pos')!=a)
    g.click('#save');g.wait_for_selector('#dlg[open]');r=g.evaluate("JSON.parse(localStorage.getItem('kioskreach-v1'))");ck('saved once with answers',len(r)==1 and r[0]['c']['low']=='no' and r[0]['name']=='手寫店')
    g=page(color_scheme='dark');tab(g,'report');g.click('#k_big');g.check('input[name=c_big][value=yes]');tab(g,'map');g.click('#me');g.wait_for_selector('#osm .place');shop(g,'甲漢堡')
    ck('store tap keeps answers',A(g,'big')=='yes' and g.input_value('#name')=='甲漢堡')
    g.evaluate("location.reload()");g.wait_for_timeout(600);ck('chosen place survives reload','24.15020' in g.inner_text('#pos') and A(g,'big')=='yes')
    tab(g,'map');g.click('#me');g.wait_for_selector('#osm .place');shop(g,'乙咖啡')
    ck('another store starts clean',A(g,'big')=='unk' and g.input_value('#name')=='乙咖啡')
    g.wait_for_timeout(100);g.screenshot(path='/tmp/k2.png');g.click('#toast button',timeout=3000);ck('undo brings it back',A(g,'big')=='yes' and g.input_value('#name')=='甲漢堡' and '24.15020' in g.inner_text('#pos'))
    g=page();tap(g);g.wait_for_timeout(100);ck('no message when nothing was typed',not g.locator('#toast').is_visible())
    ck('no page errors '+str(er),not er)
finally:s.kill()
