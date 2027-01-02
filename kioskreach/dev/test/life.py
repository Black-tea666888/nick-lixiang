import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import json,subprocess,time,datetime
from playwright.sync_api import sync_playwright
s=subprocess.Popen(['python3','-m','http.server','8160','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
def ok(n,v,x=''):print('OK' if v else 'FAIL',n,x)
LA,LO=24.1500,120.6850
P=lambda i,c,n,dy,dx=0,**g:['n%d'%i,c,n,round(LA+dy*1e-4,5),round(LO+dx*1e-4,5),g]
T=[P(1,'wc','',8,fee='no',wc='yes',bb='yes'),P(2,'wc','車站廁所',3,h='Mo-Su 06:00-09:00'),P(3,'conv','7-Eleven 一中店',2,3,h='24/7',tel='+886 4 2222 3333'),P(4,'food','牛肉麵',5,h='Mo-Su 11:00-14:00,17:00-21:00',cu='beef_noodle',web='https://example.com/x',ad='臺中市北區一中街1號'),P(5,'cafe','夜咖啡',-4,h='Mo-Su 18:00-02:00'),P(6,'atm','台灣銀行',-2,h='Mo-Fr 09:00-15:30'),P(7,'pharm','<b>藥局</b>',6,2,h='Jan-Mar 09:00-20:00',web='javascript:alert(1)'),P(8,'park','停車場',4,4,fee='yes',cap='120'),P(9,'bike','舊站',1,1),P(10,'lib','遠方圖書館',520,h='Tu-Su 08:30-21:00'),P(11,'see','公園號',5,5,wp='zh:公園號')]+[P(100+i,'food','小吃 %d'%i,7+i,-6) for i in range(30)]
WX={'utc_offset_seconds':28800,'current':{'temperature_2m':22.6,'apparent_temperature':24.1,'precipitation':0,'weather_code':2,'is_day':1},'hourly':{'time':['2027-01-02T%02d:00'%h for h in range(10,22)],'temperature_2m':[22]*12,'precipitation_probability':[5,10,20,60,80,70,40,20,10,5,0,0],'uv_index':[3]*12}}
OSM={'elements':[{'type':'node','id':901,'lat':35.6601,'lon':139.7001,'tags':{'amenity':'toilets','name':'駅トイレ','name:zh-Hant':'車站廁所','fee':'no'}},{'type':'way','id':902,'center':{'lat':35.6605,'lon':139.7003},'tags':{'shop':'convenience','brand':'ローソン','opening_hours':'24/7'}},{'type':'node','id':903,'lat':35.66,'lon':139.70,'tags':{'amenity':'parking','access':'private'}}]}
with sync_playwright() as p:
    b=p.chromium.launch();er=[];req=[]
    def new(loc='zh-TW',w=390,h=844,at=(LA,LO),sc='light',geo=True,now='2027-01-02T10:00:00+08:00',down=(),hash='',pref=None):
        c=b.new_context(viewport={'width':w,'height':h},locale=loc,color_scheme=sc,timezone_id='Asia/Taipei',permissions=['geolocation'] if geo else [],geolocation={'latitude':at[0],'longitude':at[1]} if geo else None)
        def rt(r):
            u=r.request.url;J=lambda d:r.fulfill(json=d,headers={'access-control-allow-origin':'*'})
            if 'localhost' not in u and 'tile.open' not in u:req.append(u[:90])
            if any(d in u for d in down):return r.abort()
            if '/places/index' in u:return J({'total':1,'date':'2027-01-01','boxes':[[21.8,119.9,25.4,122.1]],'tiles':['483_2413','484_2413']})
            if '/places/483_2413' in u:return J([x for x in T if x[0]!='n10'])
            if '/places/484' in u:return J([x for x in T if x[0]=='n10'])
            if '/places/' in u or '/data/' in u:return r.fulfill(status=404)
            if 'localhost' in u:return r.continue_()
            if 'air-quality' in u:return J({'current':{'us_aqi':62}})
            if 'open-meteo' in u:return J(WX)
            if 'networks?' in u:return J({'networks':[{'id':'tc','name':'YouBike Taichung','location':{'latitude':24.16,'longitude':120.66}},{'id':'far','name':'F','location':{'latitude':50,'longitude':1}}]})
            if 'networks/tc' in u:return J({'network':{'stations':[{'id':'a','name':'YouBike2.0_一中街口','latitude':LA+2e-4,'longitude':LO+1e-4,'free_bikes':0,'empty_slots':20,'timestamp':'2027-01-02T02:00:00Z'},{'id':'b','name':'YouBike2.0_公園','latitude':LA+9e-4,'longitude':LO,'free_bikes':7,'empty_slots':3,'timestamp':'2027-01-02T01:57:00Z'}]}})
            if 'wikipedia' in u:return J({'query':{'pages':{'5':{'pageid':5,'title':'臺中公園','extract':'臺中公園是一座公園。','coordinates':[{'lat':LA+3e-4,'lon':LO}]}}}})
            if 'overpass' in u:return J(OSM)
            r.abort()
        c.route('**/*',rt);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)))
        g.clock.install(time=datetime.datetime.fromisoformat(now));g.goto('http://localhost:8160/'+hash);return g
    def w(g,ms=500):g.clock.run_for(ms);g.wait_for_timeout(150)
    txt=lambda g,q:g.inner_text(q)
    def cat(g,k):
        if not g.locator('#cats [data-k=%s]'%k).count():g.click('#catt');w(g,100)
        g.click('#cats [data-k=%s]'%k);w(g,300)
    g=new();w(g,1500);w(g);req0=list(req)
    ok('fills itself',g.locator('#ll li').count()==10,g.locator('#ll li').count());ok('weather says something useful','13:00' in txt(g,'#wx') and '體感 24°' in txt(g,'#wx') and '普通' in txt(g,'#wx'),txt(g,'#wx'));ok('no public lookup where the list is shipped',not any('overpass' in u for u in req),req[:5])
    ok('tiles name the nearest','30 m' in txt(g,'#cats [data-k=wc]'),txt(g,'#cats [data-k=wc]'));ok('heading',txt(g,'#lh')=='附近有什麼',txt(g,'#lh'));ok('8 kinds and my places',g.locator('#cats button').count()==8)
    g.add_script_tag(path='node_modules/axe-core/axe.min.js')
    def axe(n):
        g.clock.resume();v=g.evaluate("axe.run().then(r=>r.violations.map(v=>[v.id,v.nodes[0].html.slice(0,140)]))");ok('axe '+n,not v,v)
    axe('home');g.screenshot(path='/tmp/l1.png')
    g.evaluate("window.B=[...document.querySelectorAll('#cats button,#ll button,#lf button')]");w(g,61000);ok('updates keep the same buttons',g.evaluate('B.every(b=>b.isConnected)'))
    cat(g,'wc');x=txt(g,'#lpick');ok('closed one is not recommended','廁所' in x and '免費' in x and '有尿布台' in x and '車站' not in x and '走路約 2 分' in x,x);ok('closed one still listed with next opening','明天 06:00' in txt(g,'#ll'),txt(g,'#ll'));g.screenshot(path='/tmp/l2.png');axe('category')
    cat(g,'atm');ok('weekend: bank closed until Monday','週一 09:00' in txt(g,'#ll'),txt(g,'#ll'));ok('nothing open: no recommendation',not g.is_visible('#lpick'))
    cat(g,'conv');ok('24 hours','24 小時' in txt(g,'#lpick'));g.click('#lpick .acts button');w(g,100);ok('call link',g.get_attribute('#dbody a[href^="tel:"]','href')=='tel:+886422223333');g.screenshot(path='/tmp/l3.png');axe('details');g.keyboard.press('Escape');w(g,300)
    cat(g,'food');x=txt(g,'#ll');ok('opens later today','11:00 開' in x and '牛肉麵' in x,x[:80]);ok('unknown hours are not called closed or open',txt(g,'#ll li:nth-child(2)').count('營業')==0);g.click('#lf button >> nth=0');w(g,200);ok('open now filter says why it is empty','沒有標示' in txt(g,'#lm') and g.is_visible('#lm button'),txt(g,'#lm'));g.click('#lm button');w(g,200);ok('cleared',g.locator('#ll li').count()==8)
    g.locator('#ll .place',has_text='牛肉麵').click();w(g,100);x=txt(g,'#dbody');ok('details',all(k in x for k in('11:00–14:00、17:00–21:00','每天','牛肉麵','臺中市北區一中街1號','example.com')),x);g.click('#dlg [data-close]');w(g,300);ok('focus returns to the row',g.evaluate("document.activeElement.dataset.p")=='n4')
    cat(g,'pharm');x=txt(g,'#ll');ok('text only, unclear hours shown as written','<b>藥局</b>' in x);g.click('#ll .place');w(g,100);x=txt(g,'#dbody');ok('raw hours, unsafe link dropped','Jan-Mar 09:00-20:00' in x and g.locator('#dbody a[href^=javascript]').count()==0,x);g.click('#dlg [data-close]');w(g,300)
    cat(g,'bike');w(g,500);x=txt(g,'#lpick');ok('live bikes, empty station skipped','公園' in x and '可借 7 · 可還 3' in x,x);ok('bike pins have names',g.locator('.lp[aria-label*="公園 可借 7"]').count()==1);ok('old station replaced','舊站' not in txt(g,'#ll'));g.screenshot(path='/tmp/l4.png');ok('credit','CityBikes' in txt(g,'#lsrc'))
    ok('all kinds',g.locator('#cats button').count()==21,g.locator('#cats button').count());g.screenshot(path='/tmp/l5.png');cat(g,'see');w(g,500);x=txt(g,'#ll');ok('sights with a story','臺中公園是一座公園' in x,x)
    cat(g,'lib');w(g,800);x=txt(g,'#ll');ok('looks further by itself','遠方圖書館' in x and '5.8 km' in x,x);ok('map shows it',g.evaluate("[...document.querySelectorAll('.lp')].some(e=>e.title==='遠方圖書館')"))
    cat(g,'water');w(g,800);ok('honest when there is none','6 公里' in txt(g,'#lm'),txt(g,'#lm'))
    g.click('#cats [data-k=water]');w(g,200);g.evaluate("document.querySelector('#spot').scrollIntoView()");g.click('#spot');w(g,400);ok('spot remembered','10:0' in txt(g,'#lpick h2'),txt(g,'#lpick h2'));g.reload();w(g,1200);ok('kept after reload','1 個' in txt(g,'#cats [data-k=fav]'))
    g.fill('#q','附近提款機');g.press('#q','Enter');w(g,300);ok('typed word picks the kind',txt(g,'#lh')=='提款機' and g.input_value('#q')=='')
    g.click('#wx');w(g,100);ok('12 hours',g.locator('#wxo li').count()==12 and '80%' in txt(g,'#wxo'))
    g.click('nav [data-v=more]');g.click('#f_kiosk summary');g.click('#tokiosk');w(g,500);ok('kiosk map still there',g.is_visible('#needs') and not g.is_visible('#cats') and g.is_visible('nav [data-v=report]'));g.click('#st1');w(g,300);g.click('#tolife');w(g,500);ok('and back',g.is_visible('#cats') and not g.is_visible('#needs') and g.locator('#ll li').count()==10)
    g=new(now='2027-01-02T20:45:00+08:00');w(g,1500);w(g);cat(g,'food');ok('closing soon','快打烊了，到 21:00' in txt(g,'#ll'),txt(g,'#ll')[:60]);cat(g,'cafe');ok('past midnight','到 02:00' in txt(g,'#ll'),txt(g,'#ll'))
    req.clear();g=new(at=(35.66,139.70),hash='#at=35.66,139.70');w(g,1500);w(g);ok('abroad it asks the public service once',sum('overpass' in u for u in req)==1,req);x=txt(g,'#ll');ok('names in my language, brand when no name','車站廁所' in x and 'ローソン' in x and g.locator('#ll li').count()==2,x)
    g=new(down=('places','overpass'));w(g,1500);w(g);ok('down: says so, can retry','連不上' in txt(g,'#lm') and g.is_visible('#lm button'),txt(g,'#lm'))
    g=new();w(g,1500);w(g,900);g.evaluate("1");c=g.context;c.unroute('**/*');c.route('**/*',lambda r:r.continue_() if 'localhost' in r.request.url and '/places/' not in r.request.url else r.abort());g.reload();w(g,1500);w(g);ok('offline: last data with its date',g.locator('#ll li').count()==10 and '存的資料' in txt(g,'#lsrc'),txt(g,'#lsrc'))
    for i,(l,wd,z,sc) in enumerate((('es-ES',320,0,'light'),('en-US',360,0,'dark'),('ja-JP',360,1,'light'),('ko-KR',390,2,'dark'),('zh-TW',1280,0,'light'),('zh-TW',390,0,'dark'))):
        g=new(l,wd,sc=sc);g.evaluate("z=>document.documentElement.dataset.size=z",z);w(g,1500);w(g);g.screenshot(path='/tmp/m%d.png'%i);fit="document.documentElement.scrollWidth<=innerWidth";a=g.evaluate(fit);g.click('#catt');w(g,100);a=a and g.evaluate(fit);cat(g,'food');ok('fits %s %d'%(l,wd),a and g.evaluate(fit));g.screenshot(path='/tmp/n%d.png'%i);g.click('#mapt');w(g,300);ok('big map '+l,g.evaluate("document.querySelector('#map').clientHeight>380"),g.evaluate("document.querySelector('#map').clientHeight"));g.screenshot(path='/tmp/o%d.png'%i)
    ok('no errors',not er,er)
s.kill()
