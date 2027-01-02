/* "Around me": everyday places, weather and live bikes, filled in automatically from public data. Nobody has to report anything. */
var CATS=/*CATS*/[],CAT={};CATS.forEach(function(c){CAT[c.k]=c;c.r=c.m.map(function(m){return[m[0],new RegExp("^("+m[1]+")$")]});if(c.x)c.xr=new RegExp("^("+c.x[1]+")$")});
var PIN="M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z",STAR="M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.800z";
var life={l:[],at:null,t:0,cat:null,open:false,free:false,wheel:false,i:0,more:false,busy:false,err:false,wide:{},src:"",week:"",seq:0,bikes:{},off:null,wx:null,all:false};
pref.spots=(Array.isArray(pref.spots)?pref.spots:[]).filter(function(s){return s&&typeof s.pid==="string"&&typeof s.name==="string"&&isFinite(s.lat)&&isFinite(s.lng)&&Array.isArray(s.cs)}).slice(0,200);
function lifeOn(){return pref.mode!=="kiosk"}
function nm(x){return x.name||t("k_"+x.cs[0])}
function pickTags(g){var o={};function p(k){for(var i=1;i<arguments.length;i++)if(g[arguments[i]]){o[k]=String(g[arguments[i]]).slice(0,160);return}}
 p("h","opening_hours");p("tel","phone","contact:phone");p("web","website","contact:website");p("fee","fee");p("wc","wheelchair");p("bb","changing_table");p("cu","cuisine");p("lv","level");p("op","operator");p("net","internet_access");p("cap","capacity");p("wp","wikipedia");p("ad","addr:full");p("loc","defibrillator:location");
 if(!o.ad&&g["addr:street"]){var cjk=/[\u3040-\u9fff]/.test(g["addr:street"]);o.ad=(cjk?["city","district","street","housenumber"].map(function(k){return g["addr:"+k]||""}).join(""):[g["addr:housenumber"],g["addr:street"],g["addr:city"]].filter(Boolean).join(" ")).slice(0,120)}return o}
function catsOf(g){return CATS.filter(function(c){return c.r.some(function(r){return r[1].test(g[r[0]]||"")})&&!(c.xr&&c.xr.test(g[c.x[0]]||""))}).map(function(c){return c.k})}
/* local time of the place, from the weather answer; before that only when the phone is plainly in the same zone */
function placeMin(lng){var off=life.off;if(off==null){var d=-new Date().getTimezoneOffset();if(Math.abs(d-lng*4)>150)return null;off=d*60}var x=new Date(Date.now()+off*1000);return((x.getUTCDay()+6)%7)*1440+x.getUTCHours()*60+x.getUTCMinutes()}
function stateOf(x){if(!x.g.h)return null;var m=placeMin(x.lng);return m==null?null:openAt(x.g.h,m)}
function stateText(s){if(!s)return"";if(s.o)return s.u?t(s.m<=30?"op_soon":"op_till",{h:s.u}):t("op_all");return s.n?t(s.d===0?"cl_today":s.d===1?"cl_tom":"cl_day",{h:s.n,d:s.d>1?t("wd").split(",")[(Math.floor(placeMin(life.at?life.at[1]:map.getCenter().lng)/1440)+s.d)%7]:""}):t("cl_now")}
/* where the data comes from */
var PIX=null,ptiles={};
async function placeIndex(){if(!PIX)PIX=getJSON("places/index.json").then(function(x){x.set={};x.tiles.forEach(function(k){x.set[k]=1});return x}).catch(function(){PIX=null;return null});return PIX}
function inBox(ix,la,lo){return!!ix&&ix.boxes.some(function(b){return la>=b[0]&&la<=b[2]&&lo>=b[1]&&lo<=b[3]})}
async function fromTiles(ix,la,lo,r){var dy=r/111000,dx=dy/Math.cos(la*Math.PI/180),ks=[],a,o;for(a=Math.floor((la-dy)*20);a<=Math.floor((la+dy)*20);a++)for(o=Math.floor((lo-dx)*20);o<=Math.floor((lo+dx)*20);o++)if(ix.set[a+"_"+o])ks.push(a+"_"+o);
 var got=await Promise.all(ks.map(async function(k){if(!ptiles[k])ptiles[k]=(await getJSON("places/"+k+".json")).map(function(x){return{pid:String(x[0]),cs:String(x[1]).split(" ").filter(function(c){return CAT[c]}),name:String(x[2]||""),lat:+x[3],lng:+x[4],g:x[5]||{}}}).filter(function(x){return x.cs.length&&isFinite(x.lat)&&isFinite(x.lng)});return ptiles[k]}));
 return[].concat.apply([],got)}
async function fromOsm(la,lo,r,cat,lim){var q="[out:json][timeout:25];("+(cat?[CAT[cat]]:CATS).map(function(c){return c.m.map(function(m){return'nwr(around:'+r+","+la.toFixed(4)+","+lo.toFixed(4)+')["'+m[0]+'"~"^('+m[1]+')$"];'}).join("")}).join("")+");out tags center qt "+lim+";",j=await osmAsk(q);
 if(/timed out|out of memory/.test(j.remark||""))throw Error("busy");
 return(j.elements||[]).map(function(e){var c=e.center||e,g=e.tags||{},ks=catsOf(g);if(typeof c.lat!=="number"||!ks.length)return null;return{pid:e.type[0]+e.id,cs:ks,name:g.name||g.brand?nameOf(g.name?g:Object.assign({},g,{name:g.brand})):"",lat:c.lat,lng:c.lon,g:pickTags(g)}}).filter(Boolean)}
function addAll(l){var have={};life.l.forEach(function(x){have[x.pid]=1});l.forEach(function(x){if(!have[x.pid]){have[x.pid]=1;life.l.push(x)}})}
var LK="kioskreach-life",NEAR=800;
async function lifeLoad(force){if(!lifeOn()||!map)return;var c=middle(),now=Date.now();if(!force&&map.getZoom()<12){lifeDraw();return}
 if(!force&&life.at&&dist(c[0],c[1],life.at[0],life.at[1])<250&&now-life.t<36e5)return lifeDraw();
 var ix=await placeIndex(),home=inBox(ix,c[0],c[1]);
 // Outside the shipped area every search goes to a shared public service, so after the first one it takes a tap.
 if(!force&&!home&&life.at){lifeDraw();return}
 var me=++life.seq;life.busy=true;life.err=false;life.wide={};life.i=0;if(life.at&&dist(c[0],c[1],life.at[0],life.at[1])>2e4){life.off=null;life.wx=null}
 if(!life.at||dist(c[0],c[1],life.at[0],life.at[1])>3000)life.l=[];life.at=c;life.t=now;lifeDraw();weather(c,me);
 try{var l=home?await fromTiles(ix,c[0],c[1],1200):await fromOsm(c[0],c[1],NEAR,null,2500);if(me!==life.seq)return;life.l=l.slice();life.src=home?"w":"o";life.week=home?ix.date:"";
  clearTimeout(lifeLoad.k);lifeLoad.k=setTimeout(function(){try{localStorage.setItem(LK,JSON.stringify({t:now,at:c,l:life.l.map(function(x){return[dist(c[0],c[1],x.lat,x.lng),x]}).sort(function(a,b){return a[0]-b[0]}).slice(0,350).map(function(x){return x[1]})}))}catch(e){}},600)}
 catch(e){if(me!==life.seq)return;var s=read(LK);if(s&&Array.isArray(s.l)&&Array.isArray(s.at)&&dist(c[0],c[1],s.at[0],s.at[1])<2000){life.l=s.l.filter(function(x){return x&&Array.isArray(x.cs)&&x.cs.every(function(k){return CAT[k]})&&x.g});life.src="s";life.week=day(s.t)}else{life.err=true;life.at=null}}
 life.busy=false;lifeDraw();if(life.cat)lifeCat(life.cat,true)}
/* Nothing of this kind close by: look further on its own, once per place. */
async function widen(k){if(life.wide[k]||!life.at||life.busy)return;life.wide[k]=1;var me=life.seq,c=life.at;lifeDraw();try{var ix=await placeIndex(),l;if(inBox(ix,c[0],c[1])){l=await fromTiles(ix,c[0],c[1],6000);l=l.filter(function(x){return x.cs.indexOf(k)>=0})}else l=await fromOsm(c[0],c[1],6000,k,60);
  if(me!==life.seq)return;life.wide[k]=2;addAll(l);if(lifeList(true).length&&life.cat===k)showAll()}catch(e){if(me===life.seq)life.wide[k]=3}if(me===life.seq)lifeDraw()}
/* live shared bikes: CityBikes */
function putBikes(out){life.l=life.l.filter(function(x){return!x.live&&!(x.cs.length===1&&x.cs[0]==="bike"&&out.some(function(b){return dist(b.lat,b.lng,x.lat,x.lng)<80}))});life.l=life.l.concat(out)}
var NETS=null;
async function bikes(){var c=life.at;if(!c)return;var key=c.map(function(x){return x.toFixed(2)}).join();if(life.bikes.key===key&&Date.now()-life.bikes.t<9e4){if(life.bikes.out&&!life.l.some(function(x){return x.live})){putBikes(life.bikes.out);lifeDraw()}return}var me=life.seq;life.bikes={key:key,t:Date.now(),s:1};lifeDraw();
 try{if(!NETS)NETS=getJSON("https://api.citybik.es/v2/networks?fields=id,name,location").then(function(x){return x.networks}).catch(function(e){NETS=null;throw e});
  var ns=(await NETS).map(function(n){return{id:n.id,n:n.name,d:dist(c[0],c[1],n.location.latitude,n.location.longitude)}}).filter(function(n){return n.d<4e4}).sort(function(a,b){return a.d-b.d}).slice(0,3),out=[];
  await Promise.all(ns.map(async function(n){try{var j=await getJSON("https://api.citybik.es/v2/networks/"+encodeURIComponent(n.id));(j.network.stations||[]).forEach(function(s){var d=dist(c[0],c[1],s.latitude,s.longitude);if(d<3000&&typeof s.free_bikes==="number")out.push({pid:"b"+s.id,cs:["bike"],name:String(s.name||n.n).replace(/^YouBike\s?2\.0E?_/,"").slice(0,80),lat:s.latitude,lng:s.longitude,g:{op:n.n},live:{f:s.free_bikes,e:s.empty_slots,t:Date.parse(s.timestamp)||Date.now()}})})}catch(e){}}));
  if(me!==life.seq)return;life.bikes.s=out.length?2:3;life.bikes.out=out;if(out.length)putBikes(out);}catch(e){if(me===life.seq)life.bikes.s=3}
 if(me===life.seq)lifeDraw()}
/* sights with a short introduction: Wikipedia */
async function wiki(){var c=life.at;if(!c||life.wk===life.seq)return;var me=life.wk=life.seq,la=pref.lang;try{var j=await getJSON("https://"+la+".wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=geosearch&ggscoord="+c[0].toFixed(4)+"%7C"+c[1].toFixed(4)+"&ggsradius=3000&ggslimit=20&prop=extracts%7Ccoordinates&exintro=1&explaintext=1&exchars=170&exlimit=20&colimit=20"+(la==="zh"?"&variant=zh-tw":""));
  var ps=j.query&&j.query.pages||{},out=[];Object.keys(ps).forEach(function(k){var p=ps[k],o=p.coordinates&&p.coordinates[0];if(o)out.push({pid:"k"+p.pageid,cs:["see"],name:String(p.title),lat:o.lat,lng:o.lon,g:{},x:String(p.extract||"").trim(),u:"https://"+la+".wikipedia.org/?curid="+p.pageid})});
  if(me!==life.seq)return;out.forEach(function(o){var i=life.l.find(function(x){return x.cs.indexOf("see")>=0&&!x.u&&dist(x.lat,x.lng,o.lat,o.lng)<250&&norm(x.name)===norm(o.name)});if(i){i.x=o.x;i.u=o.u}else addAll([o])});lifeDraw()}catch(e){if(me===life.seq)life.wk=0}}
/* weather and air: Open-Meteo */
async function weather(c,me){var w=life.wx;if(w&&Date.now()-w.t<12e5&&dist(c[0],c[1],w.at[0],w.at[1])<5000)return;var wk=c[0].toFixed(2)+c[1].toFixed(2);if(weather.k===wk&&Date.now()-weather.t<15e3)return;weather.k=wk;weather.t=Date.now();var p="latitude="+c[0].toFixed(2)+"&longitude="+c[1].toFixed(2)+"&timezone=auto";
 var air=getJSON("https://air-quality-api.open-meteo.com/v1/air-quality?"+p+"&current=us_aqi").catch(function(){return null});
 try{var j=await getJSON("https://api.open-meteo.com/v1/forecast?"+p+"&current=temperature_2m,apparent_temperature,precipitation,weather_code,is_day&hourly=temperature_2m,precipitation_probability,uv_index&forecast_hours=12"),a=await air;if(!life.at||dist(c[0],c[1],life.at[0],life.at[1])>2e4)return;
  life.off=j.utc_offset_seconds;var h=j.hourly;life.wx={t:Date.now(),at:c,c:j.current,a:a&&a.current?a.current.us_aqi:null,h:h.time.map(function(x,i){return{h:String(x).slice(11,16),t:Math.round(h.temperature_2m[i]),p:h.precipitation_probability[i],u:h.uv_index[i]}})}}catch(e){weather.k=""}
 lifeDraw()}
function wxTip(w){var k=w.c.weather_code,r=w.h.findIndex(function(x){return x.p>=50});if(w.c.precipitation>0||k>=51&&k<=67||k>=80)return t("wx_rain");if(r===0)return t("wx_soon");if(r>0)return t("wx_at",{h:w.h[r].h});
 if(w.a>150)return t("wx_air");if(w.c.apparent_temperature>=35)return t("wx_hot");if(w.c.is_day&&w.h[0].u>=8)return t("wx_uv");if(w.c.apparent_temperature<=12)return t("wx_cold");return t("wx_dry")}
var SUN="M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.400 1.400M17.600 17.600L19 19M5 19l1.400-1.400M17.600 6.400L19 5",CLOUD="M7 18.500a4.500 4.500 0 0 1 .3-9 5.500 5.500 0 0 1 10.500 1.500 3.800 3.800 0 0 1-.3 7.500z",RAIN="M7 14.500a4 4 0 0 1 .3-8 5.500 5.500 0 0 1 10.400 1.300 3.500 3.500 0 0 1-.2 6.700zM8 17.500l-1 3M12.500 17.500l-1 3M17 17.500l-1 3",MOON="M19 14.500A8 8 0 0 1 9.500 5a8 8 0 1 0 9.500 9.500z";
function paintWx(){var b=$("wx"),w=life.wx;b.hidden=!w;if(!w)return;var k=w.c.weather_code,r=w.c.precipitation>0||k>=51,tip=wxTip(w),o=$("wxo").classList.contains("on");b.textContent="";var ic=icon(r?RAIN:k>=2?CLOUD:w.c.is_day?SUN:MOON),m=el("span",null,"mt");m.append(el("b",tip),el("small",Math.round(w.c.temperature_2m)+"° · "+t("wx_feel",{n:Math.round(w.c.apparent_temperature)})+(w.a!=null?" · "+t("air")+" "+t(w.a<=50?"a1":w.a<=100?"a2":w.a<=150?"a3":"a4"):"")));b.append(ic,m,el("span",t(o?"x_close":"wx_12")));b.classList.toggle("up",o);b.setAttribute("aria-expanded",o);
 var x=$("wxo");x.hidden=!o;x.textContent="";if(o){var u=el("ul");w.h.forEach(function(h){var l=el("li"),z=el("i");z.style.height=Math.max(2,h.p||0)*.44+"px";l.append(el("b",h.h.slice(0,2)),el("span",h.t+"°"),z,el("small",(h.p==null?"–":h.p+"%")));l.setAttribute("aria-label",h.h+" "+h.t+"° "+t("rainp")+" "+(h.p==null?"–":h.p+"%"));u.appendChild(l)});u.tabIndex=0;u.setAttribute("aria-label",t("wx_12"));x.append(u);var s=el("p",t("rainp")+" · ","sm"),a=el("a","Open-Meteo");a.href="https://open-meteo.com/";a.target="_blank";a.rel="noopener";s.appendChild(a);x.appendChild(s)}}
$("wx").onclick=function(){$("wxo").classList.toggle("on");paintWx()};
/* lists */
function origin(){return hereNow()||life.at||middle()}
function lifeList(raw){var c=origin(),k=life.cat,l=k==="fav"?pref.spots.slice():life.l.filter(function(x){return!k||x.cs.indexOf(k)>=0});
 l.forEach(function(x){x.m=dist(c[0],c[1],x.lat,x.lng);x.s=stateOf(x)});if(!k)l=l.filter(function(x){return x.m<=1500&&x.cs[0]!=="park"&&!(x.s&&!x.s.o)});
 if(!raw){if(life.open)l=l.filter(function(x){return x.s&&x.s.o});if(life.free)l=l.filter(function(x){return x.g.fee==="no"});if(life.wheel)l=l.filter(function(x){return/^(yes|designated|limited)$/.test(x.g.wc)});if(life.ready)l=l.filter(function(x){return x.live&&x.live.f>0})}
 return l.sort(function(a,b){return a.m-b.m})}
function subOf(x){var p=[];if(x.live)p.push(t("bk",{f:x.live.f,e:x.live.e==null?"–":x.live.e}));if(x.g.fee==="no")p.push(t("free"));else if(x.g.fee==="yes")p.push(t("paid"));if(/^(yes|designated)$/.test(x.g.wc))p.push(t("wc_ok"));if(x.cs[0]==="wc"&&x.g.bb==="yes")p.push(t("bb"));if(/^-\d$/.test(x.g.lv||""))p.push(floor(x.g.lv));if(x.cs[0]==="food"&&x.g.cu)p.push(cui(x.g.cu));return p}
// Mappers count floors from 0 or from 1, so only basements are certain.
function floor(l){return"B"+-l}
var CUI={chinese:"中式",taiwanese:"台菜",japanese:"日式",korean:"韓式",american:"美式",italian:"義式",thai:"泰式",vietnamese:"越南",indian:"印度",noodle:"麵食",noodles:"麵食",hot_pot:"火鍋",hotpot:"火鍋",pizza:"披薩",burger:"漢堡",chicken:"雞肉",breakfast:"早餐",sushi:"壽司",ramen:"拉麵",barbecue:"燒烤",bbq:"燒烤",vegetarian:"素食",dumpling:"水餃",seafood:"海鮮",steak_house:"牛排",sandwich:"三明治",dessert:"甜點",bubble_tea:"手搖飲",coffee_shop:"咖啡",rice:"飯食",buffet:"吃到飽",beef_noodle:"牛肉麵",brunch:"早午餐",curry:"咖哩",italian_pizza:"披薩"};
function cui(s){return s.split(";").slice(0,2).map(function(c){c=c.trim();return pref.lang==="zh"&&CUI[c]||c.replace(/_/g," ")}).join(" · ")}
function walk(m){return t("walk",{n:Math.max(1,Math.round(m*1.3/75))})}
function metaLine(x){var s=el("span",null,"ls");s.appendChild(el("span",far(x.m),"ld"));var st=stateText(x.s);if(st)s.appendChild(el("span",st,x.s.o?x.s.m<=30&&x.s.u?"lo soon":"lo":"lx"));subOf(x).forEach(function(z){s.appendChild(el("span",z))});return s}
function lchip(txt,on,fn,ic){var b=btn(null,fn);if(ic)b.appendChild(icon(ic));b.appendChild(el("span",txt));b.setAttribute("aria-pressed",!!on);return b}
function paintCats(){var w=$("cats"),near={},had=document.activeElement&&w.contains(document.activeElement)?document.activeElement.dataset.k:null,c=origin();life.l.forEach(function(x){var m=dist(c[0],c[1],x.lat,x.lng);x.cs.forEach(function(k){if(!(near[k]<=m))near[k]=m})});w.textContent="";
 var ks=CATS.map(function(x){return x.k}),top=ks.slice(0,7);if(life.cat&&CAT[life.cat]&&top.indexOf(life.cat)<0)top[6]=life.cat;if(life.all)top=ks;
 top.forEach(function(k){var b=btn(null,function(){lifeCat(life.cat===k?null:k)},"cat");b.dataset.k=k;b.append(icon(CAT[k].i),el("b",t("k_"+k)),el("small",near[k]!=null?far(near[k]):life.busy?"…":"–"));b.setAttribute("aria-pressed",life.cat===k);w.appendChild(b)});
 var s=btn(null,function(){lifeCat(life.cat==="fav"?null:"fav")},"cat");s.dataset.k="fav";s.append(icon(STAR),el("b",t("k_fav")),el("small",t("n_",{n:pref.spots.length})));s.setAttribute("aria-pressed",life.cat==="fav");w.appendChild(s);
 tog($("catt"),life.all,life.all?t("x_close"):t("morek",{n:ks.length-7}));
 var q=btn(null,function(){setMode("kiosk")},"cat");q.dataset.k="kiosk";q.append(icon("M7 4h10v16H7zM10 8h4M10 11.500h4M9 20h6"),el("b",t("k_kiosk")),el("small",t("k_kiosk2")));if(life.all)w.appendChild(q);
 if(had){var z=w.querySelector('[data-k="'+had+'"]');if(z)z.focus({preventScroll:true})}}
$("catt").onclick=function(){life.all=!life.all;paintCats()};
function paintFilters(){var f=$("lf"),k=life.cat,i=Array.from(f.children).indexOf(document.activeElement);f.textContent="";function add(key,txt){f.appendChild(lchip(t(txt),life[key],function(){life[key]=!life[key];life.i=0;lifeDraw()}))}
 if(k!=="bike"&&k!=="see"&&k!=="green")add("open","f_open");if(k==="bike")add("ready","f_bike");if(/^(wc|park|see|charge)$/.test(k||""))add("free","free");add("wheel","wc_ok");if(i>=0&&f.children[i])f.children[i].focus({preventScroll:true})}
function lifeCat(k,stay){var ch=life.cat!==k;if(ch){life.i=0;life.more=false;if(k!=="bike")life.ready=false;if(!/^(wc|park|see|charge)$/.test(k||""))life.free=false;if(/^(bike|see|green)$/.test(k||""))life.open=false}life.cat=k;lifeDraw();
 if(k==="bike")bikes();if(k==="see")wiki();if(k&&k!=="fav"&&k!=="bike"&&!life.busy&&!lifeList(true).some(function(x){return x.m<=NEAR}))widen(k);
 if(ch&&!stay){var l=lifeList();if(l.length)showAll()}}
// Bring the nearest few into view, without jumping around when they already are.
function showAll(){var l=lifeList().slice(0,3);if(!l.length)return;var b=map.getBounds();if(l.every(function(x){return b.contains([x.lat,x.lng])})&&map.getZoom()>=14)return;var o=origin(),g=L.latLngBounds(l.slice(0,1).map(function(x){return[x.lat,x.lng]}));g.extend(o);life.hold=Date.now();map.fitBounds(g.pad(.3),{maxZoom:17,animate:false})}
var lifeL=null,lpins={},lifeT;
function lifeDraw(){if(!map||!lifeOn())return;clearTimeout(lifeT);lifeT=setTimeout(lifeDraw,6e4);keepRow(drawLife)}
function drawLife(){paintWx();paintCats();paintFilters();var l=lifeList(),k=life.cat,w=$("lpick"),ul=$("ll"),me=hereNow(),a=document.activeElement,inPick=w.contains(a)?a.dataset.a2:null;
 var b=$("load"),moved=life.at&&dist(life.at[0],life.at[1],middle()[0],middle()[1])>700;b.hidden=!moved&&!life.err;if(!b.disabled){b.dataset.t="here_s";b.textContent=t("here_s")}
 $("lh").textContent=k?t("k_"+k):t("around");$("lc").textContent=l.length||"";
 // one clear answer first
 w.textContent="";var best=k?l.filter(function(x){return!x.s||x.s.o}):[];if(k==="bike"&&best.some(function(x){return x.live&&x.live.f>0}))best=best.filter(function(x){return!x.live||x.live.f>0});best=best.slice(0,8);life.i=Math.min(life.i,Math.max(0,best.length-1));var x=best[life.i];w.hidden=!x;
 if(x){w.appendChild(el("p",t(life.i?"other":k==="fav"?"near_f":"near_1",{k:t("k_"+(k==="fav"?"fav":k))})+" · "+far(x.m),"pkl"));w.appendChild(el("h2",nm(x)));var line=[walk(x.m),stateText(x.s)].concat(subOf(x)).filter(Boolean).join(" · ");w.appendChild(el("p",line,"pkw"));
  var ac=el("div",null,"acts"),n=navLink(x);n.classList.add("pri");ac.append(n,btn(t("detail"),function(){lifeOpen(x)}));w.appendChild(ac);if(best.length>1){var nx=btn(t("pk_next2")+" "+(life.i+1)+" / "+best.length,function(){life.i=(life.i+1)%best.length;lifeDraw();var y=best[life.i];if(y&&!map.getBounds().contains([y.lat,y.lng])){life.hold=Date.now();map.panTo([y.lat,y.lng],{animate:false})}},"wide");nx.dataset.a2="n";w.appendChild(nx);if(inPick)nx.focus({preventScroll:true})}}
 ul.textContent="";var msg=null,act=null;if(!l.length){if(life.busy||life.wide[k]===1||k==="bike"&&life.bikes.s===1)msg="l_busy";else if(life.err){msg="l_err";act=["retry",function(){lifeLoad(true)}]}else if(k==="fav"&&!pref.spots.length)msg="l_nofav";else if(!life.at)msg="l_zoom";else if(life.open||life.free||life.wheel||life.ready){msg="l_filter";act=["clearf",function(){life.open=life.free=life.wheel=life.ready=false;lifeDraw()}]}else if(life.wide[k]===3){msg="l_err";act=["retry",function(){life.wide[k]=0;widen(k)}]}else msg="l_none"}
 $("lm").hidden=!msg;$("lm").textContent="";if(msg){$("lm").appendChild(el("p",t(msg)));if(act)$("lm").appendChild(btn(t(act[0]),act[1]))}
 var n0=life.more?60:k?8:10;l.slice(0,n0).forEach(function(x){var li=el("li"),r=btn(null,function(){lifeOpen(x)},"place");r.dataset.p=x.pid;var ic=el("span",null,"lic");ic.appendChild(icon(CAT[x.cs[0]]?CAT[x.cs[0]].i:PIN));var m=el("span",null,"pt");m.append(el("strong",nm(x)),metaLine(x));if(x.x)m.appendChild(el("span",x.x,"lx2"));r.append(ic,m);li.appendChild(r);ul.appendChild(li)});
 var ot=$("llt");ot.hidden=l.length<=(k?8:10);tog(ot,life.more,life.more?t("x_close"):t("more_p",{n:Math.min(60,l.length)-(k?8:10)}));
 $("lsrc").textContent="";[["© OpenStreetMap","https://www.openstreetmap.org/copyright"]].concat(l.some(function(x){return x.live})?[["CityBikes","https://citybik.es/"]]:[],l.some(function(x){return x.u})?[["Wikipedia (CC BY-SA)","https://creativecommons.org/licenses/by-sa/4.0/"]]:[]).forEach(function(s){var z=el("a",s[0]);z.href=s[1];z.target="_blank";z.rel="noopener";$("lsrc").append(z," ")});if(life.week)$("lsrc").append(t(life.src==="s"?"src_s":"src_w",{d:life.week}));
 lifePins(l,x);trail(x||null)}
$("llt").onclick=function(){life.more=!life.more;lifeDraw();if(!life.more)$("lh").scrollIntoView({block:"start"})};
function lifePins(l,best){if(!lifeL)lifeL=L.layerGroup().addTo(map);var want={};if(map.getZoom()>=(life.cat?9:13))l.slice(0,life.cat?90:45).forEach(function(x){want[x.pid+(x.s?x.s.o?"o":"x":"")+(x.live?x.live.f:"")]=x});
 Object.keys(lpins).forEach(function(k){if(!want[k]){lpins[k].remove();delete lpins[k]}});
 Object.keys(want).forEach(function(k){if(lpins[k])return;var x=want[k],c=CAT[x.cs[0]],h=el("span");if(x.live)h.textContent=x.live.f;else h.appendChild(icon(c?c.i:PIN));var ic=L.divIcon({className:"lp"+(x.s&&!x.s.o?" shut":"")+(x.live?" num"+(x.live.f?"":" shut"):""),iconSize:[30,30],html:h.innerHTML});lpins[k]=L.marker([x.lat,x.lng],{icon:ic,title:nm(x),alt:nm(x)}).on("click",function(){lifeOpen(x)}).addTo(lifeL)})}
function clearLife(){Object.keys(lpins).forEach(function(k){lpins[k].remove()});lpins={};clearTimeout(lifeT)}
/* details: only what is known, never an empty row */
function weekText(h){var w=hoursWeek(h),n=t("wd").split(",");if(!w||w==="always")return null;var out=[];w.forEach(function(v,i){var s=v.slice().sort(function(a,b){return a[0]-b[0]}).map(function(x){return x[0]===0&&x[1]===1440?t("op_all"):hm(x[0])+"–"+(x[1]===1440?"24:00":hm(x[1]))}).join("、")||t("rest"),p=out[out.length-1];if(p&&p.s===s)p.b=i;else out.push({a:i,b:i,s:s})});return out.map(function(o){return[o.a===0&&o.b===6?t("daily"):n[o.a]+(o.b>o.a?"–"+n[o.b]:""),o.s]})}
function link(h,txt){var a=el("a",txt);a.href=h;if(/^http/.test(h)){a.target="_blank";a.rel="noopener"}return a}
function lifeOpen(x){sheet=x.pid;var d=$("dlg"),b=$("dbody"),g=x.g;b.textContent="";x.m=x.m||dist(origin()[0],origin()[1],x.lat,x.lng);x.s=stateOf(x);var h=el("h2",nm(x));h.tabIndex=-1;b.appendChild(h);b.appendChild(el("p",x.cs.filter(function(k){return CAT[k]}).map(function(k){return t("k_"+k)}).concat(far(x.m),walk(x.m)).join(" · "),"sm"));
 var st=stateText(x.s);if(st)b.appendChild(el("p",st,"lst "+(x.s.o?"lo":"lx")));if(x.live){var bx=el("div",null,"bk2");[["bk_f",x.live.f],["bk_e",x.live.e==null?"–":x.live.e]].forEach(function(z){var q=el("div");q.append(el("b",String(z[1])),el("span",t(z[0])));bx.appendChild(q)});b.appendChild(bx);b.appendChild(el("p",t("upd",{n:Math.max(0,Math.round((Date.now()-x.live.t)/6e4))})+" · CityBikes","sm"))}
 var a=el("div",null,"acts"),n=navLink(x);n.classList.add("pri");a.appendChild(n);var tel=String(g.tel||"").split(";")[0].replace(/[^\d+]/g,"");if(tel.length>4){var c=link("tel:"+tel,t("call"));c.className="btn";a.appendChild(c)}b.appendChild(a);
 if(x.x){var px=el("p",x.x+" ","lwiki");if(x.u)px.appendChild(link(x.u,t("wiki")));b.appendChild(px)}
 var u=el("ul",null,"facts");function row(k,v){if(v==null||v==="")return;var li=el("li"),y=el("b");if(typeof v==="string")y.textContent=v;else y.appendChild(v);li.append(el("span",t(k)),y);u.appendChild(li)}
 var wk=weekText(g.h);if(wk)wk.forEach(function(r){var li=el("li");li.append(el("span",r[0]),el("b",r[1]));u.appendChild(li)});else if(g.h&&!/^24\/7$/.test(g.h))row("hours",g.h);
 row("fee",g.fee==="no"?t("free"):g.fee==="yes"?t("paid"):g.fee);row("addr",g.ad);row("level",g.lv?g.lv.split(";").map(function(z){z=z.trim();return/^-\d$/.test(z)?floor(z):z}).join("、"):null);if(x.cs[0]==="aed")row("where",g.loc);row("cuis",g.cu?cui(g.cu):null);
 row("wcr",{yes:t("yes"),designated:t("yes"),limited:t("partly"),no:t("no")}[g.wc]);row("bbr",{yes:t("yes"),no:t("no")}[g.bb]);row("netr",{wlan:"Wi-Fi",yes:t("yes"),no:t("no")}[g.net]);row("capr",/^\d+$/.test(g.cap||"")?g.cap:null);row("opr",g.op!==x.name?g.op:null);
 if(/^https?:\/\//i.test(g.web||"")){try{row("web",link(g.web,new URL(g.web).hostname.replace(/^www\./,"")))}catch(e){}}if(u.children.length)b.appendChild(u);
 if(x.spot)b.appendChild(el("p",t("spot_at",{d:new Date(x.spot).toLocaleString(BCP[pref.lang],{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})}),"sm"));else if(/^[nwr]\d/.test(x.pid))b.appendChild(el("p",t(g.h||g.tel?"l_note":"l_note2"),"sm"));
 var a2=el("div",null,"acts"),has=function(){return pref.spots.some(function(s){return s.pid===x.pid})};a2.appendChild(btn(t(has()?"unfav":"fav"),function(){if(has()){pref.spots=pref.spots.filter(function(s){return s.pid!==x.pid});var old=x;if(x.spot){savePref();d.close();lifeDraw();say(t("spot_del"),t("undo"),function(){pref.spots.push(slim(old));savePref();lifeDraw()});return}}else pref.spots.unshift(slim(x));savePref();this.textContent=t(has()?"unfav":"fav");lifeDraw()}));
 a2.appendChild(btn(t("share"),function(){give(nm(x)+(st?"\n"+st:"")+(g.ad?"\n"+g.ad:"")+"\nhttps://www.google.com/maps/search/?api=1&query="+x.lat.toFixed(5)+","+x.lng.toFixed(5))}));
 if(/^[nw]\d/.test(x.pid)&&x.cs.indexOf("food")>=0)a2.appendChild(btn(t("addone"),function(){d.close();setTimeout(function(){setMode("kiosk");startReport({pid:x.pid,name:nm(x),lat:x.lat,lng:x.lng})},60)}));
 b.appendChild(a2);openDlg(d);d.scrollTop=0;h.focus({preventScroll:true});
 if(!x.x&&g.wp&&/^[a-z-]+:/.test(g.wp))intro(x)}
function slim(x){var o={pid:x.pid,cs:x.cs,name:nm(x),lat:x.lat,lng:x.lng,g:x.g};if(x.x)o.x=x.x;if(x.u)o.u=x.u;if(x.spot)o.spot=x.spot;return o}
// The place has its own Wikipedia article: add the first lines.
async function intro(x){var p=x.g.wp.split(":"),la=p.shift(),ti=p.join(":");try{var j=await getJSON("https://"+la+".wikipedia.org/w/api.php?action=query&format=json&origin=*&prop=extracts&exintro=1&explaintext=1&exchars=220&redirects=1&titles="+encodeURIComponent(ti)+(la==="zh"?"&variant=zh-tw":"")),q=j.query.pages,z=q[Object.keys(q)[0]];if(!z||!z.extract)return;x.x=z.extract.trim();x.u="https://"+la+".wikipedia.org/?curid="+z.pageid;if($("dlg").open&&sheet===x.pid)lifeOpen(x)}catch(e){}}
/* remember where I am: parked car, meeting point */
$("spot").onclick=function(){busy(this,async function(){var c=await where();setHere(c);var now=Date.now(),s={pid:"s"+now,cs:["spot"],name:t("spot_n",{d:new Date(now).toLocaleTimeString(BCP[pref.lang],{hour:"2-digit",minute:"2-digit"})}),lat:c.latitude,lng:c.longitude,g:{},spot:now};pref.spots.unshift(s);savePref();life.hold=now;map.setView(here,17);lifeCat("fav");say(t("spot_ok"),t("undo"),function(){pref.spots=pref.spots.filter(function(x){return x.pid!==s.pid});savePref();lifeDraw()})})};
/* words typed in the search box that mean a category */
function catFor(q){q=norm(q);if(q.length<2)return null;var hit=CATS.find(function(c){return norm(t("k_"+c.k))===q||c.q.split("|").some(function(w){return norm(w)===q||/[\u3040-\uffff]/.test(w)&&q.length<=w.length+3&&q.indexOf(norm(w))>=0})});return hit?hit.k:null}
function navName(){var s=document.querySelector('nav [data-v=map] span');s.dataset.t=lifeOn()?"nearby":"map";s.textContent=t(s.dataset.t)}
function setMode(m){if(pref.mode===m)return;pref.mode=m;savePref();document.body.classList.toggle("life",lifeOn());$("load").hidden=false;$("load").dataset.t="load";$("load").textContent=t("load");if(lifeOn()){Object.keys(pinned).forEach(function(k){pinned[k].remove()});pinned={};layer.clearLayers();life.cat=null;lifeLoad()}else{clearLife();trail(null);renderList();pins();tileShops();autoShops()}$("start").hidden=!!pref.seen||lifeOn();if(!$("start").hidden)heroPlay();navName();paintFold();show("map");window.scrollTo(0,0);map.invalidateSize()}
$("tokiosk").onclick=function(){setMode("kiosk")};$("tolife").onclick=function(){setMode("life")};$("torep").onclick=function(){setMode("kiosk");resetForm();show("report")};
