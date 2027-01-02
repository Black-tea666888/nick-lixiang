import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8125','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
with sync_playwright() as p:
    b=p.chromium.launch()
    for old in(0,1):
        c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW');c.route('**/*',lambda r:r.continue_() if 'localhost' in r.request.url else r.abort())
        if old:c.add_init_script("delete HTMLElement.prototype.showPopover;delete HTMLElement.prototype.hidePopover")
        g=c.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8125/')
        g.click('nav [data-v=report]');g.click('#usemap');g.fill('#name','草稿店');g.click('#k_big');g.check('input[name=c_big][value=yes]');g.reload()
        print('draft kept',g.is_visible('#form'),g.input_value('#name'),g.is_checked('input[name=c_big][value=yes]'),'24' in g.inner_text('#pos'))
        g.click('#save');g.wait_for_timeout(200);print('saved, toast seen',g.is_visible('#toast'),g.inner_text('#toast'));g.reload();print('draft cleared',g.is_hidden('#form'),g.locator('#list .place').count(),er)
s.kill()
