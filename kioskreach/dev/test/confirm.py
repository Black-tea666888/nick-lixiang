import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8131','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
R=lambda n,v:print('OK ' if v else 'FAIL',n)
SEED="""()=>{const o=(d,c,days)=>({id:d+'_n77',pid:'n77',name:'S',lat:24.15,lng:120.685,ts:Date.now()-days*864e5,c});
localStorage.setItem('kioskreach-v1',JSON.stringify([o('friendaaa',{low:'yes',voice:'no',big:'yes'},400),o('friendbbb',{big:'no'},500)]))}"""
with sync_playwright() as p:
    b=p.chromium.launch();c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW');c.route('**/*',lambda r:r.continue_() if 'localhost' in r.request.url else r.abort())
    g=c.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)));g.goto('http://localhost:8131/');g.evaluate(SEED);g.reload()
    g.locator('#list .place').click();R('old warning first',g.locator('#dbody .warn').count()==1);g.wait_for_timeout(300);g.screenshot(path='/tmp/confirm.png')
    g.click('.same');g.wait_for_timeout(300)
    m=g.evaluate("JSON.parse(localStorage['kioskreach-v1']).find(r=>!r.id.startsWith('friend'))")
    R('copies agreed answers',m['c']['low']=='yes' and m['c']['voice']=='no');R('leaves disputed and unknown alone',m['c']['big']=='unk' and m['c']['keys']=='unk')
    R('fresh, no second tap',g.locator('#dbody .warn').count()==0 and g.locator('.same').count()==0);R('sheet still open',g.locator('#dlg[open]').count()==1);R('no errors',not er)
s.kill()
