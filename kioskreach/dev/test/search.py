import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time
import sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import plain
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8130','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',color_scheme='dark');er=[]
    def rt(r):
        u=r.request.url
        if '/data/' in u:r.fulfill(status=404) # shipped stores: tiles.py
        elif 'localhost' in u:r.continue_()
        elif 'nominatim' in u:r.fulfill(json=[{"lat":"24.1","lon":"120.6","name":"麥當勞","display_name":"麥當勞, 一中街, 北區, 臺中市"},{"lat":"25.0","lon":"121.5","name":"麥當勞","display_name":"麥當勞, 館前路, 臺北市"}],headers={'access-control-allow-origin':'*'})
        else:r.abort()
    c.route('**/*',rt);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8130/')
    print('auto dark',g.evaluate("document.documentElement.className"));g.fill('#q','麥當勞');g.click('#go');g.wait_for_selector('#res li');print(g.locator('#res button').all_inner_texts());g.screenshot(path='/tmp/u1.png')
    g.click('#res button >> nth=1');g.wait_for_timeout(300);print('moved',g.evaluate("JSON.parse(localStorage['kioskreach-view'])"),g.is_hidden('#res'))
    c.set_offline(True);g.wait_for_timeout(100);print('offline note',g.is_visible('#off'));g.click('nav [data-v=report]');g.screenshot(path='/tmp/u2.png');c.set_offline(False);g.wait_for_timeout(100);print('gone',g.is_hidden('#off'))
    g.click('nav [data-v=more]');g.select_option('#theme','light');print(repr(g.evaluate("document.documentElement.className")));g.reload();print('kept',g.evaluate("document.documentElement.className"),er);g.screenshot(path='/tmp/u3.png')
s.kill()
