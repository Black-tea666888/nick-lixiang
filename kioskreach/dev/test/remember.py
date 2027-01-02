import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
# The help card remembers the staff language and the person's own sentence.
import json,subprocess,time
import sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import plain
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8152','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
def ok(n,v,x=''):print('OK' if v else 'FAIL',n,x)
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    def new(sc='light',init=None):
        c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',color_scheme=sc)
        def rt(r):
            u=r.request.url
            if u.endswith('index.json'):r.fulfill(json={'tiles':['4_24']})
            elif '/data/' in u:r.fulfill(json=[['n1','不行的店',24.1505,120.685,'n','m']])
            elif 'localhost' in u:r.continue_()
            else:r.abort()
        c.route('**/*',rt);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)))
        if init:g.goto('http://localhost:8152/icon.svg');g.evaluate("o=>Object.keys(o).forEach(k=>localStorage.setItem(k,JSON.stringify(o[k])))",init)
        g.goto('http://localhost:8152/');g.wait_for_timeout(300);return g
    def card(g):g.reload();g.wait_for_timeout(300);g.click('nav [data-v=card]')
    for sc in('light','dark'):
        g=new(sc);g.click('#st2');ok('starts in my language',g.input_value('#cl')=='zh');g.select_option('#cl','ja');g.fill('#oi','漢堡 1');g.fill('#own','<b>アレルギーがあります</b>')
        card(g);ok('staff language kept',g.input_value('#cl')=='ja',g.input_value('#cl'));ok('own sentence kept as text',g.input_value('#own')=='<b>アレルギーがあります</b>');ok('order still kept',g.input_value('#oi')=='漢堡 1')
        ok('says it is kept',g.locator('#ownf .sm').count()==1 and g.inner_text('#ownf .sm')==g.inner_text('#ok'))
        g.locator('#ownf').scroll_into_view_if_needed();g.screenshot(path='/tmp/m1%s.png'%sc)
        g.add_script_tag(path='node_modules/axe-core/axe.min.js');v=g.evaluate("axe.run('#v_card').then(r=>r.violations.map(v=>[v.id,v.nodes[0].html.slice(0,100)]))");ok('axe',not v,v)
        g.click('nav [data-v=map]');g.click('#needs button >> nth=0');g.wait_for_selector('#pick .say');x=g.inner_text('#pick .say');ok('suggestion shows what staff will see','碰不到螢幕' in x and g.locator('#pick .say small[lang=ja-JP]').count()==1,x);g.locator('#pick').scroll_into_view_if_needed();g.wait_for_timeout(300);g.screenshot(path='/tmp/m2%s.png'%sc)
        g.click('#pick .say');ok('card opens in that language',g.inner_text('#big') in x);g.click('#cdlg [data-close]');g.wait_for_function('!(history.state&&history.state.dlg)')
        g.click('nav [data-v=card]');g.select_option('#cl','zh');g.fill('#own','');card(g);ok('back to my language',g.input_value('#cl')=='zh' and g.input_value('#own')=='')
        g.click('nav [data-v=more]');g.select_option('#lang','en');card(g);ok('follows the app language',g.input_value('#cl')=='en')
    g=new(init={'kioskreach-order':{'i':'舊餐點','oh':'o_in','op':''},'kioskreach-pref':{'lang':'zh','cl':'xx','seen':True}});g.click('nav [data-v=card]');ok('old and broken data',g.input_value('#oi')=='舊餐點' and g.input_value('#own')=='' and g.input_value('#cl')=='zh')
    ok('no errors',not er,er)
s.kill()
