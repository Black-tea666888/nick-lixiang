var CHECKS=["low","space","pay","voice","keys","big","time","staff"];
var NEEDS={wheel:["low","space","pay"],blind:["voice","keys"],lowv:["big"],senior:["time"]};
var REACH=122,PID=/^([nw]\d{1,15}|m-?\d{1,7}_-?\d{1,8})$/,RID=/^[A-Za-z0-9]{4,128}_[nwm][\d_-]{1,18}$/;
function manualPid(la,lo){return"m"+Math.round(la*1e4)+"_"+Math.round(lo*1e4)}
// Two stores typed by hand at one spot (a food court) must not share an id, or the second replaces the first.
function freePid(places,la,lo){var p,k=0;do{p="m"+Math.round(la*1e4)+"_"+(Math.round(lo*1e4)+k++)}while(places.some(function(x){return x.pid===p}));return p}
function cellOf(la,lo){return Math.floor(la*5)+"_"+Math.floor(lo*5)}
function cellsIn(s,w,n,e){var r=[],a,b;for(a=Math.floor(s*5);a<=Math.floor(n*5);a++)for(b=Math.floor(w*5);b<=Math.floor(e*5);b++){r.push(a+"_"+b);if(r.length>30)return null}return r}
function dist(a,b,c,d){var R=6371000,k=Math.PI/180,x=(d-b)*k*Math.cos((a+c)/2*k),y=(c-a)*k;return R*Math.sqrt(x*x+y*y)}
function norm(s){return String(s).normalize("NFKC").toLowerCase().replace(/[\s\-_'’.()]/g,"")}
// Returns a cleaned report, or null when anything required is malformed.
function clean(r){
 if(!r||typeof r!=="object")return null;
 var name=typeof r.name==="string"?r.name.trim().slice(0,80):"",la=r.lat,lo=r.lng,ts=r.ts;
 if(!name||typeof la!=="number"||typeof lo!=="number"||!(Math.abs(la)<=90)||!(Math.abs(lo)<=180))return null;
 if(typeof ts!=="number"||!(ts>0)||ts>Date.now()+864e5)return null;
 if(!PID.test(r.pid)||!RID.test(r.id)||r.id.slice(r.id.indexOf("_")+1)!==r.pid)return null;
 var c={},any=false;CHECKS.forEach(function(k){var v=r.c&&r.c[k];c[k]=v==="yes"||v==="no"?v:"unk";if(c[k]!=="unk")any=true});
 if(!any)return null;
 var o={id:r.id,pid:r.pid,name:name,lat:la,lng:lo,c:c,ts:ts,h:typeof r.h==="number"&&r.h>=30&&r.h<=250?Math.round(r.h):null};
 if(typeof r.photo==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r.photo))o.photo=r.photo;
 if(r.pub===true)o.pub=true;
 return o}
function migrate(old,did){return(Array.isArray(old)?old:[]).map(function(i){if(!i)return null;var t=Date.parse(i.date),pid=manualPid(i.lat,i.lng);return clean({id:did+"_"+pid,pid:pid,name:i.name,lat:i.lat,lng:i.lng,ts:t>0?t:Date.now(),c:{low:i.low,voice:i.voice,keys:i.keys,big:i.big},photo:i.photo})}).filter(Boolean)}
function merge(list,add){var m={};list.concat(add).forEach(function(r){if(!m[r.id]||r.ts>=m[r.id].ts)m[r.id]=r});return Object.keys(m).map(function(k){return m[k]})}
function group(list){var m={};list.forEach(function(r){(m[r.pid]=m[r.pid]||[]).push(r)});
 return Object.keys(m).map(function(pid){var rs=m[pid].sort(function(a,b){return b.ts-a.ts}),p={pid:pid,name:rs[0].name,lat:rs[0].lat,lng:rs[0].lng,ts:rs[0].ts,n:rs.length,reports:rs,c:{},v:{}};
 CHECKS.forEach(function(k){var y=0,n=0;rs.forEach(function(r){if(r.c[k]==="yes")y++;if(r.c[k]==="no")n++});p.v[k]=[y,n];p.c[k]=y+n===0?"unk":y>n?"yes":n>y?"no":"mixed"});return p})}
// With no need picked there is nobody to judge for, so a mixed machine reads as "partly works".
function fit(p,needs){var ks=[];(needs.length?needs:Object.keys(NEEDS)).forEach(function(n){ks=ks.concat(NEEDS[n])});
 if(!needs.length&&ks.some(function(k){return p.c[k]==="yes"})&&!ks.every(function(k){return p.c[k]==="yes"}))return"part";
 if(ks.every(function(k){return p.c[k]==="yes"}))return"ok";
 if(ks.some(function(k){return p.c[k]==="no"}))return p.c.staff==="yes"?"staff":"bad";
 return p.c.staff==="yes"?"staff":"unk"}
function samePlace(places,name,la,lo){var n=norm(name),hit=null;places.forEach(function(p){if(norm(p.name)===n&&dist(p.lat,p.lng,la,lo)<60)hit=p});return hit}
// A share link carries the reports themselves, so it works without a shared database.
function packShare(reports){var j=JSON.stringify(reports.slice(0,20).map(function(r){return[r.id.slice(0,r.id.indexOf("_")),r.pid,r.name,+r.lat.toFixed(5),+r.lng.toFixed(5),CHECKS.map(function(k){return r.c[k]==="yes"?"y":r.c[k]==="no"?"n":"u"}).join(""),r.h||0,r.ts]}));
 return btoa(Array.from(new TextEncoder().encode(j),function(b){return String.fromCharCode(b)}).join("")).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}
function unpackShare(s){try{var b=atob(s.replace(/-/g,"+").replace(/_/g,"/")),a=JSON.parse(new TextDecoder().decode(Uint8Array.from(b,function(c){return c.charCodeAt(0)})));
 return a.slice(0,20).map(function(x){var c={};CHECKS.forEach(function(k,i){c[k]={y:"yes",n:"no"}[String(x[5])[i]]||"unk"});return clean({id:x[0]+"_"+x[1],pid:x[1],name:x[2],lat:x[3],lng:x[4],c:c,h:x[6],ts:x[7]})}).filter(Boolean)}catch(e){return[]}}
function far(m){return m<1000?Math.round(m/10)*10+" m":(m/1000).toFixed(m<1e4?1:0)+" km"}
function csv(places){function q(v){v=String(v);if(/^[=+\-@\t\r]/.test(v)&&isNaN(v))v="'"+v;return'"'+v.replace(/"/g,'""')+'"'}
 return"\ufeff"+[["name","lat","lng","reports","latest"].concat(CHECKS)].concat(places.map(function(p){return[p.name,p.lat,p.lng,p.n,new Date(p.ts).toISOString().slice(0,10)].concat(CHECKS.map(function(k){return p.c[k]}))})).map(function(r){return r.map(q).join(",")}).join("\r\n")}
