import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time,re
import sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import plain
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8126','-d','..'],stdout=-3,stderr=-3);time.sleep(1);U='http://localhost:8126/'
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    def user(fail=1):
        c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',permissions=['geolocation','clipboard-read','clipboard-write'],geolocation={'latitude':24.15,'longitude':120.685})
        H={'access-control-allow-origin':'*'}
        def rt(r):
            u=r.request.url
            if '/data/' in u:r.fulfill(status=404) # shipped stores: tiles.py
            elif 'localhost' in u:r.continue_()
            elif 'private.coffee' in u:r.fulfill(json={"elements":[{"type":"node","id":5,"lat":24.1503,"lon":120.6852,"tags":{"name":"備援店"}}]},headers=H)
            elif 'photon' in u:r.fulfill(json={"features":[{"geometry":{"coordinates":[139.77,35.68]}}]},headers=H)
            else:r.abort()
        c.route('**/*',rt);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.add_init_script("delete Navigator.prototype.share");g.goto(U);return g
    g=user();g.click('#me');g.wait_for_timeout(300);g.click('#load');g.wait_for_timeout(500);print('overpass fallback',g.locator('.shop').count()==1)
    g.locator('.shop').click();g.click('#k_big');g.check('input[name=c_big][value=yes]');g.click('#k_low');g.check('input[name=c_low][value=no]');g.click('#save');g.wait_for_selector('#dlg[open]')
    g.get_by_role('button',name='分享').click();g.wait_for_timeout(300);tx=g.evaluate('navigator.clipboard.readText()');url=tx.split('\n')[-1];print(tx[:80].replace('\n',' / '),len(url))
    g.click('#dlg>[data-close]');print('distance',g.inner_text('#list .sm'))
    g.click('#needs button >> nth=0');g.check('#only');print('only: hidden',g.locator('#list .place').count()==0,g.inner_text('.empty p'));g.click('#needs button >> nth=0')
    g.fill('#q','x');g.click('#go');g.wait_for_timeout(500);print('photon fallback',g.evaluate("JSON.parse(localStorage['kioskreach-view'])[0]")==35.68)
    g.click('nav [data-v=card]');g.fill('#own','我對花生過敏');g.click('#ownf button');print('own',g.inner_text('#big'));g.click('#cdlg [data-close]');g.screenshot(path='/tmp/c.png',full_page=True)
    f=user();f.goto(url);f.wait_for_selector('#dlg[open]');print('friend sees',f.inner_text('#dbody h2'),'| can delete:',f.locator('#dlg .dan').count(),'| hash cleared',('#' not in f.url))
    f.goto(U+'#s='+'A'*40);f.wait_for_timeout(300);print('bad link',f.inner_text('#toast'))
    g.goto(url);g.wait_for_timeout(300);print('own not duplicated',g.evaluate("JSON.parse(localStorage['kioskreach-v1']).length"));print(er)
s.kill()
