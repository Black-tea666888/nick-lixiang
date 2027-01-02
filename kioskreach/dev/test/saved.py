import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time
import sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import plain
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8127','-d','..'],stdout=-3,stderr=-3);time.sleep(1);U='http://localhost:8127/'
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    def user():
        c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',permissions=['clipboard-read','clipboard-write']);c.route('**/*',lambda r:r.continue_() if 'localhost' in r.request.url else r.abort())
        g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.add_init_script("delete Navigator.prototype.share");g.goto(U);return g
    g=user()
    for i,n in enumerate(['甲店','乙店']):
        g.click('#map',position={'x':100+i*120,'y':150});g.fill('#name',n);g.click('#k_low');g.check('input[name=c_low][value=%s]'%['no','yes'][i]);g.click('#save');g.wait_for_selector('#dlg[open]')
        if i==0:g.get_by_role('button',name='收藏').click()
        g.click('#dlg>[data-close]')
    g.wait_for_timeout(300);g.reload();print('fav first, kept',g.locator('#list strong').first.inner_text())
    g.click('nav [data-v=more]');g.click('#shareall');g.wait_for_timeout(300);u=g.evaluate('navigator.clipboard.readText()').split('\n')[-1]
    f=user();f.goto(u);f.wait_for_selector('#dlg[open]');print('friend got',f.evaluate("JSON.parse(localStorage['kioskreach-v1']).length"),er)
s.kill()
