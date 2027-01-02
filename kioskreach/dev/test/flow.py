import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import json,subprocess,time,base64
import sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)));import plain
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
srv=subprocess.Popen(['python3','-m','http.server','8123','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
PX=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==')
OV={"elements":[{"type":"node","id":11,"lat":24.1502,"lon":120.6851,"tags":{"name":"測試漢堡店","amenity":"fast_food","wheelchair":"yes"}},{"type":"way","id":22,"center":{"lat":24.1504,"lon":120.6849},"tags":{"name":"<b>x</b>","amenity":"cafe"}}]}
R=[];ck=lambda n,v:R.append((n,bool(v)))
with sync_playwright() as p:
 b=p.chromium.launch();c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW',permissions=['geolocation'],geolocation={'latitude':24.15,'longitude':120.685})
 sent=[]
 def rt(r):
  u=r.request.url
  if '/data/' in u:return r.fulfill(status=404) # shipped stores: tiles.py
  elif 'localhost' in u:return r.continue_()
  sent.append(u)
  if 'tile.' in u:return r.fulfill(body=PX,content_type='image/png')
  h={'access-control-allow-origin':'*'}
  if 'overpass' in u:return r.fulfill(json=OV,headers=h)
  if 'nominatim' in u:return r.fulfill(json=[{"lat":"35.0","lon":"135.0"}],headers=h)
  r.abort()
 c.route('**/*',rt);g=c.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)));U='http://localhost:8123/'
 g.goto(U);g.evaluate("localStorage.clear();localStorage.setItem('kiosk-map-v0',JSON.stringify([{id:'a',name:'舊店',lat:24.151,lng:120.686,date:'2025-01-01',photo:'',low:'yes',voice:'unk',keys:'no',big:'unk'}]))");g.reload()
 ck('migrate v0',g.locator('#list .place').count()==1);ck('tiles',any('tile.' in x for x in sent));ck('zh',g.locator('nav button').first.inner_text()=='地圖')
 g.screenshot(path='/tmp/s1.png')
 g.click('nav [data-v=report]');g.click('#nearme');g.wait_for_selector('#near:not([hidden])');ck('names are text',g.locator('#nearsel b').count()==0)
 g.select_option('#nearsel','n11');ck('prefill',g.input_value('#name')=='測試漢堡店')
 g.click('#save');ck('needs an answer',g.locator('#dlg[open]').count()==0)
 g.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)");g.fill('#h','150');g.press('#h','Tab');ck('150cm no',g.is_checked('input[name=c_low][value=no]'))
 g.fill('#h','122');g.press('#h','Tab');ck('122cm yes',g.is_checked('input[name=c_low][value=yes]'))
 g.click('#k_space');g.check('input[name=c_space][value=yes]');g.click('#k_pay');g.check('input[name=c_pay][value=yes]');g.click('#k_voice');g.check('input[name=c_voice][value=no]')
 open('/tmp/p.png','wb').write(open('../icon.svg','rb').read()[:0]+PX);g.set_input_files('#photo','/tmp/p.png')
 g.screenshot(path='/tmp/s2.png',full_page=True);g.click('#save');g.wait_for_selector('#dlg[open]')
 ck('photo kept',g.locator('#dlg img').count()==1);ck('OSM door',g.locator('.facts li').count()==5);g.wait_for_timeout(100);g.screenshot(path='/tmp/s3.png')
 g.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)");g.get_by_role('button',name='寫改善建議給店家').click();ck('letter',"語音" in g.input_value('#ltxt'));g.click('#ldlg [data-close]');g.click('#dlg>[data-close]')
 g.click('#needs button >> nth=0');ck('wheel fit first',g.locator('#list .st').first.inner_text()=='適合');g.screenshot(path='/tmp/s4.png')
 g.click('#needs button >> nth=1');ck('blind not fit',g.locator('#list .st.bad').count()>=1)
 g.reload();ck('persist',g.locator('#list .place').count()==2 and g.locator('#needs [aria-pressed=true]').count()==2)
 g.click('nav [data-v=more]')
 with g.expect_download() as d:g.click('#expj')
 d.value.save_as('/tmp/e.json');n=len(json.load(open('/tmp/e.json')));ck('export',n==2)
 j=json.load(open('/tmp/e.json'));j[0]['id']='otheruser1_'+j[0]['pid'];j.append({'id':'evil','name':'x'});json.dump(j,open('/tmp/i.json','w'));g.set_input_files('#imp','/tmp/i.json');g.wait_for_timeout(300)
 ck('import merges, drops bad',g.evaluate("JSON.parse(localStorage['kioskreach-v1']).length")==3)
 g.set_input_files('#imp','/tmp/p.png');g.wait_for_timeout(200);ck('bad import safe',g.evaluate("JSON.parse(localStorage['kioskreach-v1']).length")==3)
 over={}
 for l in['zh','en','ja','ko','es']:
  g.select_option('#lang',l);g.select_option('#size','2')
  for v in['map','report','card','more']:
   g.click(f'nav [data-v={v}]');w=g.evaluate('document.documentElement.scrollWidth')
   if w>390:over[l+v]=w
   if g.evaluate("[...document.querySelectorAll('[data-t]')].some(e=>e.textContent===e.dataset.t&&!/^[a-z]+$/i.test(''))"):over[l+v+'key']=1
  if l=='es':g.click('nav [data-v=map]');g.screenshot(path='/tmp/s5.png')
 ck('no overflow '+str(over),not over)
 g.select_option('#size','0') if g.locator('#size').is_visible() else (g.click('nav [data-v=more]'),g.select_option('#size','0'));g.select_option('#lang','zh')
 g.click('nav [data-v=card]');g.select_option('#cl','ja');g.click('#cards button >> nth=1');g.wait_for_timeout(100);g.screenshot(path='/tmp/s6.png');ck('ja card','画面' in g.inner_text('#big'));g.click('#cdlg [data-close]')
 g.click('nav [data-v=map]');g.fill('#q','京都');g.click('#go');g.wait_for_timeout(500);ck('search moves',g.evaluate("JSON.parse(localStorage['kioskreach-view'])[0]")==35.0)
 g.goto(U+'#at=24.15020,120.68510');g.reload();g.locator('#list .place').first.click()
 g.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)");k=g.locator('#dlg .dan');k.click();g.wait_for_timeout(200);ck('delete',g.evaluate("JSON.parse(localStorage['kioskreach-v1']).length")==2)
 # axe if present
 try:
  g.keyboard.press('Escape');g.add_script_tag(path='node_modules/axe-core/axe.min.js')
  for v in['map','report','card','more']:
   for hc in[0,1,2]:
    g.evaluate(f"document.documentElement.classList.toggle('hc',{str(hc==1).lower()});document.documentElement.classList.toggle('dark',{str(hc==2).lower()})");g.click(f'nav [data-v={v}]');a=g.evaluate("axe.run().then(r=>r.violations.map(v=>[v.id,v.nodes.length,v.nodes[0].html.slice(0,120)]))");ck(f'axe {v} hc{hc} {a or ""}',not a)
 except Exception as e:R.append(('axe '+str(e)[:200],False))
 # offline shell under a service worker (localhost counts as secure; register by hand)
 g.evaluate("document.documentElement.classList.remove('hc','dark')")
 g.evaluate("navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready)");g.wait_for_timeout(800);g.reload();srv.kill();srv.wait();g.reload();ck('offline opens',g.locator('nav button').count()==4 and g.inner_text('h1').startswith('點得到'))
 dk=b.new_page(viewport={'width':1280,'height':800},locale='en-US');dk.goto('file://'+os.path.abspath('../index.html'));dk.screenshot(path='/tmp/s7.png');ck('file:// opens',dk.locator('nav button').first.inner_text()=='Map')
 ck('no js errors '+str(er),not er)
for n,v in R:print('OK ' if v else 'FAIL',n)
