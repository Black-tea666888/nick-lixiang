// What brands have published about their kiosks. Never counted as a report and never used for "works / doesn't work".
// f: low = the picture can be moved lower (it may still be too high for some), voice, keys, big = zoom, staff = counter order.
var BRANDS={Q38076:"m",Q524757:"k",Q249525:"l"};
var FACTS=[
 {b:"m",c:"TW",f:["low"],scope:"sc_some",tip:"tip_tw",d:"2024-06",u:"https://news.mcdonalds.com.tw/news/20240603/index.html"},
 {b:"m",c:"KR",f:["voice"],scope:"sc_own",d:"2024-07",u:"https://www.etoday.co.kr/news/view/2375809"},
 {b:"m",c:"US",f:["low","big","voice","keys"],scope:"sc_new",d:"2023-09",u:"https://www.kioskmarketplace.com/articles/how-mcdonalds-helps-low-vision-customers-with-self-serve-kiosks/"},
 {b:"m",c:"CA",f:["low","staff"],scope:"sc_some",d:"",u:"https://www.mcdonalds.com/ca/en-ca/accessibility.html"},
 {b:"m",c:"JP",f:["low"],scope:"sc_some",tip:"tip_jp",d:"2025-08",u:"https://www.j-cast.com/2025/08/29507134.html"},
 {b:"m",c:"*",f:["low"],scope:"sc_world",d:"2025-08",u:"https://www.j-cast.com/2025/08/29507134.html"},
 {b:"k",c:"KR",f:["low","voice","big"],scope:"sc_new",d:"2026-03",u:"https://www.hankyung.com/article/202603034744g"},
 {b:"l",c:"KR",f:["low","voice","keys","big"],scope:"sc_new",d:"2024-08",u:"https://www.ntoday.co.kr/news/articleView.html?idxno=108652"}];
// [country, south, west, north, east]. Boxes stay clear of borders on purpose; anything outside falls back to "*".
var BOX=[["TW",21.8,119.3,25.35,122.1],["KR",33,125.8,38.3,129.6],["JP",30,129.7,45.6,146],["JP",24,122.9,30,131.5],["CA",49.1,-139,70,-52],
 ["US",32.8,-117.2,41.6,-69.9],["US",32.8,-124.5,41.6,-117.2],["US",25.8,-97,32.8,-79.5],["US",41.6,-122.9,48.9,-95.3],["US",41.6,-95.3,45.9,-84.9],["US",41.6,-73.3,44.9,-70.5]];
function country(la,lo){for(var i=0;i<BOX.length;i++){var b=BOX[i];if(la>=b[1]&&la<=b[3]&&lo>=b[2]&&lo<=b[4])return b[0]}return"*"}
function factOf(s){if(!s||!s.b)return null;var c=country(s.lat,s.lng);return FACTS.find(function(f){return f.b===s.b&&f.c===c})||FACTS.find(function(f){return f.b===s.b&&f.c==="*"})||null}
var WANT={wheel:"low",blind:"voice",lowv:"big"};
// For stores without reports. Needs that public data says nothing about (extra time) do not filter.
function maySuit(s,needs){var f=factOf(s);return needs.every(function(n){return n==="wheel"?s.door==="yes"||s.door==="limited":WANT[n]?!!f&&f.f.indexOf(WANT[n])>=0:true})}
function promised(s,needs){var f=factOf(s);return!!f&&needs.some(function(n){return WANT[n]&&f.f.indexOf(WANT[n])>=0})}
