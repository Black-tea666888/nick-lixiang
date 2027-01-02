var $=function(i){return document.getElementById(i)},KEY="kioskreach-v1",PREF="kioskreach-pref";
function read(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}}
var pref=Object.assign({lang:null,size:0,hc:!!(window.matchMedia&&matchMedia("(prefers-contrast: more)").matches),only:false,theme:"auto",needs:[],did:null},read(PREF)||{});
if(LANGS.indexOf(pref.lang)<0){var nl=(navigator.language||"en").slice(0,2);pref.lang=LANGS.indexOf(nl)<0?"en":nl}
pref.needs=(Array.isArray(pref.needs)?pref.needs:[]).filter(function(n){return NEEDS[n]});
if(!/^[A-Za-z0-9]{8,}$/.test(pref.did||""))pref.did="d"+Array.from(crypto.getRandomValues(new Uint8Array(10)),function(b){return b.toString(36).padStart(2,"0")}).join("");
function savePref(){try{localStorage.setItem(PREF,JSON.stringify(pref))}catch(e){}}
pref.favs=(Array.isArray(pref.favs)?pref.favs:[]).filter(function(x){return PID.test(x)});
savePref();
var mine=[],saved=read(KEY);
if(Array.isArray(saved))mine=saved.map(clean).filter(Boolean);
else{mine=merge([],migrate(read("kiosk-map-v0"),pref.did));if(mine.length)store(mine)}
function store(next){try{localStorage.setItem(KEY,JSON.stringify(next));mine=next;return true}catch(e){say(t("full"));return false}}
function t(k,o,l){var s=T[l||pref.lang][k]||T.en[k]||k;if(o)Object.keys(o).forEach(function(x){s=s.split("{"+x+"}").join(o[x])});return s}
function el(tag,txt,cls){var e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e}
function btn(txt,fn,cls){var b=el("button",txt,cls);b.type="button";b.onclick=fn;return b}
var toastT;function say(m,act,fn){var b=$("toast"),od=Array.from(document.querySelectorAll("dialog[open]")).pop()||document.body;/* outside an open dialog it could not be pressed or read out */if(b.parentNode!==od)od.appendChild(b);try{b.hidePopover()}catch(e){}if(b.showPopover)b.showPopover();else b.style.display="block";b.textContent="";var tk=say.k=(say.k||0)+1;setTimeout(function(){if(tk!==say.k)return;b.textContent=m;if(act)b.appendChild(btn(act,function(){try{b.hidePopover()}catch(e){}b.style.display="";fn()}))},30);clearTimeout(toastT);toastT=setTimeout(function(){try{b.hidePopover()}catch(e){}b.style.display=""},act?8000:4000)}
function day(ts){return new Date(ts).toLocaleDateString(BCP[pref.lang],{year:"numeric",month:"short",day:"numeric"})}
function all(){var own={};mine.forEach(function(r){if(r.id.indexOf(pref.did+"_")===0)own[r.pid]=1});
 var c=Object.keys(cloud.data).map(function(k){return cloud.data[k]}).filter(function(r){return!(r.id===cloud.uid+"_"+r.pid&&own[r.pid])});return mine.concat(c)}
var ICON={ok:"✓",part:"~",staff:"!",door:"!",bad:"✕",unk:"?"},RANK={ok:0,part:1,staff:1,unk:2,door:3,bad:4};
// A kiosk that works is no use to someone who cannot get in: for wheelchair users, public data about the entrance counts too.
function fitOf(p){var f=fit(p,pref.needs),s=shopData[p.pid];return f!=="bad"&&s&&s.door==="no"&&pref.needs.indexOf("wheel")>=0?"door":f}

/* map */
var here=null,map=null,layer,shops,shopData={},pickM=null,draft={lat:null,lng:null,pid:null};
// First visit: start near the person's own time zone, without asking for a location. Unknown zones get the whole world.
var ZONES={"Asia/Taipei":[24.15,120.685],"Asia/Tokyo":[35.66,139.7],"Asia/Seoul":[37.563,126.983],"Asia/Hong_Kong":[22.298,114.172],"Asia/Macau":[22.193,113.54],"Asia/Singapore":[1.301,103.838],"Asia/Shanghai":[31.232,121.474],"Asia/Bangkok":[13.746,100.535],"Asia/Manila":[14.555,121.024],"Asia/Kuala_Lumpur":[3.148,101.712],"Asia/Jakarta":[-6.194,106.822],"Asia/Kolkata":[19.06,72.836],"Asia/Dubai":[25.198,55.274],"Australia/Sydney":[-33.872,151.207],"Australia/Melbourne":[-37.814,144.963],"Pacific/Auckland":[-36.848,174.765],"Europe/London":[51.514,-.137],"Europe/Dublin":[53.348,-6.26],"Europe/Paris":[48.868,2.333],"Europe/Berlin":[52.52,13.405],"Europe/Madrid":[40.42,-3.704],"Europe/Rome":[41.902,12.48],"Europe/Lisbon":[38.712,-9.139],"Europe/Amsterdam":[52.373,4.893],"Europe/Brussels":[50.848,4.353],"Europe/Vienna":[48.206,16.371],"Europe/Zurich":[47.374,8.541],"Europe/Stockholm":[59.333,18.065],"Europe/Warsaw":[52.23,21.012],"America/New_York":[40.752,-73.987],"America/Chicago":[41.882,-87.628],"America/Denver":[39.744,-104.991],"America/Los_Angeles":[34.048,-118.256],"America/Toronto":[43.655,-79.381],"America/Vancouver":[49.282,-123.12],"America/Mexico_City":[19.433,-99.14],"America/Bogota":[4.654,-74.057],"America/Lima":[-12.12,-77.03],"America/Santiago":[-33.438,-70.65],"America/Argentina/Buenos_Aires":[-34.604,-58.382],"America/Sao_Paulo":[-23.561,-46.656]};
function initMap(){var v=read("kioskreach-view"),h=/^#at=(-?[\d.]+),(-?[\d.]+)$/.exec(location.hash),tz;try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone}catch(e){}var c=ZONES[tz]||[20,10],z=ZONES[tz]?14:2;
 if(h&&Math.abs(+h[1])<=90&&Math.abs(+h[2])<=180){c=[+h[1],+h[2]];z=17}
 else if(Array.isArray(v)&&v.length===3&&v.every(isFinite)){c=[v[0],v[1]];z=v[2]}
 map=L.map("map",{worldCopyJump:true}).setView(c,z);map.attributionControl.setPrefix("");
 L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
 shops=L.layerGroup().addTo(map);layer=L.layerGroup().addTo(map);
 map.on("moveend",function(){var m=map.getCenter().wrap();try{localStorage.setItem("kioskreach-view",JSON.stringify([m.lat,m.lng,map.getZoom()]))}catch(e){}clearTimeout(map.kt);map.kt=setTimeout(function(){if(lifeOn()){if(Date.now()-(life.hold||0)<1500)lifeDraw();else lifeLoad();return}renderList();pins();pull();tileShops()},60)});
 map.on("click",function(e){if(lifeOn()){var q=null,bd=34;if(lifeL)lifeL.eachLayer(function(m){var d=e.containerPoint.distanceTo(map.latLngToContainerPoint(m.getLatLng()));if(d<bd){bd=d;q=m}});if(q)q.fire("click");return}var m=touched?null:pinBy(e.containerPoint),p=e.latlng.wrap();if(m)return m.fire("click");startReport({lat:p.lat,lng:p.lng})})}
// Pins are small. A tap that lands just beside one means that pin, not a new unnamed place. While a report is under way the tap is taken exactly.
function pinBy(q){var hit=null,best=32;[layer,shops].forEach(function(g){g.eachLayer(function(m){var d=q.distanceTo(map.latLngToContainerPoint(m.getLatLng()))-(m.options.icon.options.className==="clus"?6:0);if(d<=best){best=d;hit=m}})});return hit}
async function pull(){if(!cloud.on)return;var b=map.getBounds(),c=cellsIn(b.getSouth(),b.getWest(),b.getNorth(),b.getEast());if(!c)return say(t("zoom"));
 try{if(await cloudLoad(c))renderList()}catch(e){say(t("neterr"))}}
function isFav(p){return pref.favs.indexOf(p)>=0?1:0}
// Your own location only counts while the map is near you. When planning a trip elsewhere, "nearest" means nearest to the place on the map.
function hereNow(){if(!here)return null;var m=map.getCenter().wrap();return map.getBounds().contains(here)||dist(here[0],here[1],m.lat,m.lng)<5e4?here:null}
function middle(){var m=map.getCenter().wrap();return[m.lat,m.lng]}
// One clear suggestion for the chosen needs: checked in person first, then staff, then public data. Never presented as certain.
function paintPick(ps){var w=$("pick"),me=hereNow(),c=me||middle(),b=map.getBounds(),have={};w.textContent="";w.hidden=true;if(!pref.needs.length)return trail();
 all().forEach(function(r){have[r.pid]=1});function near(l){return l.slice().sort(function(x,y){return dist(c[0],c[1],x.lat,x.lng)-dist(c[0],c[1],y.lat,y.lng)})}
 // Best first: checked in person, then staff help, then stores where public data fits. A full entrance beats a partial one, a known kiosk feature beats a bare door.
 // A store with a first few good answers stays in, unless one of them says no.
 var wheel=pref.needs.indexOf("wheel")>=0,part={},may=[];
 if(pref.needs.some(function(n){return WANT[n]})){ps.forEach(function(q){var d=shopData[q.pid];if(d&&q.fit!=="ok"&&q.fit!=="staff"&&q.fit!=="bad"&&maySuit(d,pref.needs)){part[q.pid]=q;may.push(d)}});may=may.concat(shopList.filter(function(x){return!have[x.pid]&&b.contains([x.lat,x.lng])&&maySuit(x,pref.needs)}))}
 function known(x){var f=factOf(x);return!!f&&pref.needs.every(function(n){return!WANT[n]||f.f.indexOf(WANT[n])>=0})}
 function tier(x){return(known(x)?0:2)+(wheel&&doorOf(x)!=="yes"?1:0)}
 var picks=near(ps.filter(function(x){return x.fit==="ok"})).concat(near(ps.filter(function(x){return x.fit==="staff"})));[0,1,2,3].forEach(function(n){picks=picks.concat(near(may.filter(function(x){return tier(x)===n})))});picks=picks.slice(0,8);
 var nk=pref.needs.join();if(nk!==pickN){pickN=nk;pickAt=null}var at=Math.max(0,picks.findIndex(function(x){return x.pid===pickAt})),x=picks[at],p=x&&(part[x.pid]||(x.fit?x:null)),s=x&&!x.fit?x:null,shops=shopList.filter(function(q){return!have[q.pid]&&b.contains([q.lat,q.lng])});
 if(!x){trail();var fa=farFit(c,have);if(!ps.length&&!shops.length&&!fa)return;w.className="none";w.appendChild(el("p",t("pk_none")));
  if(fa){w.appendChild(el("p",t(me?"pk_far":"pk_farm",{d:far(fa.d)}),"pkw"));w.appendChild(btn(t("pk_go"),function(){map.setView([fa.s.lat,fa.s.lng],16)},"pri"))}
  w.appendChild(el("p",t("pk_say"),"sm"));pref.needs.map(function(n){return NC[n]}).filter(function(k,i,l){return l.indexOf(k)===i}).forEach(function(k){w.appendChild(sayBtn(k))});w.hidden=false;return}
 var pt=!!(p&&s),f=s&&factOf(s),yes=p?CHECKS.filter(function(k){return p.c[k]==="yes"&&(k==="staff"||pref.needs.some(function(n){return NEEDS[n].indexOf(k)>=0}))}):[],why=(s?[t("d_"+doorOf(s))]:[t("f_"+p.fit)]).concat(yes.map(function(k){return t(k)}),f?f.f.filter(function(k){return yes.indexOf(k)<0&&pref.needs.some(function(n){return WANT[n]===k})}).map(function(k){return t("b_"+k)}):[]);
 var dm=me?" · "+far(dist(c[0],c[1],x.lat,x.lng)):"",big=document.body.classList.contains("mapbig");
 function fold(on){pref.pickf=on;savePref();if(document.body.classList.contains("mapbig"))bigMap(false);else paintPick(ps);var z=$("pick").querySelector(".tog");if(z)z.focus({preventScroll:true})}
 if(pref.pickf||big){w.className="mini";var mb=btn(null,function(){fold(false)},"tog"),mt=el("span",null,"mt");mt.append(el("b",x.name),el("small",t(s?"pk_maybe":"pk")+dm));mb.append(mt,el("span",t("x_open")));mb.setAttribute("aria-expanded","false");w.appendChild(mb);w.hidden=false;return trail(x)}
 w.className="";w.appendChild(el("p",t(s?"pk_maybe":"pk")+dm,"pkl"));w.appendChild(el("h2",x.name));w.appendChild(el("p",why.join(" · "),"pkw"));w.appendChild(el("p",(p?"✓ ":"")+t(pt?"pk_part":p?"pk_yes":"pk_no"),"sm"));
 var a=el("div",null,"acts"),n=navLink(x),go=btn(t(p||f?"see":"report"),function(){if(p)detail(p.pid);else openShop(s)});go.dataset.p=x.pid;n.classList.add("pri");a.append(n,go);w.appendChild(a);w.hidden=false;var a2=el("div",null,"pk2"),fb=btn(t("x_close"),function(){fold(true)},"tog up");fb.setAttribute("aria-expanded","true");fb.setAttribute("aria-label",t("x_close")+" "+t("pk"));w.appendChild(a2);
 if(picks.length>1){var nx=btn(t("pk_next")+" "+(at+1)+" / "+picks.length,function(){pickAt=picks[(at+1)%picks.length].pid;paintPick(ps);$("pknext").focus({preventScroll:true})});nx.id="pknext";a2.appendChild(nx)}a2.appendChild(fb);
 // The small kiosk only acts out what is known about this store.
 var acts=["low","voice","big"].filter(function(k){return pref.needs.some(function(n){return WANT[n]===k})&&(p&&p.c[k]==="yes"||f&&f.f.indexOf(k)>=0)}),key=x.pid+acts[0];
 if(pickK.key!==key){pickK={key:key,k:acts.length?kiosk3d():null};w.classList.remove("in");void w.offsetWidth;w.classList.add("in");if(pickK.k)setTimeout(pickK.k.demo,450,acts[0])}else w.classList.add("in");
 if(pickK.k)w.insertBefore(pickK.k.el,w.firstChild);trail(x)}
var NC={wheel:"c2",blind:"c3",lowv:"c3",senior:"c4"};
// Nothing fits on the screen: look further in the store list that is already loaded.
function farFit(c,have){if(!pref.needs.some(function(n){return WANT[n]}))return null;var r=null;Object.keys(tiles).forEach(function(k){tiles[k].forEach(function(s){if(have[s.pid]||!maySuit(s,pref.needs))return;var d=dist(c[0],c[1],s.lat,s.lng);if(d<1e5&&(!r||d<r.d))r={s:s,d:d}})});return r}
var pickAt=null,pickN="",pickK={},trailL=null,trailK="";
// Marks the suggested store on the map, with a straight line from where you are. Not a route: directions open in the maps app.
function trail(x){var k=x?[x.pid,here,map.getZoom()<13].join():"";if(k===trailK)return;trailK=k;if(trailL)trailL.remove();trailL=null;if(!x)return;var at=[x.lat,x.lng],g=[L.marker(at,{icon:L.divIcon({className:"halo",iconSize:[58,58]}),interactive:false,keyboard:false,zIndexOffset:-500})];
 if(here&&dist(here[0],here[1],x.lat,x.lng)<5000)g.unshift(L.polyline([here,at],{className:"tr0",interactive:false}),L.polyline([here,at],{className:"tr1",interactive:false}));trailL=L.layerGroup(g).addTo(map)}
// Lists are drawn again often. Keep keyboard and screen reader users on the same store instead of at the top of the page.
function rowOf(pid,box){return Array.from(document.querySelectorAll((box||"#v_map li")+" [data-p]")).find(function(x){return x.dataset.p===pid})}
function keepRow(fn){var a=document.activeElement,k=a&&a.dataset&&a.dataset.p,box=k&&"#"+a.closest("[id]").id;fn();if(!k||a.isConnected)return;var x=rowOf(k,box)||rowOf(k);if(x)x.focus({preventScroll:true})}
function renderList(){if(lifeOn())return lifeDraw();keepRow(drawList)}
function drawList(){var b=map.getBounds(),ps=group(all()).filter(function(p){return b.contains([p.lat,p.lng])});
 var me=hereNow();ps.forEach(function(p){p.fit=fitOf(p)});var allps=ps;var total=ps.length;
 if(me)ps.forEach(function(p){p.m=dist(me[0],me[1],p.lat,p.lng)});
 $("onlyw").hidden=!pref.needs.length;if(pref.only&&pref.needs.length)ps=ps.filter(function(p){return p.fit==="ok"||p.fit==="staff"});
 ps.sort(function(a,z){return isFav(z.pid)-isFav(a.pid)||RANK[a.fit]-RANK[z.fit]||(me?a.m-z.m:z.ts-a.ts)});
 if(shopList.length)drawRows();var bare=!total&&!$("osmw").hidden;paintPick(allps);$("placesh").hidden=$("list").hidden=bare;var box=$("list");box.textContent="";layer.clearLayers();$("count").textContent=ps.length;
 if(!ps.length){var d=el("li",null,"empty");var fresh=!total&&!shopList.length;d.appendChild(el("p",t(total?"noneok":fresh?"start":"empty")));if(fresh)d.appendChild(btn(t("me"),function(){$("me").click()},"pri"));d.appendChild(btn(t("addone"),function(){if(!touched)resetForm();show("report")}));box.appendChild(d)}
 ps.slice(0,300).forEach(function(p){
  var li=el("li"),x=btn(null,function(){detail(p.pid)},"place");x.dataset.p=p.pid;
  x.appendChild(el("span",ICON[p.fit],"badge "+p.fit)).setAttribute("aria-hidden","true");
  var m=el("span",null,"pt");m.appendChild(el("strong",p.name));if(isFav(p.pid))m.appendChild(el("span","★ "+t("faved"),"sm"));m.appendChild(el("span",t("f_"+p.fit),"st "+p.fit));
  m.appendChild(el("span",(me?far(p.m)+" · ":"")+t("reports",{n:p.n})+" · "+t("last",{d:day(p.ts)}),"sm"));x.appendChild(m);li.appendChild(x);box.appendChild(li);
  L.marker([p.lat,p.lng],{icon:L.divIcon({className:"pin "+p.fit,html:ICON[p.fit],iconSize:[34,34]}),title:p.name,alt:p.name+" "+t("f_"+p.fit)}).on("click",function(){detail(p.pid)}).addTo(layer)})}

var dot=null;
function setHere(c){here=[c.latitude,c.longitude];if(dot)dot.remove();dot=L.marker(here,{icon:L.divIcon({className:"here",iconSize:[22,22]}),interactive:false,keyboard:false,alt:t("youare")}).addTo(map)}
// Only when permission was already given: never prompt on load.
function quietLocate(){if(!navigator.permissions||!navigator.geolocation)return;navigator.permissions.query({name:"geolocation"}).then(function(p){if(p.state!=="granted")return;var moved=false;map.once("dragstart zoomstart",function(){moved=true});
 where().then(function(c){setHere(c);if(!moved&&view==="map"&&!document.querySelector("dialog[open]"))map.setView(here,16);renderList();if(!moved){if(lifeOn())lifeLoad(true);else autoShops()}}).catch(function(){})}).catch(function(){})}

/* OpenStreetMap lookups */
async function getJSON(u,o){var a=new AbortController(),k=setTimeout(function(){a.abort()},15000);try{var r=await fetch(u,Object.assign({signal:a.signal},o||{}));if(!r.ok)throw Error(r.status);return await r.json()}finally{clearTimeout(k)}}
var near={};
// Returns [{n: name, d: detail, la, lo}], best match first.
async function find(q){var b=map.getBounds(),out;
 try{var r=await getJSON("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language="+BCP[pref.lang]+"&viewbox="+[b.getWest(),b.getNorth(),b.getEast(),b.getSouth()].join()+"&q="+encodeURIComponent(q));
  out=r.map(function(x){var p=String(x.display_name||q).split(", ");return{n:x.name||p[0],d:p.slice(1).join(", "),la:+x.lat,lo:+x.lon}})}
 catch(e){var c=map.getCenter(),p=await getJSON("https://photon.komoot.io/api/?limit=5&lat="+c.lat.toFixed(3)+"&lon="+c.lng.toFixed(3)+"&q="+encodeURIComponent(q));
  out=(p.features||[]).map(function(f){var o=f.properties||{};return{n:o.name||o.street||q,d:[o.street,o.district,o.city,o.country].filter(Boolean).join(", "),la:+f.geometry.coordinates[1],lo:+f.geometry.coordinates[0]}})}
 return out.filter(function(x,i){return isFinite(x.la)&&isFinite(x.lo)&&out.findIndex(function(y){return y.n===x.n&&dist(x.la,x.lo,y.la,y.lo)<100})===i})}
function noRes(){$("res").hidden=true;$("res").textContent=""}
function goTo(x){noRes();life.hold=Date.now();map.setView([x.la,x.lo],lifeOn()?16:17,{animate:false});if(lifeOn())lifeLoad(true);else autoShops()}
$("q").oninput=noRes;
// Same rule as fetch_stores.py: keep the branch, or every store of a chain looks the same.
function nameOf(g){var l=pref.lang==="zh"?"zh-Hant":pref.lang,n=String(g["name:"+l]||g.name).slice(0,60),b=String(g["branch:"+l]||g.branch||"");return(b&&n.indexOf(b)<0?n+" "+b:n).slice(0,80)}
// Shared free services. One that answers "busy" is left alone for a while, longer each time, instead of being asked again at once.
var OSMH=["https://overpass-api.de/api/interpreter","https://overpass.private.coffee/api/interpreter"],rested={};
async function osmAsk(q){var last=Error("busy");for(var i=0;i<OSMH.length;i++){var h=OSMH[i],r=rested[h]||{n:0,t:0};if(Date.now()<r.t)continue;try{var j=await getJSON(h,{method:"POST",body:new URLSearchParams({data:q})});delete rested[h];return j}catch(e){last=e;if(/^(403|429|5\d\d)$/.test(e.message))rested[h]={n:r.n+1,t:Date.now()+Math.min(18e5,3e4*Math.pow(2,r.n))}}}throw last}
async function nearby(area){var q='[out:json][timeout:20];nwr["amenity"~"^(fast_food|restaurant|cafe|food_court|cinema)$"]["name"]'+area+";out center 150;";
 var j=near[q];if(!j)j=near[q]=await osmAsk(q);
 return(j.elements||[]).map(function(e){var c=e.center||e,g=e.tags||{};if(typeof c.lat!=="number"||e.type==="relation")return null;
  return{pid:(e.type==="way"?"w":"n")+e.id,name:nameOf(g),lat:c.lat,lng:c.lon,door:g.wheelchair,b:BRANDS[g["brand:wikidata"]]}}).filter(Boolean)}
var popped={},shopList=[],SK="kioskreach-shops",DR={yes:0,limited:1,unk:2,no:3};
function shopShown(s){return!pref.only||!pref.needs.length||maySuit(s,pref.needs)}
function doorOf(s){return/^(yes|limited|no)$/.test(s.door)?s.door:"unk"}
function renderShops(){keepRow(drawRows)}
function drawRows(){var have={};all().forEach(function(r){have[r.pid]=1});var me=hereNow(),c=me||middle(),wheel=pref.needs.indexOf("wheel")>=0;
 var near0=shopList.filter(function(s){return!have[s.pid]&&map.getBounds().contains([s.lat,s.lng])}),l=near0.filter(shopShown);l.forEach(function(s){s.m=dist(c[0],c[1],s.lat,s.lng)});
 function r(s){return DR[doorOf(s)]}
 l.sort(function(a,b){return promised(b,pref.needs)-promised(a,pref.needs)||(wheel?r(a)-r(b):0)||a.m-b.m});$("osmw").hidden=!near0.length;var u=$("osm");u.textContent="";if(near0.length&&!l.length)u.appendChild(el("li",t("noneok"),"none"));
 var cut=l.length>7&&!rowsOpen?5:30,ot=$("osmt"),rest=Math.min(l.length,30)-5;ot.hidden=l.length<=7;tog(ot,rowsOpen,rowsOpen?t("x_close"):t("more_n",{n:rest}));l.slice(0,cut).forEach(function(s){var li=el("li"),x=btn(null,function(){openShop(s)},"place"),m=el("span",null,"pt"),d=doorOf(s),f=factOf(s);x.dataset.p=s.pid;m.appendChild(el("strong",s.name));
  m.appendChild(el("span",(me?far(s.m)+" · ":"")+t("d_"+d),"sm"));if(f)m.appendChild(el("span",f.f.map(function(k){return t("b_"+k)}).join(" · "),"bf"));x.appendChild(m);x.appendChild(el("span",t(f?"see":"report"),"go"));li.appendChild(x);u.appendChild(li)})}
// Keep looked-up stores for 7 days so opening the map again shows them at once.
function keepShops(){try{localStorage.setItem(SK,JSON.stringify({t:Date.now(),l:shopList.slice(-400)}))}catch(e){}}
function savedShops(){var x=read(SK);if(!x||!Array.isArray(x.l)||!(Date.now()-x.t<7*864e5))return[];return x.l.filter(function(s){return s&&PID.test(s.pid)&&typeof s.name==="string"&&typeof s.lat==="number"&&typeof s.lng==="number"})}
// Store list shipped with the site (dev/fetch_stores.py). Missing files just mean fewer stores.
var tiles={},tileIndex=null;
async function tileShops(){if(lifeOn()||map.getZoom()<11)return;try{
 if(!tileIndex)tileIndex=getJSON("data/index.json").then(function(x){return Array.isArray(x.tiles)?x.tiles:[]}).catch(function(){tileIndex=null;return[]});
 var ix=await tileIndex,b=map.getBounds(),ks=[],a,o;for(a=Math.floor(b.getSouth()/5);a<=Math.floor(b.getNorth()/5);a++)for(o=Math.floor(b.getWest()/5);o<=Math.floor(b.getEast()/5);o++)if(ix.indexOf(a+"_"+o)>=0)ks.push(a+"_"+o);
 await Promise.all(ks.slice(0,4).map(async function(k){if(!tiles[k])tiles[k]=(await getJSON("data/"+k+".json")).map(function(r){return{pid:r[0],name:String(r[1]),lat:+r[2],lng:+r[3],door:{y:"yes",l:"limited",n:"no"}[r[4]],b:r[5],t:1}}).filter(function(s){return PID.test(s.pid)&&isFinite(s.lat)&&isFinite(s.lng)})}));
 b=map.getBounds();var c=map.getCenter(),have={};shopList.forEach(function(s){have[s.pid]=1});
 var l=[];ks.forEach(function(k){(tiles[k]||[]).forEach(function(s){if(!have[s.pid]&&b.contains([s.lat,s.lng]))l.push(s)})});
 if(l.length){l.sort(function(x,y){return dist(c.lat,c.lng,x.lat,x.lng)-dist(c.lat,c.lng,y.lat,y.lng)});drawShops(l.slice(0,500));renderList()}else if($("pick").hidden||$("pick").className==="none")renderList()}catch(e){}}
async function autoShops(){if(lifeOn()||map.getZoom()<14||navigator.onLine===false)return;var b=map.getBounds();if(shopList.filter(function(s){return!s.t&&b.contains([s.lat,s.lng])}).length>4)return;
 try{var l=await nearby("("+[b.getSouth(),b.getWest(),b.getNorth(),b.getEast()].map(function(x){return x.toFixed(4)}).join()+")");if(l.length){drawShops(l);renderList()}}catch(e){}}
// A store nobody has reported yet: show what is known, then offer to report.
function openShop(s){var f=factOf(s);if(!f)return startReport(s);sheet=s.pid;var d=$("dlg"),b=$("dbody");b.textContent="";var h=el("h2",s.name);h.tabIndex=-1;b.appendChild(h);b.appendChild(el("p",t("noyet"),"sm"));b.appendChild(brandBox(f));
 b.appendChild(el("p",t("d_"+doorOf(s)),"sm"));var a=el("div",null,"acts");a.appendChild(btn(t("report"),function(){d.close();startReport(s)},"pri"));a.appendChild(navLink(s));b.appendChild(a);openDlg(d);d.scrollTop=0;h.focus({preventScroll:true})}
// With a 3D kiosk that acts out each feature when its button is tapped.
function brandBox(f){var x=el("section",null,"brand"),u=el("ul"),k3=kiosk3d(),bs=[];x.appendChild(el("h3",t("br")));x.appendChild(k3.el);
 f.f.forEach(function(k){var l=el("li"),b=btn(t("b_"+k),function(){k3.demo(k);bs.forEach(function(z){z.setAttribute("aria-pressed",z===b)})},"demo");b.setAttribute("aria-pressed","false");bs.push(b);l.appendChild(b);u.appendChild(l)});x.appendChild(u);
 setTimeout(function(){if(k3.cur()==="all"&&!k3.moved()&&x.isConnected)bs[0].click()},700);if(f.tip)x.appendChild(el("p",t(f.tip)));
 var p=el("p",t(f.scope)+" ","sm"),a=el("a",t("srcl")+(f.d?" ("+f.d+")":""));a.href=f.u;a.target="_blank";a.rel="noopener";p.appendChild(a);x.appendChild(p);return x}
function navLink(p){var g=el("a",t("nav"),"btn");g.href="https://www.google.com/maps/dir/?api=1&destination="+p.lat+","+p.lng;g.target="_blank";g.rel="noopener";return g}
function drawShops(list){var seen={};list.forEach(function(s){seen[s.pid]=1;shopData[s.pid]=s});shopList=shopList.filter(function(s){return!seen[s.pid]}).concat(list).slice(-1500);clearTimeout(keepShops.t);keepShops.t=setTimeout(keepShops,800);renderShops();pins();freshVerdict()}
// Only the pins in and just around the view exist, and only the ones that changed are touched. Crowded ones share a number.
var pinned={};
function pins(){if(lifeOn())return;var z=map.getZoom(),b=map.getBounds().pad(.25),have={},want={},groups=[];all().forEach(function(r){have[r.pid]=1});
 shopList.forEach(function(s){if(have[s.pid]||!shopShown(s)||!b.contains([s.lat,s.lng]))return;if(z>=16){want["s"+s.pid]=[s];return}var p=map.project([s.lat,s.lng],z),near=groups.find(function(q){return Math.abs(q.x-p.x)<50&&Math.abs(q.y-p.y)<50});if(near)near.l.push(s);else groups.push({x:p.x,y:p.y,l:[s]})});
 groups.forEach(function(q){var c=q.l;if(c.length<3)c.forEach(function(s){want["s"+s.pid]=[s]});else{want["c"+z+"_"+c[0].pid+"_"+c.length]=c;c.at=map.unproject([q.x,q.y],z)}});
 Object.keys(pinned).forEach(function(k){if(!want[k]){pinned[k].remove();delete pinned[k]}});
 Object.keys(want).forEach(function(k){if(pinned[k])return;var c=want[k],s=c[0];
  if(k[0]==="s"){pinned[k]=L.marker([s.lat,s.lng],{icon:L.divIcon({className:"shop"+(factOf(s)?" has":"")+(popped[s.pid]?"":" pop"),iconSize:[28,28]}),title:s.name,alt:s.name}).on("click",function(){openShop(s)}).addTo(shops);popped[s.pid]=1;return}
  var bb=L.latLngBounds(c.map(function(x){return[x.lat,x.lng]})),n=t("clus",{n:c.length});
  pinned[k]=L.marker(c.at,{icon:L.divIcon({className:"clus",html:String(c.length),iconSize:[40,40]}),title:n,alt:n}).on("click",function(){map.setView(bb.getCenter(),Math.min(17,Math.max(z+2,map.getBoundsZoom(bb.pad(.2)))))}).addTo(shops)})}
async function busy(b,fn){if(b.disabled)return;var o=b.textContent,had=document.activeElement===b;b.disabled=true;document.body.classList.add("busy");b.textContent=t("loading");try{await fn()}catch(e){say(e&&e.geo?t("geo"):t("neterr"))}b.disabled=false;document.body.classList.remove("busy");b.textContent=t(b.dataset.t)||o;/* a disabled button drops the focus */if(had&&document.activeElement===document.body)b.focus({preventScroll:true})}
function where(){return new Promise(function(ok,no){if(!navigator.geolocation)return no({geo:1});navigator.geolocation.getCurrentPosition(function(p){ok(p.coords)},function(){no({geo:1})},{enableHighAccuracy:true,timeout:15000})})}
$("load").onclick=function(){if(lifeOn()){if(map.getZoom()<14)map.setView(map.getCenter(),14,{animate:false});return busy(this,function(){return lifeLoad(true)}).then(lifeDraw)}if(map.getZoom()<12)return say(t("zoom"));if(map.getZoom()<15)map.setView(map.getCenter(),15,{animate:false});busy(this,async function(){var b=map.getBounds(),l=await nearby("("+[b.getSouth(),b.getWest(),b.getNorth(),b.getEast()].map(function(x){return x.toFixed(5)}).join()+")");drawShops(l);say(l.length?t("found",{n:l.length}):t("nofound"))})};
// Stores around a point. The public lookup is often busy, so the store list shipped with the site is read too: when that has stores here, wait 6 seconds at most and do not fail.
async function around(la,lo,m,dg){function known(){return shopList.filter(function(s){return dist(la,lo,s.lat,s.lng)<=m})}
 var live=nearby("(around:"+m+","+la.toFixed(dg)+","+lo.toFixed(dg)+")").then(function(l){drawShops(l);return l});live.catch(function(){});
 await Promise.race([tileShops(),live.catch(function(){return new Promise(function(){})})]);
 var add=[],have={};shopList.forEach(function(s){have[s.pid]=1});Object.keys(tiles).forEach(function(k){tiles[k].forEach(function(s){if(!have[s.pid]&&dist(la,lo,s.lat,s.lng)<=m)add.push(s)})});if(add.length)drawShops(add);
 try{await(known().length?Promise.race([live,new Promise(function(k){setTimeout(k,6000)})]):live)}catch(e){if(!known().length)throw e}return known()}
$("me").onclick=function(){busy(this,async function(){var c=await where();setHere(c);life.hold=Date.now();map.setView(here,lifeOn()?16:17);if(lifeOn()){await lifeLoad(true);return lifeDraw()}renderList();var l=await around(here[0],here[1],300,4);say(l.length?t("found",{n:l.length}):t("nofound"))})};
$("sf").onsubmit=function(e){e.preventDefault();var q=$("q").value.trim();if(!q)return;if(lifeOn()){var ck=catFor(q);if(ck){noRes();$("q").value="";life.cat=null;lifeCat(ck);$("lh").scrollIntoView({block:"nearest"});return}}busy($("go"),async function(){
 noRes();var r=await find(q);if(!r.length)return say(t("nofound"));if(r.length===1)return goTo(r[0]);
 var u=$("res");r.forEach(function(x){var li=el("li"),b=btn(null,function(){goTo(x);$("q").value=x.n;$("go").focus({preventScroll:true})},"place"),m=el("span",null,"pt");m.append(el("strong",x.n),el("span",(here?far(dist(here[0],here[1],x.la,x.lo))+" · ":"")+x.d,"sm"));b.appendChild(m);li.appendChild(b);u.appendChild(li)});u.hidden=false;u.querySelector("button").focus({preventScroll:true})})};

/* report form */
var rk=null;
CHECKS.forEach(function(k){var f=el("fieldset",null,"q"),g=el("legend");g.dataset.t=k;f.appendChild(g);var hp=el("p",null,"sm hint");hp.dataset.t="q_"+k;hp.id="q_"+k;f.appendChild(hp);f.setAttribute("aria-describedby",hp.id);var w=el("div",null,"seg");
 ["yes","no","unk"].forEach(function(v){var l=el("label"),i=el("input");i.type="radio";i.name="c_"+k;i.value=v;i.defaultChecked=v==="unk";var s=el("span");s.dataset.t=v;l.append(i,s);w.appendChild(l)});f.appendChild(w);$("checks").appendChild(f)});
function radio(k,v){document.querySelector('input[name="c_'+k+'"][value="'+v+'"]').checked=true;if(rk)syncK()}
/* 3D kiosk beside the questions */
rk=kiosk3d(); var cq="low",asked={},chip={};
(function(){var st=$("kstage"),L=el("div",null,"kc"),R=el("div",null,"kc");st.append(L,rk.el,R);
 CHECKS.forEach(function(k,i){var b=btn(null,function(){pickQ(k)},"kchip");b.id="k_"+k;b.append(el("span"),el("b"));(i<4?L:R).appendChild(b);chip[k]=b});
 var lf=$("checks").firstChild;lf.insertBefore($("hbox"),lf.querySelector(".seg"));
 $("checks").addEventListener("click",function(e){var f=e.target.closest("fieldset");if(!f||!e.detail||e.target.type!=="radio")return;var k=e.target.name.slice(2);asked[k]=1;if(!pref.list)setTimeout(function(){if(cq===k)nextQ()},420)});
 $("checks").addEventListener("change",syncK);
 rk.focus("low");
 $("lay").onclick=function(){pref.list=!pref.list;savePref();layQ()}})();
function ansOf(){var c={};CHECKS.forEach(function(k){c[k]=document.querySelector('input[name="c_'+k+'"]:checked').value});return c}
function syncK(){var c=ansOf(),n=CHECKS.filter(function(k){return c[k]!=="unk"}).length;$("k3tip").textContent=n?t("ansn",{n:n}):t("drag");$("k3bar").style.transform="scaleX("+n/8+")";rk.paint(c);CHECKS.forEach(function(k){var b=chip[k];b.className="kchip "+c[k];b.firstChild.textContent={yes:"✓",no:"✕",unk:""}[c[k]];b.lastChild.textContent=t("p_"+k);b.setAttribute("aria-label",t("p_"+k)+" "+t(c[k]));if(k===cq)b.setAttribute("aria-current","true");else b.removeAttribute("aria-current")})}
function layQ(){$("checks").classList.toggle("one",!pref.list);$("lay").textContent=t(pref.list?"onebyone":"listall");CHECKS.forEach(function(k,i){$("checks").children[i].classList.toggle("cur",k===cq)});syncK()}
function pickQ(k){var had=$("checks").contains(document.activeElement);cq=k;rk.focus(k);layQ();var f=$("checks").children[CHECKS.indexOf(k)];if(pref.list)return f.scrollIntoView({block:"center"});if(had)f.querySelector("input:checked").focus({preventScroll:true});
 // Tapping a part must bring its question into sight, not leave it behind the bottom bar.
 f.scrollIntoView({block:"nearest",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})}
function nextQ(){var i=CHECKS.indexOf(cq),n=CHECKS.slice(i+1).concat(CHECKS.slice(0,i)).find(function(k){return!asked[k]});if(n)pickQ(n);else{rk.focus("all");$("save").scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})}}
function resetK(){asked={};cq="low";rk.focus("low");rk.height(REACH);$("hr").value=REACH;layQ()}
$("hr").oninput=function(){$("h").value=this.value;$("h").onchange()};
function setDraft(s){draft={lat:s.lat,lng:s.lng,pid:s.pid||null};if(s.name)$("name").value=s.name;showPos();
 if(pickM)pickM.remove();pickM=L.marker([s.lat,s.lng],{icon:L.divIcon({className:"pick",iconSize:[26,26]}),interactive:false}).addTo(map)}
function showPos(){$("pos").textContent=draft.lat==null?t("nopos"):draft.lat.toFixed(5)+", "+draft.lng.toFixed(5)}
// Opening the camera can make a phone drop the page, so keep the unsent form for this tab.
var DK="kioskreach-draft",touched=false;
function answer(k){return document.querySelector('input[name="c_'+k+'"]:checked').value}
function snap(){var c={};CHECKS.forEach(function(k){c[k]=answer(k)});return{d:draft,n:$("name").value,h:$("h").value,c:c}}
function saveDraft(){touched=true;try{sessionStorage.setItem(DK,JSON.stringify(snap()))}catch(e){}}
function loadDraft(){var s;try{s=JSON.parse(sessionStorage.getItem(DK))}catch(e){}if(s&&s.d&&s.c)fillForm(s)}
function fillForm(s){touched=true;
 if(typeof s.d.lat==="number"&&typeof s.d.lng==="number"){setDraft({lat:s.d.lat,lng:s.d.lng,pid:PID.test(s.d.pid)?s.d.pid:null});draft.seen=s.d.seen===true}
 $("name").value=String(s.n||"").slice(0,80);$("h").value=+s.h||"";if(+s.h){$("hr").value=+s.h;rk.height(+s.h)}CHECKS.forEach(function(k){if(["yes","no","unk"].indexOf(s.c[k])>=0)radio(k,s.c[k])});show("report")}
$("form").addEventListener("input",saveDraft);$("form").addEventListener("change",saveDraft);$("photo").addEventListener("click",saveDraft);
function resetForm(){touched=false;try{sessionStorage.removeItem(DK)}catch(e){}$("form").reset();$("opt").open=false;resetK();$("hmsg").textContent="";$("near").hidden=true;draft={lat:null,lng:null,pid:null};if(pickM){pickM.remove();pickM=null}showPos()}
// True when s is where the unsent answers belong, not a different store.
function sameDraft(s){if(!touched)return false;if(draft.pid)return draft.pid===s.pid;
 if(draft.lat!=null&&dist(draft.lat,draft.lng,s.lat,s.lng)>200)return false;
 var a=norm($("name").value),b=norm(s.name||"");return!a||!b||a.indexOf(b)>=0||b.indexOf(a)>=0}
function startReport(s){var keep=sameDraft(s),was=touched&&!keep?snap():null,pic=$("photo").files;
 if(!keep)resetForm();setDraft(s);var old=s.pid&&mine.find(function(r){return r.id===pref.did+"_"+s.pid});
 if(old){CHECKS.forEach(function(k){if(answer(k)==="unk")radio(k,old.c[k])});if(old.h&&!$("h").value){$("h").value=old.h;$("hr").value=old.h;rk.height(old.h)}draft.seen=true}
 show("report");if(!$("name").value)$("name").focus();
 if(keep){saveDraft();say(t("kept"))}
 else if(was)say(t("fresh"),t("undo"),function(){resetForm();fillForm(was);$("photo").files=pic;saveDraft()})}
$("nearme").onclick=function(){busy(this,async function(){var c=await where(),l=[];setHere(c);map.setView([c.latitude,c.longitude],18);
 // The place is kept first: a failed store lookup must never cost someone their report.
 setDraft({lat:c.latitude,lng:c.longitude});
 try{l=await around(c.latitude,c.longitude,200,5)}catch(e){}
 if(!l.length){$("near").hidden=true;if($("name").value)return say(t("kept"));say(t("typename"));return setTimeout(function(){$("name").focus()},0)}
 l.sort(function(a,b){return dist(c.latitude,c.longitude,a.lat,a.lng)-dist(c.latitude,c.longitude,b.lat,b.lng)});
 var s=$("nearsel");s.textContent="";s.appendChild(el("option",t("pickstore"))).value="";l.slice(0,40).forEach(function(x){s.appendChild(el("option",x.name+" · "+Math.round(dist(c.latitude,c.longitude,x.lat,x.lng))+" m")).value=x.pid});
 $("near").hidden=false;s.focus()})};
function mineAt(pid){return mine.find(function(r){return r.id===pref.did+"_"+pid})}
$("nearsel").onchange=function(){var s=shopData[this.value];if(!s)return;setDraft(s);if(mineAt(s.pid))say(t("had"))};
$("usemap").onclick=function(){var c=map.getCenter().wrap();setDraft({lat:c.lat,lng:c.lng})};
$("name").oninput=function(){if(draft.pid&&shopData[draft.pid]&&norm(this.value)!==norm(shopData[draft.pid].name))draft.pid=null};
$("h").onchange=function(){var h=+this.value;if(!h||h<30||h>250){$("hmsg").textContent="";return}radio("low",h<=REACH?"yes":"no");$("hr").value=h;rk.height(h);$("hmsg").textContent=t(h<=REACH?"hok":"hbad",{h:h})};
function shrink(file){return new Promise(function(ok,no){if(!file)return ok(null);var u=URL.createObjectURL(file),im=new Image();
 im.onload=function(){var s=Math.min(1,640/Math.max(im.width,im.height)),c=el("canvas");c.width=im.width*s;c.height=im.height*s;c.getContext("2d").drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);ok(c.toDataURL("image/jpeg",.7))};
 im.onerror=function(){URL.revokeObjectURL(u);no()};im.src=u})}
$("form").onsubmit=async function(e){e.preventDefault();if($("save").disabled)return;var name=$("name").value.trim();
 if(!name){$("name").value="";return $("name").reportValidity()}
 if(draft.lat==null){say(t("needpos"));return $("nearme").focus()}
 var c={};CHECKS.forEach(function(k){c[k]=document.querySelector('input[name="c_'+k+'"]:checked').value});
 if(CHECKS.every(function(k){return c[k]==="unk"}))return say(t("one"));
 $("save").disabled=true;
 try{var photo;try{photo=await shrink($("photo").files[0])}catch(x){return say(t("bad"))}
 var pid=draft.pid,dup=!pid&&samePlace(group(all()),name,draft.lat,draft.lng);if(dup)pid=dup.pid;pid=pid||freePid(all(),draft.lat,draft.lng);
 var id=pref.did+"_"+pid,old=mineAt(pid),h=+$("h").value||null;
 // My earlier answers were not on screen (store picked from the list, or its name typed again): what I left open stays as it was.
 if(old&&!draft.seen){CHECKS.forEach(function(k){if(c[k]==="unk")c[k]=old.c[k]});if(!h&&c.low===old.c.low)h=old.h}
 var r=clean({id:id,pid:pid,name:name,lat:draft.lat,lng:draft.lng,c:c,h:h,ts:Date.now(),photo:photo||(old&&old.photo)});
 if(!r)return say(t("full"));
 if(cloud.on)try{await cloudPut(r);r.pub=true}catch(x){say(t("cloudfail"))}
 if(!store(merge(mine,[r])))return;
 if(!cloud.on||r.pub)say(t("saved"));if(navigator.vibrate)navigator.vibrate(15);resetForm();show("map");map.setView([r.lat,r.lng],Math.max(map.getZoom(),16));renderList();detail(pid)}
 finally{$("save").disabled=false}};

/* place detail */
function paintVerdict(p){var v=$("vb"),f=fitOf(p),s=el("p",null,"verdict "+f);if(v.dataset.f===f)return;v.dataset.f=f;v.textContent="";s.append(el("b",ICON[f]),el("span",t("f_"+f)));s.firstChild.setAttribute("aria-hidden","true");v.appendChild(s);if(f==="door")v.appendChild(el("p",t("door_w"),"warn"))}
// The store list can arrive after the sheet was opened, for example from a shared link.
function freshVerdict(){if(!$("dlg").open||!$("vb"))return;var p=group(all()).find(function(x){return x.pid===sheet});if(p)paintVerdict(p)}
function detail(pid){var p=group(all()).find(function(x){return x.pid===pid});if(!p)return;sheet=pid;var d=$("dlg"),b=$("dbody");b.textContent="";
 var h=el("h2",p.name);h.tabIndex=-1;b.appendChild(h);var vb=el("div");vb.id="vb";b.appendChild(vb);paintVerdict(p);
 b.appendChild(el("p",t("reports",{n:p.n})+" · "+t("last",{d:day(p.ts)}),"sm"));if(Date.now()-p.ts>31536e6)b.appendChild(el("p",t("old"),"warn"));
 var u=el("ul",null,"facts");var un=CHECKS.filter(function(k){return p.c[k]==="unk"});CHECKS.forEach(function(k){if(p.c[k]==="unk")return;var l=el("li",null,p.c[k]);l.append(el("span",t(k)),el("b",p.v[k][0]&&p.v[k][1]?t("yes")+" "+p.v[k][0]+" · "+t("no")+" "+p.v[k][1]:t(p.c[k])));u.appendChild(l)});
 var sd=shopData[pid];if(!factOf(sd)){var k3=kiosk3d();k3.paint(p.c);b.insertBefore(k3.el,b.children[2]);k3.el.classList.add("small")}
 if(sd&&(sd.door==="yes"||sd.door==="no")){var l=el("li",null,sd.door);l.append(el("span",t("door")),el("b",t(sd.door)));u.appendChild(l)}b.appendChild(u);if(un.length)b.appendChild(el("p",t("notyet")+un.map(function(k){return t(k)}).join(pref.lang==="zh"||pref.lang==="ja"?"、":", "),"sm"));
 // One tap to vouch for what is listed. Disputed answers are left out: the person must answer those themselves.
 var own0=mine.find(function(r){return r.id===pref.did+"_"+pid}),known=CHECKS.filter(function(k){return p.c[k]==="yes"||p.c[k]==="no"});
 if(known.length&&(!own0||Date.now()-own0.ts>7*864e5))b.appendChild(btn(t("same"),async function(){var x=this;x.disabled=true;var c={};CHECKS.forEach(function(k){c[k]=known.indexOf(k)>=0?p.c[k]:own0?own0.c[k]:"unk"});
  var r=clean({id:pref.did+"_"+pid,pid:pid,name:p.name,lat:p.lat,lng:p.lng,c:c,h:own0?own0.h:null,ts:Date.now(),photo:own0&&own0.photo});
  if(cloud.on)try{await cloudPut(r);r.pub=true}catch(e){say(t("cloudfail"))}
  if(r&&store(merge(mine,[r]))){if(!cloud.on||r.pub)say(t("thanks"));renderList();paintMore();detail(pid)}else x.disabled=false},"wide same"));
 if(factOf(sd))b.appendChild(brandBox(factOf(sd)));
 var ph=p.reports.find(function(r){return r.photo});if(ph){var im=el("img");im.src=ph.photo;im.alt=t("photo").replace(/[（(].*/,"")+" "+p.name;b.appendChild(im)}
 if(p.n>1){var ds=el("details"),dl=el("ul",null,"hist");ds.appendChild(el("summary",t("hist")));p.reports.slice(0,20).forEach(function(r){dl.appendChild(el("li",day(r.ts)+" · "+CHECKS.filter(function(k){return r.c[k]!=="unk"}).map(function(k){return t(k)+" "+t(r.c[k])}).join(" · ")))});ds.appendChild(dl);b.appendChild(ds)}
 var a=el("div",null,"acts");a.appendChild(btn(t("update"),function(){d.close();startReport({pid:p.pid,name:p.name,lat:p.lat,lng:p.lng})},"pri"));
 a.appendChild(navLink(p));
 a.appendChild(btn(t(isFav(pid)?"unfav":"fav"),function(){var i=pref.favs.indexOf(pid);if(i<0)pref.favs.push(pid);else pref.favs.splice(i,1);savePref();this.textContent=t(i<0?"unfav":"fav");renderList()}));
 a.appendChild(btn(t("share"),function(){var base=location.href.split(/[?#]/)[0],url=location.protocol==="file:"?"":p.reports.every(function(r){return r.pub||cloud.data[r.id]})?base+"#at="+p.lat.toFixed(5)+","+p.lng.toFixed(5):base+"#s="+packShare(p.reports);
  give([p.name+" "+t("f_"+fitOf(p))].concat(CHECKS.filter(function(k){return p.c[k]!=="unk"}).map(function(k){return t(k)+" "+t(p.c[k])})).join("\n")+(url?"\n"+url:""))}));
 var miss=CHECKS.filter(function(k){return p.c[k]==="no"});
 var mo=el("details",null,"more"),mb=el("div",null,"acts");mo.append(el("summary",t("act")),mb);
 if(miss.length)mb.appendChild(btn(t("letter"),function(){var x=$("ltxt");x.value=[t("l1",{s:p.name})].concat(miss.map(function(k){return"- "+t("lack")+t(k)}),t("l2")).join("\n");openDlg($("ldlg"))}));
 var own=mine.find(function(r){return r.id===pref.did+"_"+pid});
 if(own)mb.appendChild(btn(t("del"),async function(){if(own.pub){if(!cloud.on)return say(t("cloudfail"));try{await cloudDel(pid)}catch(e){return say(t("neterr"))}}
  if(store(mine.filter(function(r){return r.id!==own.id}))){d.close();renderList();paintMore();
  say(t("deled"),t("undo"),async function(){if(own.pub)try{await cloudPut(own)}catch(e){own.pub=false;say(t("cloudfail"))}if(store(merge(mine,[own]))){renderList();paintMore()}})}},"dan"));
 if(cloud.on&&p.reports.some(function(r){return cloud.data[r.id]}))mb.appendChild(btn(t("flag"),async function(){try{await cloudFlag(pid);say(t("flagged"))}catch(e){say(t("neterr"))}}));
 b.appendChild(a);if(mb.children.length)b.appendChild(mo);openDlg(d);d.scrollTop=0;h.focus({preventScroll:true})}
async function give(s){if(navigator.share)try{return await navigator.share({text:s})}catch(e){if(e.name==="AbortError")return}copy(s)}
async function copy(s){try{await navigator.clipboard.writeText(s)}catch(e){var x=el("textarea");x.value=s;(document.querySelector("dialog[open]")||document.body).appendChild(x);x.select();document.execCommand("copy");x.remove()}say(t("copied"))}
$("lcopy").onclick=function(){copy($("ltxt").value)};
document.querySelectorAll("[data-close]").forEach(function(b){b.onclick=function(){b.closest("dialog").close()}});

/* help card */
// Remembered for travellers. null means: same as the app language.
var cardLang=LANGS.indexOf(pref.cl)<0?pref.lang:pref.cl;
function keepCl(){pref.cl=cardLang===pref.lang?null:cardLang;savePref()}
// Shows my words, and under them what staff will see when that is another language.
function sayBtn(k){var x=btn(null,function(){sayCard(k)},"say");x.appendChild(icon(CIC[k]));var tx=el("span",null,"sx");x.appendChild(tx);tx.appendChild(el("span",t(k)));if(cardLang!==pref.lang){var o=el("small",t(k,null,cardLang));o.lang=BCP[cardLang];tx.appendChild(o)}return x}
function paintCards(){var s=$("cl");s.textContent="";LANGS.forEach(function(l){s.appendChild(el("option",LNAME[l])).value=l});s.value=cardLang;
 var b=$("cards");b.textContent="";["c1","c2","c3","c4","c5"].forEach(function(k){b.appendChild(sayBtn(k))})}
$("cl").onchange=function(){cardLang=this.value;keepCl();paintCards();renderList()};
$("speak").onclick=function(){var y=window.speechSynthesis;if(!y)return say(t("nospeak"));var lg=BCP[said?pref.lang:cardLang],pre=lg.slice(0,2),v=y.getVoices(),m=v.filter(function(x){return x.lang.slice(0,2)===pre});
 if(v.length&&!m.length)return say(t("nospeak"));y.cancel();var u=new SpeechSynthesisUtterance(said?t(said):bigText);u.lang=lg;u.rate=.9;var best=m.find(function(x){return x.lang.replace("_","-")===lg})||m[0];if(best)u.voice=best;y.speak(u)};
function big(s,multi){openBig(s,multi)}
function sayCard(k){openBig(t(k,null,cardLang))}
/* The big card: words as large as the screen allows, the screen stays on, and staff can answer with one tap in the reader's own language. */
var said=null,bigText="",wake=null;
function openBig(s,multi){said=null;bigText=s;$("cdlg").classList.toggle("multi",!!multi);paintBig();openDlg($("cdlg"));fitBig();if(navigator.wakeLock)navigator.wakeLock.request("screen").then(function(w){if($("cdlg").open)wake=w;else w.release()}).catch(function(){})}
function paintBig(){var d=$("cdlg"),r=$("rep");d.classList.toggle("reply",!!said);$("bigh").hidden=!said;$("bigh").textContent=t("rp_s");$("big").textContent=said?t(said):bigText;$("big").lang=BCP[said?pref.lang:cardLang];r.textContent="";
 if(said){r.appendChild(btn(t("rp_b"),function(){said=null;paintBig();fitBig();$("rep").querySelector("button").focus({preventScroll:true})},"wide"));return}
 r.lang=BCP[cardLang];r.appendChild(el("p",t("rp_h",null,cardLang)));var w=el("div",null,"rps");r.appendChild(w);["rp1","rp2","rp3"].forEach(function(k){w.appendChild(btn(t(k,null,cardLang),function(){said=k;if(window.speechSynthesis)speechSynthesis.cancel();if(navigator.vibrate)navigator.vibrate([40,60,40]);paintBig();fitBig();$("rep").querySelector("button").focus({preventScroll:true});if(pref.needs.indexOf("blind")>=0&&window.speechSynthesis)$("speak").click()}))})}
function fitBig(){var d=$("cdlg"),b=$("big");if(!d.open)return;var lo=24,hi=Math.min(150,innerHeight*.4,Math.max(60,innerWidth*.19)),m;function ok(){return d.scrollHeight<=d.clientHeight+1&&b.scrollWidth<=b.clientWidth+1}while(hi-lo>1){m=(lo+hi)/2;b.style.fontSize=m+"px";if(ok())lo=m;else hi=m}b.style.fontSize=Math.floor(lo)+"px"}
addEventListener("resize",fitBig)
var OK="kioskreach-order",o0=read(OK);
if(o0&&typeof o0==="object"){$("oi").value=String(o0.i||"").slice(0,400);$("own").value=String(o0.w||"").slice(0,200);["oh","op"].forEach(function(k){$(k).value=o0[k]||"";if($(k).selectedIndex<0)$(k).value=""})}
$("ownf").oninput=$("ordf").onchange=$("ordf").oninput=function(){try{localStorage.setItem(OK,JSON.stringify({i:$("oi").value,oh:$("oh").value,op:$("op").value,w:$("own").value}))}catch(e){}};
$("ordf").onsubmit=function(e){e.preventDefault();var l=$("oi").value.split("\n").map(function(x){return x.trim()}).filter(Boolean);if(!l.length)return $("oi").focus();
 big([t("o_lead",null,cardLang)].concat(l,[$("oh").value,$("op").value].filter(Boolean).map(function(k){return t(k,null,cardLang)})).join("\n"),true)};
$("signb").onclick=function(){var s=$("sign");s.textContent="";[pref.lang].concat(LANGS.filter(function(l){return l!==pref.lang})).forEach(function(l,i){var p=el(i?"p":"h1",t("sg",null,l));p.lang=BCP[l];s.appendChild(p)});s.appendChild(el("small","點得到 KioskReach"));window.print()};
$("ownf").onsubmit=function(e){e.preventDefault();var s=$("own").value.trim();if(s)big(s)};
$("cdlg").addEventListener("close",function(){if(wake){wake.release().catch(function(){});wake=null}if(window.speechSynthesis)speechSynthesis.cancel()});

/* settings and data */
function file(name,type,s){var a=el("a");a.href=URL.createObjectURL(new Blob([s],{type:type}));a.download=name;a.click();setTimeout(function(){URL.revokeObjectURL(a.href)},2000)}
$("expj").onclick=function(){file("kioskreach.json","application/json",JSON.stringify(mine,null,1))};
$("expc").onclick=function(){file("kioskreach.csv","text/csv",csv(group(mine)))};
$("shareall").onclick=function(){var o=mine.filter(function(r){return r.id.indexOf(pref.did+"_")===0}).sort(function(a,b){return b.ts-a.ts});if(!o.length)return say(t("noown"));give(t("tag")+"\n"+location.href.split(/[?#]/)[0]+"#s="+packShare(o))};
$("impb").onclick=function(){$("imp").click()};
$("imp").onchange=async function(){var f=this.files[0];this.value="";if(!f)return;try{var j=JSON.parse(await f.text());if(!Array.isArray(j))throw 0;var g=j.map(clean).filter(Boolean);if(!g.length)throw 0;g.forEach(function(r){if(r.id.indexOf(pref.did+"_"))delete r.pub});if(store(merge(mine,g))){say(t("imped",{n:g.length}));renderList();paintMore()}}catch(e){say(t("impbad"))}};
function unpub(){return mine.filter(function(r){return!r.pub&&r.id.indexOf(pref.did+"_")===0})}
$("upload").onclick=function(){busy(this,async function(){try{for(var r of unpub()){await cloudPut(r);r.pub=true}say(t("saved"))}finally{store(mine);setTimeout(paintMore,0)}})};
function paintMore(){var n=unpub().length;$("upload").hidden=!cloud.on||!n;$("upload").textContent=t("upload",{n:n});document.querySelectorAll(".mode").forEach(function(e){e.textContent=t(cloud.on?"cloud":"local")})}
LANGS.forEach(function(l){$("lang").appendChild(el("option",LNAME[l])).value=l});
$("lang").onchange=function(){if(cardLang===pref.lang)cardLang=this.value;pref.lang=this.value;keepCl();paint()};
$("size").onchange=function(){pref.size=+this.value;savePref();look()};$("hc").onchange=function(){pref.hc=this.checked;savePref();look()};
var DM=matchMedia("(prefers-color-scheme: dark)");if(DM.addEventListener)DM.addEventListener("change",look);
$("theme").onchange=function(){pref.theme=this.value;savePref();look()};
function net(){$("off").hidden=navigator.onLine!==false}addEventListener("online",net);addEventListener("offline",net);net();
function look(){var h=document.documentElement;h.dataset.size=pref.size;h.classList.toggle("hc",pref.hc);h.classList.toggle("dark",!pref.hc&&(pref.theme==="dark"||(pref.theme!=="light"&&DM.matches)));if(map)setTimeout(function(){map.invalidateSize()},50)}
var view=null,scrolls={},sheet=null;
// Pull a sheet down by its top to close it, as in phone apps.
["dlg","ldlg"].forEach(function(id){var d=$(id),y0=null,dy=0;d.querySelector(".grab").addEventListener("pointerdown",function(e){y0=e.clientY;dy=0;this.setPointerCapture(e.pointerId);d.style.transition="none"});
 d.querySelector(".grab").addEventListener("pointermove",function(e){if(y0==null)return;dy=Math.max(0,e.clientY-y0);d.style.transform="translateY("+dy+"px)"});
 ["pointerup","pointercancel"].forEach(function(n){d.querySelector(".grab").addEventListener(n,function(){if(y0==null)return;y0=null;d.style.transition="";d.style.transform="";if(dy>90)d.close()})})});
// The row that opened a store sheet may have been drawn again meanwhile.
$("dlg").addEventListener("close",function(){var a=document.activeElement,x=view==="map"&&(a===document.body||a.tagName==="H2"||this.contains(a))&&rowOf(sheet);if(x)x.focus({preventScroll:true})});
function openDlg(d){if(d.open)return;d.showModal();history.pushState({v:view,dlg:d.id},"")}
document.querySelectorAll("dialog").forEach(function(d){d.addEventListener("close",function(){if(history.state&&history.state.dlg===d.id)history.back()});
 d.addEventListener("click",function(e){if(e.target!==d)return;var r=d.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)d.close()})});
addEventListener("popstate",function(e){var s=e.state;if(!s)return;document.querySelectorAll("dialog[open]").forEach(function(d){if(d.id!==s.dlg&&!(s.dlg&&d.id==="dlg"))d.close()});if(s.v&&s.v!==view)show(s.v,true)});
function show(v,back){if(v!=="map"&&document.body.classList.contains("mapbig")){document.body.classList.remove("mapbig");paintFold()}var a=document.activeElement,from=a&&a.closest("main>section");if(v!==view){if(view)scrolls[view]=scrollY;if(!back)history[view===null||(history.state&&history.state.dlg)?"replaceState":"pushState"]({v:v},"");view=v}
 document.querySelectorAll("main>section").forEach(function(s){s.hidden=s.id!=="v_"+v});document.querySelectorAll("nav button").forEach(function(b){if(b.dataset.v===v)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")});window.scrollTo(0,v==="report"?0:scrolls[v]||0);if(v==="map"&&map)map.invalidateSize();
 // The pressed button is now hidden: continue at the heading of the new page, not at the top.
 if(from&&from.hidden){var h=Array.from(document.querySelectorAll("#v_"+v+" h2")).find(function(x){return x.offsetParent});if(h){h.tabIndex=-1;h.focus({preventScroll:true})}}}
document.querySelectorAll("nav button").forEach(function(b){b.onclick=function(){if(b.dataset.v===view)window.scrollTo({top:0});show(b.dataset.v)}});
var NIC={wheel:"M10 4.500a1.500 1.500 0 1 0 0 .01M10 8v6h5l2.500 5M10 10.500h4M8 11.500a4.800 4.800 0 1 0 6 6.500",blind:"M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6zM5 20L19 4",lowv:"M3 18L8 6l5 12M4.700 14h6.600M15 18l3-7 3 7M16 15.800h4",senior:"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2"};
function icon(d){var v=document.createElementNS("http://www.w3.org/2000/svg","svg"),p=document.createElementNS("http://www.w3.org/2000/svg","path");v.setAttribute("viewBox","0 0 24 24");v.setAttribute("class","ic");v.setAttribute("aria-hidden","true");p.setAttribute("d",d);v.appendChild(p);return v}
var CIC={c1:"M6 3h9v18H6zM9 7h3M9 10.500h3M17.500 9l4 4M21.500 9l-4 4",c2:"M12 21V9M7 13.500L12 8.500l5 5M5 4h14",c3:"M4 9.500v5h3.500L12 19V5L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11",c4:"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2",c5:"M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19zM14 6.500L17.500 10"};
/* start panel */
var hero=null;function heroPlay(){if(!hero){hero=kiosk3d();$("hk").appendChild(hero.el);var at=0;hero.el.addEventListener("pointerdown",function(e){at=e.clientX});hero.el.addEventListener("click",function(e){if(Math.abs(e.clientX-at)<6)hero.story()})}hero.story()}
var finding=false;
function startSeen(){pref.seen=true;savePref();$("start").hidden=true;if(map)map.invalidateSize()}
$("st1").onclick=function(){startSeen();needOpen=true;paintFold();finding=true;window.scrollTo(0,0);$("needs").classList.add("call");$("needs").querySelector("button").focus({preventScroll:true});say(t("st_first"))};
$("st2").onclick=function(){startSeen();show("card")};$("st3").onclick=function(){startSeen();resetForm();show("report")};
$("again").onclick=function(){pref.seen=false;savePref();$("start").hidden=false;show("map");heroPlay();window.scrollTo(0,0)};
function paintNeeds(){var b=$("needs");b.textContent="";Object.keys(NEEDS).forEach(function(n){var x=btn(t(n),function(){var i=pref.needs.indexOf(n);if(i<0)pref.needs.push(n);else pref.needs.splice(i,1);savePref();x.setAttribute("aria-pressed",i<0);b.classList.remove("call");paintFold();renderList();pins();if(finding&&i<0){finding=false;say.k++;try{$("toast").hidePopover()}catch(e){}$("toast").style.display="";if(!here)$("me").click()}});x.setAttribute("aria-pressed",pref.needs.indexOf(n)>=0);x.insertBefore(icon(NIC[n]),x.firstChild);b.appendChild(x)})}
/* Folding: whatever is put away leaves a labelled handle, so nothing disappears without a sign. */
var needOpen=!pref.needs.length||!pref.seen,rowsOpen=false;
function tog(b,open,txt){b.textContent=txt;b.classList.toggle("up",open);b.setAttribute("aria-expanded",open)}
function paintFold(){$("needt").hidden=!pref.needs.length;if(!pref.needs.length)needOpen=true;$("needs").hidden=!needOpen;tog($("needt"),needOpen,needOpen?t("x_close"):pref.needs.map(function(n){return t(n)}).join(/zh|ja/.test(pref.lang)?"、":", ")+" · "+t("x_edit"));$("needt").setAttribute("aria-label",t("need")+" "+$("needt").textContent);
 var g=document.body.classList.contains("mapbig");tog($("mapt"),g,t(g?"map_s":"map_b"));$("navp").textContent=t("nav_p");$("navp").classList.remove("up");$("navfix").checked=!!pref.navfix}
$("needt").onclick=function(){needOpen=!needOpen;paintFold()};
function navH(){document.documentElement.style.setProperty("--navh",document.querySelector("nav").offsetHeight+"px")}addEventListener("resize",navH);
function bigMap(on){navH();document.body.classList.toggle("mapbig",on);paintFold();navShow();window.scrollTo(0,0);map.invalidateSize();renderList();pins()}
$("mapt").onclick=function(){bigMap(!document.body.classList.contains("mapbig"))};
addEventListener("keydown",function(e){if(e.key==="Escape"&&document.body.classList.contains("mapbig")&&!document.querySelector("dialog[open]"))bigMap(false)});
$("osmt").onclick=function(){rowsOpen=!rowsOpen;renderShops();if(!rowsOpen)$("osmw").scrollIntoView({block:"start"})};
/* The bottom menu steps aside while reading down. It stays for large text, screen reader and slow-pace users, and when set to always show. */
var navY=0;function navShow(){document.body.classList.remove("navoff");navY=scrollY}
function navStays(){return view==="report"||pref.navfix||+pref.size>0||pref.needs.indexOf("blind")>=0||pref.needs.indexOf("senior")>=0||innerWidth>=960}
addEventListener("scroll",function(){var y=scrollY,end=y+innerHeight>=document.documentElement.scrollHeight-40;if(y<80||end||navStays())return navShow();if(y<navY-6)return navShow();
 if(y>navY+60&&!document.querySelector("nav :focus-visible")){document.body.classList.add("navoff");navY=y;if(!pref.navt){pref.navt=true;savePref();say(t("nav_tip"))}}else if(document.body.classList.contains("navoff"))navY=y},{passive:true});
$("navp").onclick=navShow;document.querySelector("nav").addEventListener("focusin",navShow);
$("navfix").onchange=function(){pref.navfix=this.checked;savePref();navShow()};
document.querySelectorAll(".fold").forEach(function(d){d.addEventListener("toggle",function(){navShow()})});
function paint(){document.body.classList.toggle("life",lifeOn());navName();$("start").hidden=!!pref.seen||lifeOn();if(!$("start").hidden&&!hero)heroPlay();layQ();document.documentElement.lang=BCP[pref.lang];document.querySelectorAll("[data-t]").forEach(function(e){e.textContent=t(e.dataset.t)});document.querySelectorAll("[data-a]").forEach(function(e){e.setAttribute("aria-label",t(e.dataset.a))});
 $("q").placeholder=t("search");$("lang").value=pref.lang;$("size").value=pref.size;$("theme").value=pref.theme;if($("theme").selectedIndex<0)$("theme").value=pref.theme="auto";$("hc").checked=pref.hc;$("only").checked=pref.only;Object.keys(pinned).forEach(function(k){pinned[k].remove()});pinned={};pins();$("hmsg").textContent="";showPos();paintNeeds();paintFold();paintCards();paintMore();renderList()}
$("only").onchange=function(){pref.only=this.checked;savePref();renderList();pins()};
function openShare(e){var at=e&&/^#at=(-?[\d.]+),(-?[\d.]+)$/.exec(location.hash);if(at&&Math.abs(+at[1])<=90&&Math.abs(+at[2])<=180){show("map");map.setView([+at[1],+at[2]],17);return}
 var h=/^#s=([\w-]{20,40000})$/.exec(location.hash);if(!h)return;history.replaceState(history.state,"",location.pathname+location.search);
 var rs=unpackShare(h[1]);if(!rs.length)return say(t("badlink"));
 // Never let a link overwrite this person's own reports.
 var add=rs.filter(function(r){return r.id.indexOf(pref.did+"_")!==0});if(add.length&&store(merge(mine,add)))say(t("got"));if(lifeOn())setMode("kiosk");
 show("map");map.setView([rs[0].lat,rs[0].lng],17);renderList();detail(rs[0].pid)}
/*LIFE*/
look();initMap();paint();show("map");loadDraft();var ss=savedShops();if(ss.length){drawShops(ss);renderList()}if(!location.hash)quietLocate();openShare();lifeLoad();tileShops();setTimeout(autoShops,1500);addEventListener("hashchange",openShare);
if(window.KIOSKREACH_FIREBASE)cloudStart(window.KIOSKREACH_FIREBASE).then(function(){paintMore();pull()}).catch(function(){say(t("cloudfail"))});
if("serviceWorker"in navigator&&location.protocol==="https:")navigator.serviceWorker.register("sw.js").catch(function(){});
