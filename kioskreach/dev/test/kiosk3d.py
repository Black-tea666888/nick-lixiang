import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import plain
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
R=lambda n,v:print('OK ' if v else 'FAIL',n)
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW');g=c.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)));g.goto('file://'+os.path.abspath('../index.html'))
    g.click('nav [data-v=report]');vis=lambda:g.locator('#checks .q:visible legend').all_inner_texts()
    R('one question at a time',len(vis())==1);g.wait_for_timeout(900);g.screenshot(path='/tmp/k1.png')
    g.locator('#hr').fill('150');R('slider says no above 122',g.is_checked('input[name=c_low][value=no]') and g.input_value('#h')=='150');g.wait_for_timeout(300);g.screenshot(path='/tmp/k2.png')
    g.locator('#hr').fill('110');R('slider says yes below 122',g.is_checked('input[name=c_low][value=yes]'))
    g.click('#k_voice');g.wait_for_timeout(900);g.screenshot(path='/tmp/k3.png');g.locator('#checks .q:visible .seg label').nth(0).click();R('part turns green','yes' in g.get_attribute('#k_voice','class') and g.locator('.k3jack.y').count()==1)
    g.wait_for_timeout(700);R('moves on by itself',vis()!=['有語音或耳機孔']);R('chip states read out','有' in g.get_attribute('#k_voice','aria-label'))
    g.locator('#checks .q:visible input').nth(2).focus();q=vis();g.keyboard.press('ArrowLeft');g.wait_for_timeout(700);R('keyboard does not jump ahead',vis()==q)
    g.click('#lay');R('full list',len(vis())==8);g.reload();g.click('nav [data-v=report]');R('choice kept',len(vis())==8);g.click('#lay')
    g.locator('#kstage').scroll_into_view_if_needed();g.wait_for_timeout(300);m=g.locator('#kstage .k3m');a=m.get_attribute('style');bx=g.locator('#kstage .k3').bounding_box();g.mouse.move(bx['x']+60,bx['y']+100);g.mouse.down();g.mouse.move(bx['x']+120,bx['y']+100);g.mouse.up();R('drag turns it',m.get_attribute('style')!=a)
    R('no overflow',g.evaluate('document.documentElement.scrollWidth')<=390);R('no errors',not er)
    for s in('1','2'):
        g.evaluate(f"document.documentElement.dataset.size={s}");R('no overflow at size '+s,g.evaluate('document.documentElement.scrollWidth')<=390)
