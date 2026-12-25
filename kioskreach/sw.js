const C="kioskreach-58331cd947",F=["./","index.html","firebase-config.js","manifest.webmanifest","icon.svg","icon-192.png","icon-512.png"];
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
