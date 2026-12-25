// A small CSS 3D kiosk. Decorative for screen readers (aria-hidden): every action also has a real button next to it.
// Sizes are in centimetres times --u. Drag to turn it.
var K3CAM={all:[-10,-26,1,0,0],low:[-7,-20,.84,33,4],space:[-34,-20,.8,30,-20],pay:[-8,24,1.7,-16,-22],voice:[-6,-14,1.95,0,-20],keys:[-10,-22,1.95,12,-20],big:[-4,-16,1.45,0,34],time:[-4,16,1.6,0,40],staff:[-8,-24,.86,-36,0]};
function kiosk3d(){
 var r=el("div",null,"k3"),m=el("div",null,"k3m"),A={};r.setAttribute("aria-hidden","true");r.appendChild(m);
 function add(p,c){var e=el("span",null,c);p.appendChild(e);return e}
 var floor=add(m,"k3floor");A.space=add(floor,"k3pad");
 var b=add(m,"k3box");["bk","l","r","tp"].forEach(function(f){add(b,"f "+f)});var fr=add(b,"f fr");
 A.big=add(fr,"k3scr");var ui=add(A.big,"k3ui");add(ui,"k3bar");for(var i=0;i<6;i++)add(ui,"k3tile");add(ui,"k3go");add(A.big,"k3ok");
 A.time=add(A.big,"k3clock");A.keys=add(fr,"k3keys");for(i=0;i<6;i++)add(A.keys,"");A.voice=add(fr,"k3jack");A.pay=add(fr,"k3card");add(A.pay,"");add(fr,"k3slot");
 A.low=add(m,"k3line");A.low.appendChild(el("i"));
 var seat=add(m,"k3seat");seat.innerHTML='<svg viewBox="0 0 90 130"><g fill="none" stroke="#17191C" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><circle cx="34" cy="98" r="27"/><path d="M32 42v34h26l8 34h12M20 56v34"/></g><circle cx="33" cy="22" r="11" fill="#17191C"/><circle cx="70" cy="122" r="6" fill="#17191C"/><g class="arm"><path d="M34 48H82" stroke="#17191C" stroke-width="7" stroke-linecap="round"/><circle cx="82" cy="48" r="5" fill="#17191C"/></g></svg>';
 A.staff=add(m,"k3staff");A.staff.innerHTML='<svg viewBox="0 0 60 170"><circle cx="30" cy="16" r="13" fill="#17191C"/><path d="M10 40q20-12 40 0l5 50H42l-3 76H33l-3-60-3 60h-6l-3-76H5z" fill="#17191C"/><path d="M19 52h22v30H19z" fill="#FFC72C"/></svg>';
 var calm=matchMedia("(prefers-reduced-motion: reduce)"),rx,ry,cur="all",moved=false,vx=0;
 function turn(x,y){rx=Math.max(-55,Math.min(8,x));ry=y;m.style.setProperty("--rx",rx+"deg");m.style.setProperty("--ry",ry+"deg")}
 var api={el:r,moved:function(){return moved},cur:function(){return cur},focus:function(k){vx=0;r.classList.remove("drag");var c=K3CAM[k]||K3CAM.all;cur=k;turn(c[0],c[1]);m.style.setProperty("--z",c[2]);m.style.setProperty("--tx",c[3]);m.style.setProperty("--ty",c[4]);Object.keys(A).forEach(function(x){A[x].classList.toggle("hot",x===k)});r.classList.toggle("showlow",k==="low");r.classList.toggle("close",c[2]>1.3)},
  paint:function(c){Object.keys(A).forEach(function(k){A[k].classList.toggle("y",c[k]==="yes");A[k].classList.toggle("n",c[k]==="no")})},
  height:function(h){var v=Math.max(50,Math.min(200,h||REACH)),far=v>REACH;m.style.setProperty("--h",Math.min(v,162));A.low.firstChild.textContent=v+" cm";A.low.classList.toggle("far",far);r.classList.toggle("cant",far);m.style.setProperty("--arm",-Math.asin(Math.max(-1,Math.min(1,(Math.min(v,REACH+4)-82)/62)))*180/Math.PI+"deg")},
  demo:function(k){api.focus(k);r.classList.toggle("lowmode",k==="low");r.classList.toggle("bigmode",k==="big");if(k==="low")api.height(110)}};
 // A five-second story: out of reach, the screen comes down, the hand gets there. Plays once, tap to see it again.
 var T=[];api.story=function(){T.forEach(clearTimeout);T=[];function at(ms,f){T.push(setTimeout(f,ms))}function end(){r.classList.add("lowmode");api.height(100);r.classList.add("done")}
  r.classList.remove("done","lowmode");api.focus("low");A.low.classList.remove("hot");r.classList.remove("showlow");if(calm.matches)return end();
  api.height(165);turn(-10,-62);at(350,function(){turn(-7,-22)});at(1500,function(){r.classList.add("lowmode");api.height(100)});at(2500,end)};
 // Drag follows the finger once per frame, then glides to a stop.
 var g=null,px=0,py=0,raf=0;
 function step(){raf=0;if(g){vx=(px-g[0])*.5;turn(rx-(py-g[1])*.3,ry+vx);g=[px,py];return}
  if(Math.abs(vx)>.15&&r.isConnected){vx*=.9;turn(rx,ry+vx);raf=requestAnimationFrame(step)}else r.classList.remove("drag")}
 r.addEventListener("pointerdown",function(e){g=[px=e.clientX,py=e.clientY];vx=0;r.setPointerCapture(e.pointerId);r.classList.add("drag")});
 r.addEventListener("pointermove",function(e){if(!g)return;moved=true;px=e.clientX;py=e.clientY;if(!raf)raf=requestAnimationFrame(step)});
 ["pointerup","pointercancel"].forEach(function(n){r.addEventListener(n,function(){if(!g)return;if(raf)cancelAnimationFrame(raf);if(px!==g[0]||py!==g[1])step();g=null;raf=0;vx=calm.matches?0:Math.max(-7,Math.min(7,vx));if(!raf)raf=requestAnimationFrame(step)})});
 api.focus("all");api.height(REACH);return api}
