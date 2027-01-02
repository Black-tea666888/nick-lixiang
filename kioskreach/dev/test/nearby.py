import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8128','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
N=lambda i,la,n,w=None:{"type":"node","id":i,"lat":la,"lon":120.685,"tags":dict(name=n,**({"wheelchair":w} if w else {}))}
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',permissions=['geolocation'],geolocation={'latitude':24.15,'longitude':120.685})
    def rt(r):
        u=r.request.url
        if '/data/' in u:r.fulfill(status=404) # shipped stores: tiles.py
        elif 'localhost' in u:r.continue_()
        elif 'overpass' in u:r.fulfill(json={"elements":[N(1,24.1501,"近店","no"),N(2,24.1505,"中店"),N(3,24.1508,"遠店","yes"),N(4,24.1503,"怪","constructor")]},headers={'access-control-allow-origin':'*'})
        else:r.abort()
    c.route('**/*',rt);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8128/');names=lambda:g.locator('#osm strong').all_inner_texts()
    g.click('#me');g.wait_for_selector('#osm li');print('by distance',names());print(g.locator('#osm .sm').all_inner_texts())
    g.click('#needs button >> nth=0');print('wheel first',names());g.screenshot(path='/tmp/a.png',full_page=True)
    g.locator('#osm button').first.click();print('prefill',g.input_value('#name'));g.screenshot(path='/tmp/b.png',full_page=True)
    g.click('#k_low');g.check('input[name=c_low][value=yes]');g.click('#save');g.wait_for_selector('#dlg[open]');g.click('#dlg>[data-close]');print('moved',names(),g.locator('#list strong').all_inner_texts())
    g.add_script_tag(path='node_modules/axe-core/axe.min.js');print('axe',g.evaluate("axe.run().then(r=>r.violations.map(v=>[v.id,v.nodes[0].html.slice(0,100)]))"),er)
s.kill()
