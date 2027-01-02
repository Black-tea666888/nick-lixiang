import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8132','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
R=lambda n,v:print('OK ' if v else 'FAIL',n)
N=lambda i,la,n,b=None:{"type":"node","id":i,"lat":la,"lon":120.685,"tags":dict(name=n,**({"brand:wikidata":b} if b else {}))}
calls=[]
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW')
    def rt(r):
        u=r.request.url
        if '/data/' in u:r.fulfill(status=404) # the shipped list has its own test, tiles.py
        elif 'localhost' in u:r.continue_()
        elif 'overpass' in u:calls.append(1);r.fulfill(json={"elements":[N(1,24.1501,"小吃店"),N(2,24.1505,"麥當勞","Q38076"),N(3,24.1502,"KFC","Q524757")]},headers={'access-control-allow-origin':'*'})
        else:r.abort()
    c.route('**/*',rt);g=c.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8132/')
    g.wait_for_selector('#osm li',timeout=8000);R('stores appear with no tap',g.locator('#osm li').count()==3);R('no fact claimed for KFC Taiwan',g.locator('#osm .bf').count()==1)
    g.click('#needs button >> nth=0');R('published low mode first',g.locator('#osm strong').first.inner_text()=='麥當勞');g.wait_for_timeout(100);g.screenshot(path='/tmp/b1.png',full_page=True);R('no empty block above stores',g.is_hidden('#list'))
    g.locator('#osm button').first.click();g.wait_for_timeout(300);x=g.inner_text('#dbody');R('tip, scope and source','友善模式' in x and '不是這家店的實測' in x and g.locator('.brand a').get_attribute('href').startswith('https://news.mcdonalds.com.tw'))
    R('not shown as a verdict',g.locator('#dbody .verdict').count()==0);g.screenshot(path='/tmp/b2.png')
    g.locator('#dbody .pri').click();R('leads to report',g.input_value('#name')=='麥當勞');g.click('#k_low');g.check('input[name=c_low][value=no]');g.click('#save');g.wait_for_selector('#dbody .verdict');R('brand box stays, report decides','不適合' in g.inner_text('.verdict') and g.locator('.brand').count()==1)
    n=len(calls);g.click('#dlg>[data-close]');g.wait_for_timeout(300);g.reload();R('saved stores show at once',g.locator('#osm li').count()==2)
    R('no errors',not er)
s.kill()
