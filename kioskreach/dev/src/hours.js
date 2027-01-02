// Reads the common part of OpenStreetMap opening_hours. Anything it does not fully understand gives null, and the page then shows the original text instead of guessing.
var DAYS=["Mo","Tu","We","Th","Fr","Sa","Su"];
function hoursWeek(s){s=String(s||"").trim();if(!s)return null;if(/^24\/7$/.test(s))return"always";
 if(/\|\||"|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|week|easter|sunrise|sunset|dawn|dusk|SH)\b|\[|\+|\d{4}/i.test(s))return null;
 var wk=[[],[],[],[],[],[],[]],ok=false,plain=false;/* "10:00-13:00; 16:00-19:00" without days means both */
 var rules=s.replace(/(\d|off|closed)\s*,\s*(?=(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)\b)/g,"$1;&").split(";");
 for(var i=0;i<rules.length;i++){var r=rules[i].trim(),add=r[0]==="&";if(add)r=r.slice(1).trim();if(!r)continue;
  var m=/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)(?:\s*-\s*(?:Mo|Tu|We|Th|Fr|Sa|Su))?\s*,?\s*)*):?\s*(off|closed|24\/7|(?:\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}\s*,?\s*)+)$/.exec(r);if(!m)return null;
  var ds=[],odd=false,sel=m[1].replace(/\s+/g,""),only=false;
  if(!sel)ds=[0,1,2,3,4,5,6];else{sel.split(",").forEach(function(p){if(!p)return;if(p==="PH"){only=true;return}var q=p.split("-"),a=DAYS.indexOf(q[0]),b=q[1]?DAYS.indexOf(q[1]):a;if(a<0||b<0){odd=true;return}for(var d=a,n=0;n<7;n++){ds.push(d);if(d===b)break;d=(d+1)%7}});if(odd)return null;if(!ds.length){if(only)continue;return null}}
  var iv=[];if(m[2]==="24/7")iv=[[0,1440]];else if(!/^(off|closed)$/.test(m[2])){var bad=false;m[2].split(",").forEach(function(x){x=x.trim();if(!x)return;var h=/^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/.exec(x);if(!h||+h[2]>59||+h[4]>59){bad=true;return}var a=+h[1]*60+ +h[2],b=+h[3]*60+ +h[4];if(a>1440||b>2880){bad=true;return}if(b<=a)b+=1440;iv.push([a,b])});if(bad)return null}
  if(!sel&&plain)add=true;plain=!sel;ds.forEach(function(d){wk[d]=add?wk[d].concat(iv):iv.slice()});ok=true}
 return ok?wk:null}
function hm(x){x=((x%1440)+1440)%1440;return("0"+Math.floor(x/60)).slice(-2)+":"+("0"+x%60).slice(-2)}
// wm: minutes since Monday 00:00 at the place. Returns null (unknown), {o:true,u:"22:00"|null} or {o:false,n:"08:00",d:days ahead}.
function openAt(s,wm){var wk=hoursWeek(s);if(!wk)return null;if(wk==="always")return{o:true,u:null};var W=10080,l=[];
 wk.forEach(function(v,d){v.forEach(function(x){l.push([d*1440+x[0],d*1440+x[1]])})});if(!l.length)return{o:false,n:null,d:0};
 l=l.concat(l.map(function(x){return[x[0]+W,x[1]+W]}),l.map(function(x){return[x[0]-W,x[1]-W]})).sort(function(a,b){return a[0]-b[0]});
 var end=null;l.forEach(function(x){if(end===null?x[0]<=wm&&wm<x[1]:x[0]<=end&&x[1]>end)end=x[1]});
 if(end!==null)return{o:true,u:end-wm>=W-1440?null:hm(end),m:end-wm};
 var nx=l.find(function(x){return x[0]>wm});return{o:false,n:hm(nx[0]),d:Math.floor(nx[0]/1440)-Math.floor(wm/1440),m:nx[0]-wm}}
