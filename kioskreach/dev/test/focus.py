import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
# Keyboard and screen reader users must not be thrown back to the top of the page.
import subprocess,time
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8148','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
N=lambda i,la,n,**t:{"type":"node","id":i,"lat":la,"lon":120.685,"tags":dict(name=n,**t)}
def ok(n,v,x=''):print('OK' if v else 'FAIL',n,x)
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',permissions=['geolocation'],geolocation={'latitude':24.15,'longitude':120.685})
    def rt(r):
        u=r.request.url
        if '/data/' in u:r.fulfill(status=404)
        elif 'localhost' in u:r.continue_()
        elif 'overpass' in u:time.sleep(.3);r.fulfill(json={"elements":[N(1,24.1501,"甲店",wheelchair="yes"),N(2,24.1505,"乙店",**{"brand:wikidata":"Q38076"}),N(3,24.1508,"丙店")]},headers={'access-control-allow-origin':'*'})
        elif 'nominatim' in u:time.sleep(.3);r.fulfill(json=[] if 'zzz' in u else [dict(name=x,display_name=x+', 臺中市',lat=str(24.15+i/100),lon='120.685') for i,x in enumerate(('一中街','二中街'))],headers={'access-control-allow-origin':'*'})
        else:r.abort()
    c.route('**/*',rt);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8148/');g.wait_for_timeout(300)
    at=lambda:g.evaluate("(()=>{const a=document.activeElement;return a.id||(a.tagName+':'+a.textContent.slice(0,24))})()")
    key=lambda q:(g.focus(q),g.keyboard.press('Enter'))
    key('#me');g.wait_for_selector('#osm li');g.wait_for_function("!document.querySelector('#me').disabled");g.wait_for_timeout(200);ok('my location keeps focus',at()=='me',at())
    g.fill('#q','zzz');key('#go');g.wait_for_timeout(1000);ok('search without result keeps focus',at()=='go',at())
    # A sheet closed after the list behind it was drawn again
    q='#osm li:has-text("乙店") button';key(q);g.wait_for_selector('dialog[open]');g.keyboard.press('Escape');g.wait_for_timeout(300);ok('store sheet returns to its store','乙店' in at(),at())
    g.locator('#osm li:has-text("甲店") button').click();g.check('input[name=c_low][value=yes]',force=True);g.click('#save');g.wait_for_selector('#dlg[open]');g.keyboard.press('Escape');g.wait_for_timeout(400);ok('after a report: its row',"甲店" in at(),at())
    key('#list button');g.wait_for_selector('#dlg[open]');g.click('#dlg .acts button:has-text("收藏")');g.keyboard.press('Escape');g.wait_for_timeout(300);ok('after saving a place: its row','甲店' in at(),at())
    key('#needs button >> nth=0');g.wait_for_timeout(200);ok('need button keeps focus','輪椅' in at(),at())
    key('#osm li:has-text("丙店") button');g.wait_for_timeout(300);ok('report form starts at its heading',g.is_visible('#v_report') and '哪一家店' in at(),at())
    g.click('nav [data-v=map]');g.wait_for_timeout(200);
    g.focus('#list button');g.evaluate("document.querySelector('.leaflet-control-zoom-in').click()");g.wait_for_timeout(900);ok('list drawn again keeps the row','甲店' in at(),at())
    g.click('#list button');g.click('#dlg details.more summary');g.click('#dlg .dan');g.wait_for_timeout(500);ok('after deleting: the store is still found','甲店' in at(),at())
    g.screenshot(path='/tmp/focus.png')
    g.fill('#q','中街');key('#go');g.wait_for_selector('#res button');g.wait_for_timeout(200);ok('results take the focus','一中街' in at(),at());g.keyboard.press('Enter');g.wait_for_timeout(300);ok('after choosing a place',at()=='go',at())
    key('#osm li:has-text("乙店") button');g.wait_for_selector('#dlg[open]');g.click('#dlg .acts .pri');g.wait_for_timeout(400);ok('from a sheet to the report','哪一家店' in at() and g.input_value('#name').startswith('乙店'),at())
    ok('no errors',not er,er)
s.kill()
