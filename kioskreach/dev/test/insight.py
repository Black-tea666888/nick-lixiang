import os,io,json;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import plain
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
from PIL import Image
R=lambda n,v:print('OK ' if v else 'FAIL',n)
# The question and its answers must be on screen, clear of the bottom bar.
SEEN="""()=>{const f=document.querySelector('#checks .q.cur'),l=f.querySelector('legend').getBoundingClientRect(),s=f.querySelector('.seg').getBoundingClientRect(),n=document.querySelector('nav').getBoundingClientRect();return l.top>=0&&s.bottom<=n.top}"""
with sync_playwright() as p:
    b=p.chromium.launch()
    for lang,size,theme in(('zh',0,'light'),('es',0,'dark'),('en',1,'light'),('zh',2,'dark')):
        c=b.new_context(viewport={'width':390,'height':844},has_touch=True,reduced_motion='reduce' if size==1 else 'no-preference');g=c.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)));n=f'{lang} size {size} {theme}'
        g.add_init_script("localStorage.setItem('kioskreach-pref',%s)"%json.dumps(json.dumps(dict(mode='kiosk',lang=lang,size=size,theme=theme))))
        g.goto('file://'+os.path.abspath('../index.html'));g.click('nav [data-v=report]');g.wait_for_timeout(400);R('opens at the top '+n,g.evaluate('scrollY')==0)
        for k in('space','voice','low'):
            g.evaluate('scrollTo(0,document.querySelector("#kstage").getBoundingClientRect().bottom+scrollY-innerHeight+80)');g.wait_for_timeout(100)
            g.evaluate("k=>document.getElementById('k_'+k).click()",k);g.wait_for_timeout(900);R(f'question in sight after tapping {k} '+n,g.evaluate(SEEN))
        y=g.evaluate('scrollY');g.evaluate("document.getElementById('k_space').click()");g.wait_for_timeout(900);R('no scroll when already in sight '+n,g.evaluate('scrollY')==y)
        # A long store sheet: nothing may show through under the fixed close button.
        g.fill('#name','測試店');g.click('#usemap');g.click('#k_low');g.wait_for_timeout(700);g.locator('input[name=c_low][value=yes]').check(force=True);g.click('#save');g.wait_for_selector('#dlg[open]');g.wait_for_timeout(5000)
        g.evaluate("document.querySelector('#dbody').append(...Array.from({length:30},()=>{const e=document.createElement('p');e.textContent='測試文字 test '.repeat(8);return e}))")
        bad=0
        for y in range(0,200,20):
            g.evaluate('y=>document.querySelector("#dlg").scrollTop=y',y);g.wait_for_timeout(60);x=g.locator('#dlg>[data-close]').bounding_box();t=x['y']+x['height']+1
            i=Image.open(io.BytesIO(g.screenshot(clip=dict(x=x['x']+2,y=t,width=x['width']-4,height=844-t)))).convert('RGB');bad+=max(h-l for l,h in i.getextrema())>8 # shadow blending in dark mode is off by 1 of 255; text differs by over 100
        R('nothing under the close button '+n,not bad);R('no errors '+n,not er);c.close()
