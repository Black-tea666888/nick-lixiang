// The Earth on the first screen, drawn live: clouds drift, a finger or the mouse turns it, and day sweeps into night.
// The still picture stays underneath until this is ready, and remains the only thing shown when WebGL 2 is missing or slow.
const E = document.getElementById('earth'), header = E.closest('header') || E.parentElement.parentElement;
const small = matchMedia('(max-width:760px)').matches, force = /[?&]live=1/.test(location.search);
const cv = document.createElement('canvas'); cv.className = 'live';
const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: !force });

const VS = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
const FS = `#version 300 es
precision highp float;precision highp sampler2D;
uniform sampler2D uDay,uMap;uniform vec2 uRes;uniform float uSpan,uT,uN;uniform vec3 C,U,Rt,uSun;out vec4 o;
const float R=1676.,TOP=184.,D=1.6,PI=3.14159265;
float ss(float a,float b,float x){return smoothstep(a,b,x);}
float map(float n,vec2 q,vec2 dx,vec2 dy){return textureGrad(uMap,vec2(q.x,(clamp(q.y,.002,.998)+n)/3.),dx*vec2(1.,1./3.),dy*vec2(1.,1./3.)).r;}
vec3 tone(vec3 c){c=clamp(c,0.,4.);c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}
void main(){float K=uSpan/uRes.x;vec2 f=vec2(gl_FragCoord.x-uRes.x*.5,uRes.y-gl_FragCoord.y)*K;float px=f.x,py=TOP+R-f.y,sq=sqrt(D*D-1.);
 vec3 cam=C*D,d=normalize(-C*(R*sq)+U*py+Rt*px);float b=dot(cam,d),q=b*b-(D*D-1.),r=length(vec2(px,py)),cover=clamp((R-r)/K+.5,0.,1.);
 vec3 n1=normalize(cam-d*b),L=vec3(0.);float ang=dot(n1,uSun),alt=max(sqrt(max(D*D-b*b,0.))-1.,0.);
 float litD=ss(-.5,.8,ang)*.8+.35,litN=ss(-.6,.5,ang)*.55+.12;
 {float a=exp(-alt/.0062),e=exp(-alt/.0165);vec3 h=litD*vec3(.62*a*a+.06*e,.945*a*a+.3*a+.1*e,1.4*a+.36*e);
  float a2=exp(-alt/.007),e2=exp(-alt/.028),gx=min(abs(alt-.0145)/.0062,8.),g=exp(-gx*gx);vec3 k=litN*vec3(.10*a2+.012*e2,.34*a2+.05*e2,.85*a2+.16*e2)+vec3(.006,.026,.018)*g*uN*uN;L=mix(h,k,uN)*(1.-cover);}
 if(cover>0.){float t=-b-sqrt(max(q,0.));vec3 p=normalize(cam+d*t);float mu=clamp(-dot(d,p),0.,1.);
  vec2 uv=vec2(atan(p.y,p.x)/(2.*PI)+.5,.5-asin(clamp(p.z,-1.,1.))/PI),dx=dFdx(uv),dy=dFdy(uv);dx.x-=round(dx.x);dy.x-=round(dy.x);dx=clamp(dx,-.02,.02);dy=clamp(dy,-.02,.02);
  vec3 alb=pow(textureGrad(uDay,uv,dx,dy).rgb,vec3(2.2));float sea=map(1.,uv,dx,dy);vec2 cu=uv+vec2(uT*.0012,0.);float ca=map(2.,cu,dx,dy),cs=map(2.,cu+vec2(.0016,-.0022),dx,dy);
  float s=dot(p,uSun),df=clamp(s,0.,1.),day=ss(-.10,.20,s),fr=pow(1.-mu,3.2);
  vec3 A=alb*(df*2.05+.04)*(1.-cs*.45*(1.-ca));vec3 h=normalize(uSun-d);A+=vec3(1.,.86,.66)*pow(clamp(dot(p,h),0.,1.),46.)*sea*.13*(1.-ca);
  float cl=(df*1.22+.04)*(.74+.42*ca);A=mix(A,vec3(cl,cl*1.02,cl*1.06),ca);
  float hz=clamp(fr+.02,0.,.9);A=mix(A,vec3(.29,.667,1.45)*litD,hz);
  A=mix(A,A*vec3(1.35,.72,.42),ss(.34,.04,s)*.75);
  float lt=pow(map(0.,uv,dx,dy),1.87),bl=(textureLod(uMap,vec2(uv.x,uv.y/3.),2.6).r+textureLod(uMap,vec2(uv.x,uv.y/3.),4.).r*.8);bl=pow(bl*.55,1.75);
  float I=(lt*8.+bl*1.15)*(1.-.5*ca);float g=alb.g;vec3 B=vec3(.0035,.0065,.016)+vec3(.012,.017,.03)*g*2.+vec3(.012,.017,.03)*ca;B+=vec3(1.,.60,.24)*I+vec3(1.,.9,.7)*I*I*.1;
  float hn=clamp(fr*.8,0.,.75);B=mix(B,vec3(.07,.26,.68)*litN,hn);
  L+=mix(B,A,day)*cover;}
 float fd=(1.-.93*ss(571.,1000.,f.y))*ss(2.,150.,f.y);vec3 c=tone(L*fd);c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;o=vec4(c,1.);}`;

const V = { add: (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], nm: (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, cr: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] };

async function start() {
  const sh = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); return h; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  const size = small || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 8192 || innerWidth * devicePixelRatio < 1100 ? '2k' : '4k';
  const get = async (n) => createImageBitmap(await (await fetch(new URL(`tex/live/${n}-${size}.webp`, import.meta.url))).blob());
  const [day, map] = await Promise.all([get('day'), get('map')]);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn('earth', gl.getProgramInfoLog(pr)); return; }
  gl.useProgram(pr); const an = gl.getExtension('EXT_texture_filter_anisotropic');
  const tex = async (unit, im, inner, fmt) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, inner, fmt, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); im.close(); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4); await new Promise((r) => setTimeout(r, 60)); };
  await tex(0, day, gl.RGB8, gl.RGB); await tex(1, map, gl.R8, gl.RED);
  const u = (n) => gl.getUniformLocation(pr, n), un = Object.fromEntries(['uDay', 'uMap', 'uRes', 'uSpan', 'uT', 'uN', 'C', 'U', 'Rt', 'uSun'].map((n) => [n, u(n)]));
  gl.uniform1i(un.uDay, 0); gl.uniform1i(un.uMap, 1);

  // --- where we look: home is just south of Taiwan, looking north
  const HOME = [-6.5, 121]; let lat = HOME[0], lon = HOME[1], vx = 0, vy = 0, night = E.dataset.k === 'night' ? 1 : 0, drag = null, touched = 0, mx = 0, my = 0, px = 0, py = 0, q = 1, W = 0, H = 0;
  const size2 = () => { const w = E.clientWidth, h = E.clientHeight, k = Math.min(devicePixelRatio || 1, 2) * q, m = Math.min(1, 2300 / (w * k)); W = Math.round(w * k * m); H = Math.round(h * k * m); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } dirty = true; };
  let dirty = true; new ResizeObserver(size2).observe(E); size2();
  let sway = 0; // left alone, the Earth rocks gently from side to side
  const draw = (t) => { const la = (lat + py) * Math.PI / 180, lo = (lon + px + sway) * Math.PI / 180, C = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)], Rt = V.nm(V.cr([0, 0, 1], C)), U = V.cr(C, Rt);
    // the Sun goes round the edge of the Earth between day and night, so the shadow really crosses the ground
    const e = night * night * (3 - 2 * night), a = V.nm([0.5, 0.72, 0.5]), b = V.nm([-0.87, 0.48, 0]), th = Math.acos(V.dt(a, b)), k0 = Math.sin((1 - e) * th) / Math.sin(th), k1 = Math.sin(e * th) / Math.sin(th), m = [0, 1, 2].map((i) => a[i] * k0 + b[i] * k1);
    const S = V.nm(V.add(V.add([C[0] * m[0], C[1] * m[0], C[2] * m[0]], U, m[1]), Rt, m[2]));
    gl.viewport(0, 0, W, H); gl.uniform2f(un.uRes, W, H); gl.uniform1f(un.uSpan, W / H < 1.8 ? 1376 : 2400); gl.uniform1f(un.uT, t); gl.uniform1f(un.uN, e); gl.uniform3fv(un.C, C); gl.uniform3fv(un.U, U); gl.uniform3fv(un.Rt, Rt); gl.uniform3fv(un.uSun, S); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  // --- turning it by hand
  const onEarth = (e) => { if (e.target.closest('a,button,input')) return false; const r = E.getBoundingClientRect(), k = (W / H < 1.8 ? 1376 : 2400) / r.width, x = (e.clientX - r.left - r.width / 2) * k, y = 184 + 1676 - (e.clientY - r.top) * k; return Math.hypot(x, y) < 1676; };
  const rate = () => 85 / Math.min(E.clientWidth, 1500);
  header.addEventListener('pointerdown', (e) => { if (dead || e.button || !onEarth(e)) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }; vx = vy = 0; touched = performance.now(); header.classList.add('turning'); try { header.setPointerCapture(e.pointerId); } catch (_) {} });
  header.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) { const k = rate(), dx = (e.clientX - drag.x) * k, dy = e.pointerType === 'mouse' ? (e.clientY - drag.y) * k : 0, n = performance.now(), dt = Math.max(8, n - drag.t); lon -= dx; lat = Math.max(-62, Math.min(48, lat + dy)); vx = vx * 0.6 - dx / dt * 0.4; vy = vy * 0.6 + dy / dt * 0.4; drag.x = e.clientX; drag.y = e.clientY; drag.t = n; touched = n; dirty = true; }
    else if (e.pointerType === 'mouse') { header.classList.toggle('grab', !dead && onEarth(e)); mx = (e.clientX / innerWidth - 0.5) * 5; my = (0.5 - e.clientY / innerHeight) * 3; } }, { passive: true });
  const drop = (e) => { if (!drag || e.pointerId !== drag.id) return; if (performance.now() - drag.t > 90) vx = vy = 0; drag = null; touched = performance.now(); header.classList.remove('turning'); };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => header.addEventListener(t, drop));
  header.addEventListener('pointerleave', () => { mx = my = 0; });

  // --- keep it light: only while visible, half rate when idle, sharper or softer depending on the device
  let seen = true, last = 0, prev = performance.now(), slow = 0, fast = 0, T = 0, sw = 0, live = false;
  new IntersectionObserver((a) => { seen = a[0].isIntersecting; if (seen) kick(); }).observe(E);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); }); let raf = 0, dead = false;
  const kick = () => { if (!raf && !dead) { prev = performance.now(); raf = requestAnimationFrame(tick); } };
  const tick = (now) => { raf = 0; if (!seen || document.hidden || document.querySelector('dialog[open]')) { setTimeout(() => { if (seen && !document.hidden) kick(); }, 500); return; }
    const gap = now - prev, dt = Math.min(60, gap); prev = now; raf = requestAnimationFrame(tick);
    const want = E.dataset.k === 'night' ? 1 : 0, busy = drag || Math.abs(vx) + Math.abs(vy) > 0.002 || night !== want || dirty || Math.abs(mx - px) + Math.abs(my - py) > 0.03;
    if (force) { /* test pages keep full quality */ } else if (gap > 40) { if (++slow > 14) { slow = 0; if (q > 0.45) { q *= 0.75; size2(); } else { stop(); return; } } } else if (slow > 0) slow -= 0.25;
    if (!busy && now - last < 15) return; const st = now - last; last = now;
    T += Math.min(80, st) / 1000; if (night !== want) night = Math.max(0, Math.min(1, night + Math.sign(want - night) * dt / 1500));
    px += (mx - px) * 0.06; py += (my - py) * 0.06;
    if (!drag) { lon += vx * dt; lat = Math.max(-62, Math.min(48, lat + vy * dt)); const f = Math.exp(-dt / 900); vx *= f; vy *= f;
      if (touched && now - touched > 4000) { let d = ((HOME[1] - lon + 540) % 360 + 360) % 360 - 180; const g = 1 - Math.exp(-dt / 800); lon += d * g; lat += (HOME[0] - lat) * g; if (Math.abs(d) < 0.02) { lon = HOME[1]; lat = HOME[0]; touched = 0; } } }
    if (!drag) sw += dt / 1000; sway = 9 * Math.sin(sw * 0.45); dirty = false; draw(T); if (!live) { live = true; requestAnimationFrame(() => { E.classList.add('islive'); header.classList.add('canturn'); dispatchEvent(new Event('earth-live')); }); } };
  // too slow even at low resolution, or the graphics card gave up: go back to the still picture
  const stop = () => { dead = true; cancelAnimationFrame(raf); E.classList.remove('islive'); header.classList.remove('canturn', 'grab', 'turning'); drag = null; setTimeout(() => cv.remove(), 1500); };
  cv.addEventListener('webglcontextlost', stop);
  E.append(cv); kick(); window.__earthLive = { look: (a, b) => { lat = a; lon = b; touched = performance.now(); dirty = true; }, still: (a, b, n) => { lat = a; lon = b; night = n; touched = 0; draw(T); }, state: () => ({ lat, lon, night, q, W, H }) };
}
// computers without a graphics card would draw this on the processor and make the page heavy: they keep the still picture
const info = gl && gl.getExtension('WEBGL_debug_renderer_info'), name = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
if (gl && (force || !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name))) start().catch((e) => console.warn('earth', e));
