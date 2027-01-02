import json,hashlib,base64,re,os
os.chdir(os.path.dirname(os.path.abspath(__file__)));R=lambda p:open(p,encoding='utf8').read()
fb=json.loads(R('node_modules/firebase/package.json'))['version']
L='node_modules/leaflet/dist/';css=re.sub(r'url\((images/[^)]+)\)',lambda m:'url(data:image/png;base64,'+base64.b64encode(open(L+m[1],'rb').read()).decode()+')',R(L+'leaflet.css'))
app='\n'.join(R('src/'+f) for f in['i18n.js','core.js','brands.js','hours.js','kiosk3d.js','cloud.js','app.js']).replace('__FBV__',fb).replace('/*LIFE*/',R('src/life.js').replace('/*CATS*/[]',json.dumps(json.loads(R('src/cats.json')),ensure_ascii=False,separators=(',',':'))))
h=R('src/page.html')
for k,v in[('/*LEAFLET_CSS*/',css),('/*CSS*/',R('src/app.css')),('/*LEAFLET_JS*/',re.sub(r'//# source.*','',R(L+'leaflet.js'))),('/*APP*/',app)]:h=h.replace(k,v,1)
D='../';W=lambda n,s:open(D+n,'w',encoding='utf8').write(s)
W('index.html',h);v=hashlib.sha1(h.encode()).hexdigest()[:10]
W('sw.js','''const C="kioskreach-%s",F=["./","index.html","firebase-config.js","manifest.webmanifest","icon.svg","icon-192.png","icon-512.png"];
let weak=0;
self.addEventListener("install",e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith("kioskreach-")&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin)return;
let done=0;const old=()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==="navigate"?caches.match("index.html"):undefined));
const net=fetch(e.request).then(r=>{done=1;if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request,k)))}return r});
// Weak signal in a shop: after 3 seconds show the saved copy instead of waiting.
// The files that follow in the next 30 seconds do not wait again.
const slow=new Promise(k=>setTimeout(k,Date.now()-weak<30000?0:3000)).then(old).then(r=>{if(r&&!done&&Date.now()-weak>=30000)weak=Date.now();return r||net});
e.respondWith(Promise.race([net,slow]).catch(()=>old().then(r=>r||Response.error())))});
'''%v)
W('manifest.webmanifest',json.dumps({"name":"點得到 KioskReach","short_name":"點得到","start_url":"./","scope":"./","display":"standalone","background_color":"#ffffff","theme_color":"#FFC72C","icons":[{"src":f"icon-{s}.png","sizes":f"{s}x{s}","type":"image/png"} for s in(192,512)]},ensure_ascii=False,indent=1))
W('icon.svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#FFC72C"/><rect x="15" y="15" width="34" height="34" rx="5" fill="none" stroke="#17191C" stroke-width="5"/><circle cx="32" cy="32" r="7" fill="#17191C"/></svg>')
if not os.path.exists(D+'firebase-config.js'):W('firebase-config.js','// 貼上 Firebase 網頁設定後，拿掉下面每行開頭的 //，就會變成多人共用。\n// window.KIOSKREACH_FIREBASE = {\n//   apiKey: "", authDomain: "", projectId: "", appId: ""\n// };\n')
print(len(h),fb,v)
# One shared scope: the same name declared in two files silently replaces the first.
import re,collections
names=collections.Counter()
for f in['core.js','brands.js','hours.js','kiosk3d.js','cloud.js','app.js','life.js']:
    for m in re.finditer(r'^(?:async )?function (\w+)|^var ([^;]*)',R('src/'+f),re.M):
        if m[1]:names[m[1]]+=1
        else:
            d=0;cur=''
            for ch in m[2]+',':
                if ch in '([{':d+=1
                elif ch in ')]}':d-=1
                if ch==',' and d==0:
                    n=re.match(r'\s*(\w+)\s*(=|$)',cur);cur=''
                    if n:names[n[1]]+=1
                else:cur+=ch
dup=[n for n,c in names.items() if c>1]
if dup:raise SystemExit('Declared twice: '+', '.join(dup))
# Every text row: a key used once and five languages.
seen=set()
for r in re.search(r'ROWS=`\n(.*?)\n`',R('src/i18n.js'),re.S)[1].split('\n'):
    c=r.split('|')
    if len(c)!=6 or not all(c) or c[0] in seen:raise SystemExit('Bad text row: '+r[:80])
    seen.add(c[0])
