import os;os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))));os.environ['TZ']='Asia/Taipei'
import subprocess,time,json,re
from playwright.sync_api import sync_playwright
import os,sys;sys.path.insert(0,'test');import kioskmode
s=subprocess.Popen(['python3','-m','http.server','8124','-d','..'],stdout=-3,stderr=-3);time.sleep(1)
DB={}
FS='''export const getFirestore=()=>1,collection=(d,n)=>n,doc=(d,n,i)=>n+"/"+i,where=(a,b,c)=>c,limit=n=>n,query=(n,w,l)=>({n,w,l}),serverTimestamp=()=>"TS";
export const setDoc=(r,d)=>window.fsop("set",r,JSON.stringify(d)),deleteDoc=r=>window.fsop("del",r,"");
export const getDocs=async q=>{const a=JSON.parse(await window.fsop("get",q.n,JSON.stringify(q.w)));return{forEach:f=>a.forEach(([id,d])=>f({id,data:()=>({...d,ts:{toMillis:()=>Date.now()}})}))}}'''
def op(k,r,d):
    if k=='set':DB[r]=json.loads(d)
    elif k=='del':DB.pop(r)
    else:return json.dumps([[i.split('/')[1],v] for i,v in DB.items() if i.startswith(r+'/') and v['cell'] in json.loads(d)])
with sync_playwright() as p:
    b=p.chromium.launch();er=[]
    def user(uid):
        c=b.new_context(viewport={'width':390,'height':844},locale='zh-TW');c.expose_function('fsop',op)
        def rt(r):
            u=r.request.url;js=lambda x:r.fulfill(body=x,content_type='text/javascript',headers={'access-control-allow-origin':'*'})
            if 'firebase-config' in u:js('window.KIOSKREACH_FIREBASE={projectId:"x"}')
            elif 'localhost' in u:r.continue_()
            elif 'firebase-app' in u:js('export const initializeApp=()=>1')
            elif 'firebase-auth' in u:js('export const getAuth=()=>({authStateReady:async()=>{},currentUser:{uid:"%s"}}),signInAnonymously=async()=>{}'%uid)
            elif 'firebase-firestore' in u:js(FS)
            else:r.abort()
        c.route('**/*',rt);g=c.new_page();g.on('pageerror',lambda e:er.append(str(e)));g.on('dialog',lambda d:d.accept());g.goto('http://localhost:8124/');g.wait_for_timeout(500);return g
    def rep(g,name,v):
        g.click('nav [data-v=report]');g.click('#usemap');g.fill('#name',name);g.click('#k_low');g.check(f'input[name=c_low][value={v}]');g.click('#save');g.wait_for_selector('#dlg[open]')
    a=user('userA');rep(a,'共用測試店','yes');k=list(DB);print('A uploaded',k)
    rx=re.search(r"d.pid.matches\('(.*?)'\)",open('firestore.rules').read())[1];d=DB[k[0]];print('fields match rules',bool(re.match(rx,d['pid'])) and set(d)=={'uid','pid','name','lat','lng','c','h','cell','ts'} and k[0]=='reports/'+d['uid']+'_'+d['pid'])
    print('A not double counted',a.inner_text('#dbody .sm'))
    c=user('userB');print('B sees',c.locator('#list .place').count());rep(c,'共用測試店','no');print('B merged',c.inner_text('#dbody .sm'),'|',c.inner_text('.facts li.mixed'))
    c.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)");c.get_by_role('button',name='檢舉錯誤').click();c.wait_for_timeout(200);print('flag',[x for x in DB if x[0]=='f'])
    c.click('#dlg .dan');c.wait_for_timeout(300);print('B deleted own only',[x for x in DB if x[0]=='r'],c.locator('#list .place').count());c.locator('#toast button').click();c.wait_for_timeout(300);print('undo re-uploaded',len([x for x in DB if x[0]=='r']));print('errors',er)
s.kill()
