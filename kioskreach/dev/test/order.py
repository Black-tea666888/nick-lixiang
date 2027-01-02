import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import plain
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW');g=c.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)));U='file://'+os.path.abspath('../index.html');g.goto(U)
    g.click('nav [data-v=card]');g.fill('#oi','牛肉堡套餐 1 份\n\n薯條 大 2 份\n<b>無糖紅茶</b>');g.select_option('#oh','o_out');g.select_option('#op','o_card');g.select_option('#cl','en');g.click('#ordf button');print(repr(g.inner_text('#big')));g.screenshot(path='/tmp/o1.png');g.click('#cdlg [data-close]')
    g.wait_for_function('!(history.state&&history.state.dlg)') # closing steps back in history; reloading before that ends aborts the reload
    g.reload();g.click('nav [data-v=card]');print('kept',g.input_value('#oi')[:4],g.input_value('#oh'));print('overflow',g.evaluate('document.documentElement.scrollWidth'))
    g.click('nav [data-v=more]');g.evaluate('window.print=()=>{}');g.click('#signb');g.pdf(path='/tmp/sign.pdf',format='A4',print_background=True);print(er)
