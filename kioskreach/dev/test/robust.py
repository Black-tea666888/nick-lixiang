import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import time,threading,http.server,functools
import sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import plain
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
R=lambda n,v:print('OK ' if v else 'FAIL',n)
SLOW=[0]
class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(s):
        if SLOW[0]:time.sleep(SLOW[0])
        try:super().do_GET()
        except OSError:pass
    def end_headers(s):s.send_header('Cache-Control','no-store');super().end_headers()
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8134),functools.partial(H,directory='..'));srv.daemon_threads=True;threading.Thread(target=srv.serve_forever,daemon=True).start();U='http://localhost:8134/'
VIEW="JSON.parse(localStorage['kioskreach-view']||'null')"
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    def page(tz='Asia/Taipei'):
        c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',timezone_id=tz)
        def rt(r):
            u=r.request.url
            if 'localhost' in u:r.continue_()
            elif 'overpass' in u:r.fulfill(json={"elements":[{"type":"node","id":9,"lat":24.1501,"lon":120.6851,"tags":{"name":"小店"}}]},headers={'access-control-allow-origin':'*'})
            else:r.abort()
        c.route('**/*',rt);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));return g
    g=page();g.goto(U);g.click('#load');g.wait_for_selector('#osm li');g.wait_for_timeout(300);R('stores button works at first zoom',g.evaluate(VIEW)[2]==15)
    for tz,la in(('Europe/London',51.5),('America/New_York',40.7)):
        h=page(tz);h.goto(U);h.click('.leaflet-control-zoom-in');h.wait_for_timeout(500);R('starts near '+tz,abs(h.evaluate(VIEW)[0]-la)<.5)
    h=page('Africa/Nairobi');h.goto(U);h.click('.leaflet-control-zoom-in');h.wait_for_timeout(500);R('unknown zone shows the world',h.evaluate(VIEW)[2]==3)
    g.evaluate("""()=>{const d=JSON.parse(localStorage['kioskreach-pref']).did,l=[];for(let i=0;i<20;i++){const pid='m24150'+i+'_1206850';l.push({id:d+'_'+pid,pid,name:'很長的店名'.repeat(16),lat:24.15,lng:120.685,ts:Date.now()-i,c:{low:'yes'}})}localStorage['kioskreach-v1']=JSON.stringify(l)}""")
    g.add_init_script("delete Navigator.prototype.share");g.context.grant_permissions(['clipboard-read','clipboard-write']);g.reload();g.click('nav [data-v=more]');g.click('#shareall');g.wait_for_timeout(300);u=g.evaluate('navigator.clipboard.readText()').split('\n')[-1]
    f=page();f.goto(u);f.wait_for_timeout(600);R('long share link opens (%d)'%len(u),f.locator('#dlg[open]').count()==1)
    f.keyboard.press('Escape');f.wait_for_timeout(200);f.evaluate("location.hash='#at=35.65950,139.70050'");f.wait_for_timeout(600);R('place link works while open',abs(f.evaluate(VIEW)[0]-35.66)<.1)
    f.evaluate("location.hash='#at=24.15000,120.68500'");f.wait_for_timeout(500);f.locator('#list .place').first.click();f.evaluate("navigator.share=undefined");f.get_by_role('button',name='分享').click();f.wait_for_timeout(300);R('note belongs to the open sheet',f.locator('#dlg #toast').count()==1 and f.is_visible('#toast'))
    c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW');k=c.new_page();k.goto(U);k.evaluate("navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready)");k.wait_for_timeout(1200);k.reload();k.wait_for_timeout(500)
    SLOW[0]=12;t0=time.time();k.goto(U,wait_until='commit');k.wait_for_selector('nav button');dt=time.time()-t0;SLOW[0]=0;R('saved copy on weak signal (%.1f s)'%dt,2.5<dt<5)
    R('no errors '+str(er),not er)
