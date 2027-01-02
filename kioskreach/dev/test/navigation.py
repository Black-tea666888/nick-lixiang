import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time
import sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import plain
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8129','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',has_touch=True);c.route('**/*',lambda r:r.continue_() if 'localhost' in r.request.url else r.abort())
    g=c.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)));g.goto('about:blank');g.goto('http://localhost:8129/');g.screenshot(path='/tmp/u1.png')
    V=lambda:g.locator('nav [aria-current]').get_attribute('data-v');D=lambda:g.locator('dialog[open]').evaluate_all('a=>a.map(d=>d.id)');B=lambda:(g.evaluate('history.back()'),g.wait_for_timeout(250))
    g.click('#map',position={'x':200,'y':150});g.fill('#name','返回測試店');g.click('#k_low');g.check('input[name=c_low][value=no]');g.screenshot(path='/tmp/u2.png');g.click('#save');g.wait_for_selector('#dlg[open]');g.wait_for_timeout(300);g.screenshot(path='/tmp/u3.png')
    B();print('back closes sheet',D(),V())
    g.locator('#list .place').click();g.locator('#dlg .more summary').click();g.get_by_role('button',name='寫改善建議給店家').click();print('nested',D());B();print('back one',D());B();print('back two',D(),V())
    g.locator('#list .place').click();g.click('#dlg>[data-close]');g.wait_for_timeout(250);print('close',D(),g.evaluate('history.state'))
    g.locator('#list .place').click();g.wait_for_timeout(250);g.mouse.click(200,20);g.wait_for_timeout(250);print('tap outside',D())
    g.locator('#list .place').click();g.get_by_role('button',name='回報這家店').click();g.wait_for_timeout(250);print('to report',V(),D());B();print('back to',V(),D())
    g.click('nav [data-v=card]');g.click('#cards button >> nth=0');B();print('card back',D(),V());B();print(V())
    g.locator('#list .place').click();g.locator('#dlg .more summary').click();g.click('#dlg .dan');g.wait_for_timeout(200);n=g.locator('#list .place').count();g.screenshot(path='/tmp/u4.png');g.click('#toast button');g.wait_for_timeout(200);print('undo',n,g.locator('#list .place').count(),er)
s.kill()
