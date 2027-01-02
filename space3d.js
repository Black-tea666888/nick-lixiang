// Interactive 3D solar system — textures: Solar System Scope (CC BY 4.0)
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { V, fbm, PAINT, SHAPE, paintRow, shapePositions } from './space3d-paint.js';

const box = document.getElementById('orrery');
const LOW = matchMedia('(pointer:coarse)').matches || innerWidth < 760 || (navigator.hardwareConcurrency || 8) <= 4;
const SEG = LOW ? 32 : 64;
// Heavy work stays out of the way of scrolling: surfaces are computed in a worker, and pictures go to the GPU one per quiet moment.
let lastScroll = performance.now(); addEventListener('scroll', () => { lastScroll = performance.now(); }, { passive: true });
const calmQ = []; let calmOn = false;
const calmStep = () => { if (!calmQ.length) { calmOn = false; return; } if (!away && performance.now() - lastScroll > 140) calmQ.shift()(); setTimeout(() => requestAnimationFrame(calmStep), 16); };
const calm = (f) => { calmQ.push(f); if (!calmOn) { calmOn = true; requestAnimationFrame(calmStep); } };
const jobs = new Map(); let jobN = 0, worker = null;
const bakeHere = (j) => { // no worker on this browser: same work in thin slices between frames
  if (j.m.kind === 'shape') { calm(() => { shapePositions(j.m.a, j.m.r, SHAPE[j.m.id]); j.done(j.m); }); return; }
  const { w, h, id } = j.m, a = new Uint8ClampedArray(w * h * 4); let y = 0; const go = () => { const t0 = performance.now(); while (y < h && performance.now() - t0 < 5) paintRow(a, y++, w, h, PAINT[id]); if (y < h) setTimeout(go, 8); else calm(() => j.done({ a })); }; go(); };
const bake = (m, done) => { const n = ++jobN, j = { m, done }; jobs.set(n, j);
  if (worker === null) { try { worker = new Worker(new URL('./space3d-worker.js', import.meta.url), { type: 'module' }); worker.onmessage = (e) => { const k = jobs.get(e.data.n); jobs.delete(e.data.n); if (k) calm(() => k.done(e.data)); }; worker.onerror = () => { worker = false; const left = [...jobs.values()]; jobs.clear(); left.forEach(bakeHere); }; } catch (e) { worker = false; } }
  if (worker) worker.postMessage({ n, ...m }); else { jobs.delete(n); bakeHere(j); } };
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: !LOW, alpha: false, powerPreference: 'high-performance' }); } catch (e) { renderer = null; }
if (renderer && box) {
  let started = false; const start = () => { if (started) return; started = true; lazy.disconnect(); const begin = () => { if (performance.now() - lastScroll > 140 || box.getBoundingClientRect().top < innerHeight * 1.3) init(); else setTimeout(begin, 60); }; begin(); };
  const lazy = new IntersectionObserver((es) => { if (es[0].isIntersecting) start(); }, { rootMargin: '1500px' }); lazy.observe(box);
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
  addEventListener('load', () => idle(start, { timeout: 4000 }), { once: true });
} else if (box) fallback2d();

// No WebGL on this device: a textured CSS globe, with the same buttons, facts and tour
function fallback2d() {
  const TEX = { sun: 'sun', mercury: 'mercury', venus: 'venus', earth: 'earth', mars: 'mars', jupiter: 'jupiter', saturn: 'saturn', uranus: 'uranus', neptune: 'neptune', moon: 'moon' };
  const g = document.createElement('div'); g.className = 'nog'; g.setAttribute('aria-hidden', 'true'); g.innerHTML = '<i class="nog-ball"></i><i class="nog-ring"></i><i class="nog-ring f"></i>'; box.appendChild(g); box.classList.add('nogl');
  const pick = (id) => { selP = id; showInfo(id); const t = TEX[id]; box.classList.toggle('globe', !!t); g.classList.toggle('ringed', id === 'saturn'); g.classList.toggle('glow', id === 'sun'); if (t) g.firstChild.style.backgroundImage = `url(tex/${t}.jpg)`; };
  const home = () => { selP = null; showInfo(null); box.classList.remove('globe'); };
  document.querySelectorAll('.psel').forEach((b) => { b.onclick = () => pick(b.dataset.p); });
  document.getElementById('overview').onclick = home;
  box.addEventListener('click', (e) => { const b = e.target.closest('.stage [data-p]'); if (b) { e.stopPropagation(); e.preventDefault(); pick(b.dataset.p); } }, true);
  window.__space3d = { focus: pick, home, zoom() {}, zf: () => 1 };
}

// Building the scene is split into short pieces, so a finger on the page always goes first.
// Far from this part of the page nothing is prepared, so what the visitor is looking at stays smooth; it goes on when they come back.
let away = false; const watchAway = (el) => { if ('IntersectionObserver' in window) new IntersectionObserver((e) => { away = !e[e.length - 1].isIntersecting; }, { rootMargin: '2200px 0px' }).observe(el); };
const breathe = () => new Promise((r) => { const t0 = performance.now(), w = () => (away ? setTimeout(w, 120) : performance.now() - lastScroll < 90 && performance.now() - t0 < 350 ? setTimeout(w, 30) : r()); setTimeout(w, 0); });
async function init() {
  watchAway(box);
  box.classList.add('gl');
  let pr = Math.min(devicePixelRatio, LOW ? 1 : 1.5); renderer.setPixelRatio(pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  box.prepend(renderer.domElement);
  renderer.domElement.className = 'gl-canvas';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
  

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.enablePan = false; controls.enableZoom = false;
  controls.rotateSpeed = 0.5; controls.minPolarAngle = 0.2; controls.maxPolarAngle = Math.PI - 0.2;
  if (matchMedia('(pointer:coarse)').matches) controls.enabled = false; // keep page scroll on phones

  const tl = new THREE.TextureLoader();
  const tex = (f) => { const t = tl.load('tex/' + f, (t) => calm(() => renderer.initTexture(t))); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

  await breathe();
  // atmosphere: density from how close each view ray passes to the planet, so it fades softly into space and dims on the night side
  const ATM = 1.09;
  const atmo = (r, color, k = 1, H = 0.018) => new THREE.Mesh(new THREE.SphereGeometry(r * ATM, SEG, SEG * 0.75), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Color(color) }, k: { value: k }, R: { value: r }, H: { value: H } },
    vertexShader: 'varying vec3 vW; varying vec3 vC; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; vC = (modelMatrix * vec4(0.,0.,0.,1.)).xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 c; uniform float k, R, H; varying vec3 vW, vC;
void main(){ vec3 rd = normalize(vW - cameraPosition), oc = cameraPosition - vC; float t = -dot(oc, rd); vec3 q = oc + rd * t; float b = length(q) / R;
 float a, day; vec3 sun = normalize(-vC);
 if (b >= 1.) { float h = (b - 1.) / ${(ATM - 1).toFixed(3)}; a = exp(-(b - 1.) / H) * smoothstep(1., .55, h); day = dot(q / (b * R), sun); }
 else { float z = sqrt(1. - b * b); vec3 n = (q - rd * z * R) / R; a = pow(1. - z, 3.2) * .95 + .05; day = dot(n, sun); }
 day = smoothstep(-.22, .35, day); gl_FragColor = vec4(mix(c, vec3(1.), .25 * a * day), a * day * k);
 #include <colorspace_fragment>
}` }));
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 20), new THREE.MeshBasicMaterial({ map: tex('stars.jpg'), side: THREE.BackSide, color: 0x8899aa }));
  scene.add(sky);

  await breathe();
  // Sun
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xffa640 }); tl.load('tex/sun.jpg', (t) => { t.colorSpace = THREE.SRGBColorSpace; sunMat.map = t; sunMat.color.set(0xffffff); sunMat.needsUpdate = true; });
  const sun = new THREE.Mesh(new THREE.SphereGeometry(10, SEG, SEG * 0.75), sunMat);
  sun.userData.id = 'sun'; scene.add(sun);
  const glowC = document.createElement('canvas'); glowC.width = glowC.height = 256;
  const g = glowC.getContext('2d'); const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,220,140,0.9)'); grad.addColorStop(0.25, 'rgba(255,160,60,0.45)'); grad.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowC), blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.set(46, 46, 1); sun.add(glow);
  scene.add(new THREE.PointLight(0xffffff, 2.2, 0, 0));
  scene.add(new THREE.AmbientLight(0x334466, 0.35));

  await breathe();
  // Planets (sizes and distances compressed so everything fits)
  const P = [
    ['mercury', 1.2, 18, 0.88, 'mercury.jpg'],
    ['venus', 2.2, 26, 2.25, 'venus.jpg'],
    ['earth', 2.4, 35, 3.65, 'earth.jpg'],
    ['mars', 1.6, 44, 6.87, 'mars.jpg'],
    ['jupiter', 6.5, 60, 20, 'jupiter.jpg'],
    ['saturn', 5.4, 78, 32, 'saturn.jpg'],
    ['uranus', 3.6, 94, 46, 'uranus.jpg'],
    ['neptune', 3.5, 108, 60, 'neptune.jpg'],
  ];
  const bodies = [sun]; const planets = {}; const extras = {}; const spin = []; const T = {}; const small = [];
  const addHit = (obj, rad) => { const h = new THREE.Mesh(new THREE.SphereGeometry(rad, 10, 8), new THREE.MeshBasicMaterial({ visible: false })); h.userData = obj.userData; obj.userData.mesh = obj; obj.add(h); bodies.push(h); };
  const smallMoon = (parent, r, dist, speed, color, tilt = 0, id, pid) => { const piv = new THREE.Object3D(); piv.rotation.z = tilt; piv.rotation.y = Math.random() * 6; const mo = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), new THREE.MeshStandardMaterial({ color, roughness: 1 })); mo.position.x = dist; piv.add(mo); parent.add(piv); spin.push([piv, speed]); if (id) { mo.userData = { id, r, parent: pid, out: true }; T[id] = mo; small.push(mo); addHit(mo, Math.max(r * 3, 1.1)); } return mo; };
  P.forEach(([id, r, d, period, map], i) => {
    const pivot = new THREE.Object3D(); pivot.rotation.y = i * 1.7 + 0.6; scene.add(pivot);
    const mat = new THREE.MeshStandardMaterial({ map: tex(map), roughness: 1, metalness: 0 });
    if (id === 'earth') { mat.normalMap = tl.load('tex/earth_n.jpg'); mat.normalScale.set(0.6, 0.6);
      const lt = tl.load('tex/earth_lights.jpg'); lt.colorSpace = THREE.SRGBColorSpace; mat.emissiveMap = lt; mat.emissive = new THREE.Color(0xffc98a); mat.emissiveIntensity = 1.35;
      mat.userData.sunV = { value: new THREE.Vector3(1, 0, 0) };
      mat.onBeforeCompile = (sh) => { sh.uniforms.sunV = mat.userData.sunV; sh.fragmentShader = 'uniform vec3 sunV;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= smoothstep(0.12, -0.22, dot(normalize(normal), sunV));'); }; }
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, SEG, SEG * 0.75), mat);
    m.position.x = d; m.userData = { id, r, period }; pivot.add(m);
    if (id === 'earth') {
      const clouds = new THREE.Mesh(new THREE.SphereGeometry(r * 1.02, SEG, SEG * 0.75), new THREE.MeshStandardMaterial({ color: 0xffffff, alphaMap: tl.load('tex/clouds.jpg'), transparent: true, depthWrite: false }));
      m.add(clouds); m.userData.clouds = clouds;
      const moon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 32, 24), new THREE.MeshStandardMaterial({ map: tex('moon.jpg') }));
      const mp = new THREE.Object3D(); mp.add(moon); moon.position.x = 3.4; mp.rotation.z = 0.35; m.add(mp); m.userData.moon = mp; moon.userData = { id: 'moon', r: 0.65, parent: 'earth' }; extras.moon = moon;
    }
    if (id === 'saturn') {
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(r * 4.6, r * 4.6), new THREE.MeshStandardMaterial({ map: tex('saturn_ring.webp'), transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 1 }));
      m.rotation.order = 'ZXY'; m.rotation.z = 0.42; m.rotation.x = -0.15; ring.rotation.x = -Math.PI / 2; m.add(ring);   // tilt the axis itself, so rings and bands stay aligned while it spins
      const pos = (sh, ax) => { sh.vertexShader = 'varying vec3 vWP, vWC, vAx; varying vec2 vRU;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vWP=(modelMatrix*vec4(position,1.)).xyz; vWC=(modelMatrix*vec4(0.,0.,0.,1.)).xyz; vAx=normalize((modelMatrix*vec4(${ax},0.)).xyz); vRU=uv-.5;`); };
      // planet's shadow on the rings, plus fine ringlets that appear up close
      ring.material.onBeforeCompile = (sh) => { pos(sh, '0.,0.,1.'); sh.fragmentShader = 'varying vec3 vWP, vWC, vAx; varying vec2 vRU;\nfloat rh(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(fract(sin(i*127.1)*43758.5),fract(sin((i+1.)*127.1)*43758.5),f);}\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n {float q=length(vRU),w=fwidth(q);float n=(rh(q*420.)-.5)*smoothstep(1.,.3,w*420.)+(rh(q*1300.+9.)-.5)*.8*smoothstep(1.,.3,w*1300.);diffuseColor.rgb*=1.+n*.45;diffuseColor.a*=clamp(1.+n*.7,0.,1.2);}').replace('#include <opaque_fragment>', '{vec3 L=normalize(-vWP),d=vWC-vWP;float lit=dot(L,vAx)*dot(cameraPosition-vWP,vAx);outgoingLight=diffuseColor.rgb*mix(.4,1.05,step(0.,lit));float t=dot(d,L);float b=length(d-L*t)/' + r.toFixed(4) + ';if(t>0.)outgoingLight*=mix(.04,1.,smoothstep(.97,1.03,b));}\n#include <opaque_fragment>'); };
      // rings' shadow across the planet
      m.material.onBeforeCompile = (sh) => { pos(sh, '0.,1.,0.'); sh.fragmentShader = 'varying vec3 vWP, vWC, vAx; varying vec2 vRU;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', '{vec3 L=normalize(-vWP);float k=dot(L,vAx);if(abs(k)>1e-4){float t=dot(vWC-vWP,vAx)/k;if(t>0.){float q=length(vWP+L*t-vWC)/' + r.toFixed(4) + ';float s=smoothstep(1.1,1.22,q)*(1.-smoothstep(2.18,2.27,q));outgoingLight*=1.-.72*s;}}}\n#include <opaque_fragment>'); };
      m.material.customProgramCacheKey = () => 'saturn'; ring.material.customProgramCacheKey = () => 'saturn-ring';
    }
    const TILT = { earth: 0.409, mars: 0.44, jupiter: 0.055, neptune: 0.494, uranus: 1.7 };   // real axial tilts; ZXY keeps the axis fixed while the body spins about it
    if (TILT[id]) { m.rotation.order = 'ZXY'; m.rotation.z = TILT[id]; }
    if (id === 'uranus') { // thin, dark rings with the bright outer epsilon ring
      const N = 1024, c = document.createElement('canvas'); c.width = N; c.height = 1; const g = c.getContext('2d'); [[0.02, 1.5, 0.3], [0.05, 1.5, 0.3], [0.2, 2, 0.35], [0.33, 2, 0.4], [0.5, 2, 0.35], [0.58, 2, 0.4], [0.66, 2, 0.45], [0.95, 9, 0.8]].forEach(([x, w, a]) => { g.fillStyle = `rgba(200,215,222,${a})`; g.fillRect(x * N, 0, w, 1); });
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const rg = new THREE.RingGeometry(r * 1.6, r * 2.01, 160, 1), uv = rg.attributes.uv, po = rg.attributes.position; for (let k = 0; k < uv.count; k++) uv.setXY(k, (Math.hypot(po.getX(k), po.getY(k)) / r - 1.6) / 0.41, 0.5);
      const ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.75 })); ring.rotation.x = -Math.PI / 2; m.add(ring); }
    const AC = { venus: 0xffd59a, earth: 0x5fa8ff, mars: 0xff8a50, uranus: 0x9fe8f0, neptune: 0x6f8cff };
    if (AC[id]) m.add(atmo(r, AC[id], id === 'earth' ? 1 : id === 'mars' ? 0.45 : 0.6, id === 'mars' ? 0.012 : id === 'earth' ? 0.018 : 0.022));
    const orbit = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 180 }, (_, k) => new THREE.Vector3(Math.cos(k / 180 * Math.PI * 2) * d, 0, Math.sin(k / 180 * Math.PI * 2) * d))), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12 }));
    scene.add(orbit);
    const hit = new THREE.Mesh(new THREE.SphereGeometry(Math.max(r * 2.2, 4.5), 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData = m.userData; hit.userData.mesh = m; m.add(hit);
    planets[id] = { mesh: m, pivot, period, orbit }; bodies.push(hit);
  });

  await breathe();
  // --- ISS: detailed model built from its real layout (1 unit ≈ 100 m before scaling)
  const E = planets.earth.mesh;
  { const iss = new THREE.Group();
    const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    // solar blanket: dark blue cells with gold bus lines; back side gold kapton
    const cellTex = cv(128, 1024, (g, w, h) => { g.fillStyle = '#121d3f'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { const v = 18 + Math.random() * 14; g.fillStyle = `rgb(${v},${v + 14},${v + 52})`; g.fillRect(x + 1, y + 1, 6, 6); } g.fillStyle = '#b08a3c'; for (let y = 0; y < h; y += 64) g.fillRect(0, y, w, 3); g.fillRect(0, 0, 3, h); g.fillRect(w - 3, 0, 3, h); });
    const backTex = cv(64, 256, (g, w, h) => { g.fillStyle = '#b98a3a'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(80,50,10,.35)'; for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } });
    const front = new THREE.MeshStandardMaterial({ map: cellTex, metalness: 0.55, roughness: 0.32, emissive: 0x081436, emissiveIntensity: 0.35 });
    const back = new THREE.MeshStandardMaterial({ map: backTex, metalness: 0.4, roughness: 0.5 });
    // MLI-wrapped modules: off-white blankets with seams
    const mliTex = cv(256, 256, (g, w, h) => { g.fillStyle = '#e9e7e1'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 30 + Math.random() * 90, 20 + Math.random() * 60); } g.strokeStyle = 'rgba(90,90,90,.35)'; g.lineWidth = 2; for (let x = 0; x <= w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } });
    mliTex.wrapS = mliTex.wrapT = THREE.RepeatWrapping;
    const mli = new THREE.MeshStandardMaterial({ map: mliTex, roughness: 0.75, metalness: 0.05 });
    const ruTex = cv(256, 128, (g, w, h) => { g.fillStyle = '#d5d6d0'; g.fillRect(0, 0, w, h); g.fillStyle = '#9fa3a0'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(60,70,60,.25)'; g.fillRect(0, h * 0.45, w, h * 0.1); });
    const ru = new THREE.MeshStandardMaterial({ map: ruTex, roughness: 0.6, metalness: 0.2 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xbfc4cb, metalness: 0.75, roughness: 0.35 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x3a3f47, metalness: 0.6, roughness: 0.45 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f5f6, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide });
    // truss with an open lattice look
    const latTex = cv(256, 32, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#d9dde2'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3); for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 32, h); g.moveTo(x + 32, 0); g.lineTo(x, h); g.stroke(); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } });
    latTex.wrapS = THREE.RepeatWrapping; latTex.repeat.set(14, 1);
    const lattice = new THREE.MeshStandardMaterial({ map: latTex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, metalness: 0.7, roughness: 0.35 });
    const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); iss.add(m); return m; };
    add(new THREE.BoxGeometry(1.0, 0.036, 0.036), lattice);
    add(new THREE.BoxGeometry(1.0, 0.012, 0.012), dark);
    // solar array wings: four on each side, each a pair of blankets around a mast
    const SEGS = 2;
    for (const x of [-0.47, -0.34, 0.34, 0.47]) {
      add(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 16), metal, x, 0, 0, 0, 0, Math.PI / 2);
      for (const dir of [1, -1]) {
        const L = 0.35, W = 0.046, gap = 0.024, y0 = dir * (0.05 + L / 2);
        add(new THREE.CylinderGeometry(0.0035, 0.0035, L, 6), metal, x, y0, 0);
        for (const s of [-1, 1]) {
          const g = new THREE.PlaneGeometry(W, L, 1, SEGS);
          const f = add(g, front, x + s * (gap / 2 + W / 2), y0, 0.0008);
          const bk = add(g, back, x + s * (gap / 2 + W / 2), y0, -0.0008, 0, Math.PI, 0);
          f.userData.solar = bk.userData.solar = true;
        }
        add(new THREE.BoxGeometry(gap + 2 * W, 0.008, 0.008), dark, x, dir * (0.05 + L), 0);
        add(new THREE.BoxGeometry(gap + 2 * W, 0.008, 0.008), dark, x, dir * 0.05, 0);
      }
    }
    // thermal radiators hanging aft of the truss
    for (const x of [-0.2, 0.2]) for (let k = 0; k < 3; k++) add(new THREE.PlaneGeometry(0.07, 0.11), white, x + (k - 1) * 0.004, -0.02, -0.07 - k * 0.115, Math.PI / 2, 0, 0);
    for (const x of [-0.2, 0.2]) add(new THREE.BoxGeometry(0.012, 0.012, 0.36), metal, x, -0.02, -0.2);
    // pressurised modules along Z
    const mod = (r, len, z, mat = mli, x = 0, y = 0, axis = 'z') => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 28, 1), mat); m.position.set(x, y, z); if (axis === 'z') m.rotation.x = Math.PI / 2; else m.rotation.z = Math.PI / 2; iss.add(m);
      for (const e of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.01, r * 0.06, 6, 28), metal); ring.position.copy(m.position); if (axis === 'z') ring.position.z += e * len / 2; else { ring.position.x += e * len / 2; ring.rotation.y = Math.PI / 2; } iss.add(ring); } return m; };
    const node = (r, z, x = 0) => { const s = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 2.4, 24), mli); s.rotation.x = Math.PI / 2; s.position.set(x, 0, z); iss.add(s); return s; };
    mod(0.022, 0.085, 0.07);                       // Destiny lab
    node(0.024, 0.145);                            // Harmony
    mod(0.021, 0.07, 0.145, mli, 0.065, 0, 'x');   // Columbus (starboard)
    mod(0.023, 0.11, 0.145, mli, -0.085, 0, 'x');  // Kibo (port)
    add(new THREE.BoxGeometry(0.05, 0.008, 0.06), metal, -0.165, 0, 0.145);   // Kibo exposed facility
    mod(0.012, 0.04, 0.2);                         // forward docking adapter
    const dragon = new THREE.Group(); { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.019, 0.03, 20), new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.4 })); c.rotation.x = -Math.PI / 2; dragon.add(c); const t = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.025, 20), new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.6 })); t.rotation.x = Math.PI / 2; t.position.z = 0.027; dragon.add(t); }
    dragon.position.z = 0.236; iss.add(dragon);
    node(0.022, -0.035);                           // Unity
    mod(0.021, 0.07, -0.035, mli, -0.055, 0, 'x'); // Tranquility
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9fb4c8, metalness: 0.8, roughness: 0.15 })); cup.position.set(-0.055, -0.021, -0.035); cup.rotation.x = Math.PI; iss.add(cup);
    mod(0.02, 0.125, -0.13, ru);                   // Zarya
    mod(0.021, 0.13, -0.26, ru);                   // Zvezda
    mod(0.027, 0.04, -0.31, ru);                   // Zvezda aft
    const prog = mod(0.014, 0.05, -0.355, new THREE.MeshStandardMaterial({ color: 0xbfc3b8, roughness: 0.6 }));
    // Russian solar wings
    for (const [z, span, w] of [[-0.25, 0.13, 0.034], [-0.12, 0.08, 0.026]]) for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(span, w); add(g, front, s * (0.03 + span / 2), 0, z, -Math.PI / 2, 0, 0); add(g, back, s * (0.03 + span / 2), -0.001, z, Math.PI / 2, 0, 0); }
    // Soyuz on a Russian port
    { const sy = new THREE.Group(); const o = new THREE.Mesh(new THREE.SphereGeometry(0.011, 14, 10), new THREE.MeshStandardMaterial({ color: 0x6f7a63, roughness: 0.7 })); sy.add(o); const d = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.018, 14), new THREE.MeshStandardMaterial({ color: 0x6f7a63, roughness: 0.7 })); d.position.y = -0.02; sy.add(d); const sm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.02, 14), new THREE.MeshStandardMaterial({ color: 0x8b9180, roughness: 0.7 })); sm.position.y = -0.04; sy.add(sm); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.012), front); p.position.set(s * 0.038, -0.042, 0); p.rotation.x = -Math.PI / 2; sy.add(p); } sy.position.set(0, -0.045, -0.13); iss.add(sy); }
    // Canadarm2 along the truss
    add(new THREE.CylinderGeometry(0.004, 0.004, 0.17, 8), white, 0.06, 0.04, 0.02, 0, 0, 1.2);
    add(new THREE.CylinderGeometry(0.004, 0.004, 0.15, 8), white, 0.14, 0.09, 0.03, 0, 0, -0.9);
    iss.traverse((o) => { if (o.isMesh) o.userData.issPart = true; });
    iss.scale.setScalar(0.5); const piv = new THREE.Object3D(); piv.rotation.z = 0.9; iss.position.x = 2.95; piv.add(iss); E.add(piv); spin.push([piv, 0.9]);
    iss.userData = { id: 'iss', r: 0.62, rTrue: 0.08, parent: 'earth', rx: 0, ry: 0 }; extras.iss = iss; addHit(iss, 0.9); }
  addHit(extras.moon, 1.3);
  await breathe();
  // --- satellite constellation around Earth (glinting points)
  const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), a = g.createRadialGradient(16, 16, 0, 16, 16, 16); a.addColorStop(0, '#fff'); a.addColorStop(0.35, '#fff'); a.addColorStop(1, '#fff0'); g.fillStyle = a; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
  { const n = LOW ? 60 : 140, pos = new Float32Array(n * 3); const sats = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xcfe8ff, size: 0.07, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false, map: dotTex }));
    const data = Array.from({ length: n }, (_, i) => ({ r: 2.65 + Math.random() * 0.35, inc: (i % 7) * 0.45 + Math.random() * 0.1, ph: Math.random() * 6.28, sp: 0.6 + Math.random() * 0.5 }));
    sats.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3)); E.add(sats); extras.sats = sats;
    extras.satTick = (t) => { data.forEach((d, i) => { const a = d.ph + t * d.sp; const x = Math.cos(a) * d.r, z = Math.sin(a) * d.r; pos[i * 3] = x; pos[i * 3 + 1] = z * Math.sin(d.inc); pos[i * 3 + 2] = z * Math.cos(d.inc); }); sats.geometry.attributes.position.needsUpdate = true; }; }
  // --- other moons
  const J = planets.jupiter.mesh; [[0.32, 8.4, 1.8, 0xd9c27a, 'io'], [0.28, 9.6, 1.3, 0xbfae9e, 'europa'], [0.42, 11.0, 0.9, 0x8f8a83, 'ganymede'], [0.38, 12.6, 0.6, 0x6f6a64, 'callisto']].forEach(([r, d, sp, c, id]) => smallMoon(J, r, d, sp, c, 0, id, 'jupiter'));
  smallMoon(planets.saturn.mesh, 0.45, 12.5, 0.6, 0xd9a85b, 0.47, 'titan', 'saturn');
  smallMoon(planets.mars.mesh, 0.18, 2.5, 2.2, 0x8a7f74, 0, 'phobos', 'mars'); smallMoon(planets.mars.mesh, 0.12, 3.4, 1.4, 0x9a9087, 0, 'deimos', 'mars');
  smallMoon(planets.neptune.mesh, 0.3, 6.5, -0.8, 0xc9c4bd, 0.4, 'triton', 'neptune');
  await breathe();
  // --- procedural rocky bodies (noise + craters)
  const nowGeo = (r, ws, hs, fn) => { const g = new THREE.SphereGeometry(r, ws, hs), pa = g.attributes.position; shapePositions(pa.array, r, fn); g.computeVertexNormals(); return g; };
  // rocks start as plain spheres; the worker sends back their real outline
  const rockGeo = (r, ws, hs, id) => { const g = new THREE.SphereGeometry(r, ws, hs), pa = g.attributes.position; if (id !== 'ceres') g.type = 'RockGeometry'; /* keeps its shape when zoomed in */ bake({ kind: 'shape', id, r, a: pa.array.slice() }, (m) => { pa.array.set(m.a); pa.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); }); return g; };
  const surfTex = (w, h, id, done) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    const sample = PAINT[id](new V(0, 0, 1)); g.fillStyle = `rgb(${sample[0] | 0},${sample[1] | 0},${sample[2] | 0})`; g.fillRect(0, 0, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    bake({ kind: 'paint', id, w, h }, (m) => { g.putImageData(new ImageData(m.a, w, h), 0, 0); t.needsUpdate = true; if (done) done(t); }); return t; };
  const rockShapes = [11, 23, 37].map((sd) => nowGeo(0.22, 14, 10, (d) => { const n = fbm(d.x * 2 + sd, d.y * 2, d.z * 2, 3); return d.multiplyScalar(0.72 + n * 0.62).multiply(new V(1.25, 0.85, 1)); }));
  // --- give each named moon its own procedural look
  { const W = LOW ? 256 : 512, H = W / 2;
    const skin = (id) => { const m = T[id]; if (!m) return; const r = m.userData.r; m.userData.paint = id; m.geometry.dispose(); m.geometry = SHAPE[id] ? rockGeo(r, 48, 32, id) : new THREE.SphereGeometry(r, 48, 32); m.material.dispose(); m.material = new THREE.MeshStandardMaterial({ roughness: 1, map: surfTex(W, H, id) }); };
    skin('io');
    skin('europa');
    skin('ganymede');
    skin('callisto');
    skin('titan');
    skin('triton');
    skin('phobos'); skin('deimos'); }
  await breathe();
  // --- asteroid belt between Mars and Jupiter
  { const n = LOW ? 280 : 900, geo = rockShapes[0], belt = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x8d8478, roughness: 1 }), n); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, r = 49 + Math.random() * 6; v.set(Math.cos(a) * r, (Math.random() - 0.5) * 1.4, Math.sin(a) * r); q.setFromEuler(new THREE.Euler(Math.random() * 3, Math.random() * 3, Math.random() * 3)); const k = 0.4 + Math.random() * 1.4; sc.set(k, k * (0.6 + Math.random() * 0.6), k); M.compose(v, q, sc); belt.setMatrixAt(i, M); }
    const bp = new THREE.Object3D(); bp.add(belt); scene.add(bp); spin.push([bp, 0.012]); extras.belt = bp;
    const ceres = new THREE.Mesh(rockGeo(0.9, LOW ? 64 : 128, LOW ? 48 : 96, 'ceres'), new THREE.MeshStandardMaterial({ roughness: 0.95, map: surfTex(LOW ? 512 : 1024, LOW ? 256 : 512, 'ceres') })); ceres.position.set(Math.cos(2.2) * 49.5, 0.3, Math.sin(2.2) * 49.5); ceres.userData = { id: 'ceres', r: 0.9 }; bp.add(ceres); spin.push([ceres, 0.18]); T.ceres = ceres; small.push(ceres); addHit(ceres, 3);
    const bh = new THREE.Mesh(new THREE.TorusGeometry(52, 3.5, 6, 64), new THREE.MeshBasicMaterial({ visible: false })); bh.rotation.x = Math.PI / 2; bp.add(bh); extras.beltHit = bh;
    const field = new THREE.Group(); field.visible = false; bp.add(field); extras.field = field;
    const fm = new THREE.MeshStandardMaterial({ color: 0x9a9085, roughness: 1 }); const rocks = [];
    { const c = ceres.position.clone(), rad = c.clone().setY(0).normalize(), tan = new THREE.Vector3(-rad.z, 0, rad.x);
      for (let i = 0; i < 42; i++) { const m = new THREE.Mesh(rockShapes[i % 3], fm); m.position.copy(c).addScaledVector(rad, 1.6 + Math.random() * 9).addScaledVector(tan, -1.2 + Math.random() * 7).add(new THREE.Vector3(0, (Math.random() - 0.5) * 4, 0));
        const k = 0.35 + Math.random() * 1.3; m.scale.set(k * (0.8 + Math.random() * 0.5), k * (0.6 + Math.random() * 0.4), k); m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); m.userData.home = m.position.clone();
        rocks.push([m, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9, Math.random() * 6]); field.add(m); } }
    extras.fieldTick = (t, dt) => { if (!field.visible) return; for (const [m, a, b, ph] of rocks) { m.rotation.x += dt * a; m.rotation.y += dt * b; m.position.copy(m.userData.home); m.position.y += Math.sin(t * 0.8 + ph) * 0.12; } };
    extras.ceresTick = (t) => { ceres.rotation.z = Math.sin(t * 0.5) * 0.06; ceres.position.y = 0.3 + Math.sin(t * 0.7) * 0.05; }; }
  await breathe();
  // --- comet with a tail pointing away from the Sun
  { const ng = rockGeo(0.6, LOW ? 64 : 112, LOW ? 48 : 84, 'comet');
    const head = new THREE.Mesh(ng, new THREE.MeshStandardMaterial({ roughness: 1, map: surfTex(256, 128, 'comet') })); scene.add(head); head.userData = { id: 'comet', r: 1.5 };
    T.comet = head; small.push(head); addHit(head, 4); head.userData.r = 3.6; head.userData.rTrue = 0.95; head.material.color.setScalar(1.9);
    // coma and two tails are drawn in shaders: a pale curved dust tail and a straight blue gas tail, both blown away from the Sun
    const NZ = `float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float f2(vec2 p){return .55*n2(p)+.3*n2(p*2.1+7.)+.15*n2(p*4.3+3.);}`;
    const glowMat = (uniforms, vertexShader, frag) => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: NZ + frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const uT = { value: 0 }, uH = { value: head.position }, uA = { value: new THREE.Vector3(1, 0, 0) }, uB = { value: new THREE.Vector3(0, 0, 1) }, uS = { value: new THREE.Vector3() };
    const strip = new THREE.PlaneGeometry(1, 2, LOW ? 24 : 40, 1); strip.translate(0.5, 0, 0);
    const tailV = `uniform vec3 uH,uA,uB;uniform vec4 uD;varying vec2 q;void main(){float u=position.x;q=position.xy;vec3 v=normalize(cameraPosition-uH),b=uB-v*dot(uB,v),c=uH+uA*uD.x*u+b*uD.y*u*u,t=normalize(uA*uD.x+b*uD.y*2.*u);c+=normalize(cross(t,v))*position.y*mix(uD.z,uD.w,pow(u,.75));gl_Position=projectionMatrix*viewMatrix*vec4(c,1.);}`;
    const tailOf = (D, frag) => { const m = new THREE.Mesh(strip, glowMat({ uT, uH, uA, uB, uD: { value: new THREE.Vector4(...D) } }, tailV, 'uniform float uT;varying vec2 q;void main(){float u=q.x,s=q.y,e=smoothstep(1.,.6,abs(s));' + frag + '}')); m.frustumCulled = false; scene.add(m); return m; };
    const dust = tailOf([15, 5.5, 1.1, 5.2], `float n=f2(vec2(u*4.-uT*.05,s*1.6+u*1.5)),k=f2(vec2(u*2.-uT*.03,s*7.));float a=exp(-s*s*3.)*e*pow(1.-u,1.7)*smoothstep(0.,.05,u)*(.35+.75*n+.35*k);gl_FragColor=vec4(mix(vec3(1.,.93,.8),vec3(.86,.72,.6),u)*a*.72,1.);`);
    const ion = tailOf([24, 0.4, 0.75, 3.1], `float w=s+.12*sin(u*9.-uT*.5)*u,k=f2(vec2(u*2.2-uT*.16,w*8.)),n=f2(vec2(u*7.-uT*.3,w*2.5));float a=exp(-w*w*3.4)*e*pow(1.-u,1.25)*smoothstep(0.,.03,u)*(.3+1.05*k*k+.45*n);gl_FragColor=vec4(vec3(.24,.52,1.)*a*.66,1.);`);
    const coma = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glowMat({ uT, uH, uS }, `uniform vec3 uH;varying vec2 q;void main(){q=position.xy;vec4 c=viewMatrix*vec4(uH,1.);c.z-=1.3;c.xy+=position.xy*6.;gl_Position=projectionMatrix*c;}`,
      `uniform float uT;uniform vec3 uS;varying vec2 q;void main(){float r=length(q),g=.95*exp(-r*9.)+.2*exp(-r*3.2);vec2 d=q/max(r,1e-3);float f=smoothstep(-.05,.9,dot(d,normalize(uS.xy+1e-4)));float j=f2(d*4.2+vec2(3.+r*.9-uT*.05,r*.7));g+=j*j*j*3.2*f*exp(-r*5.);g*=smoothstep(1.,.45,r);gl_FragColor=vec4(mix(vec3(.86,1.,.95),vec3(.3,.78,.72),smoothstep(0.,.45,r))*g,1.);}`)); coma.frustumCulled = false; scene.add(coma);
    const parts = [coma, dust, ion], prev = new THREE.Vector3();
    extras.comet = { set visible(v) { head.visible = v; parts.forEach((m) => { m.visible = v; }); } };
    extras.cometTick = (t) => { const a = t * 0.05, x = Math.cos(a) * 120 - 60, z = Math.sin(a) * 46; prev.set(-Math.sin(a) * 120, 0, Math.cos(a) * 46);
      head.position.set(x, 4 + Math.hypot(x, z) * 0.28, z); head.rotation.y = t * 0.12; head.rotation.z = 0.3; head.rotation.x = 0.15; uT.value = t * 4;
      uA.value.copy(head.position).normalize(); uB.value.copy(prev).negate(); uB.value.addScaledVector(uA.value, -uB.value.dot(uA.value)).normalize(); uS.value.copy(uA.value).negate().transformDirection(camera.matrixWorldInverse); }; extras.cometTick(0); }

  await breathe();
  // sizing
  let narrow = false;
  const resize = () => { const w = box.clientWidth, h = box.clientHeight || w; narrow = matchMedia('(max-width:860px), (max-width:980px) and (max-height:500px) and (orientation:landscape)').matches; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(box); resize();

  // picking
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const label = document.createElement('div'); label.className = 'gl-label'; box.appendChild(label);
  const pick = (e) => { const r = renderer.domElement.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, camera); const real = [sun, ...Object.values(planets).map((q) => q.mesh), extras.moon, extras.iss, ...small].filter((o) => o && o.visible !== false);
    // the dots for satellites must not catch the tap; a small moon or station in front counts with its larger tap area
    const all = ray.intersectObjects(real, true).filter((h) => h.object.visible !== false && !h.object.isPoints), rh = all.find((h) => !(h.object.material && h.object.material.visible === false));
    const idOf = (o) => { while (o && !(o.userData && o.userData.id)) o = o.parent; return o && o.userData.id; };
    if (sel && (!rh || idOf(rh.object) === sel.userData.id)) { const nearBy = all.find((h) => ['moon', 'iss'].includes(idOf(h.object)) && idOf(h.object) !== sel.userData.id && (!rh || h.distance < rh.distance)); if (nearBy) return extras[idOf(nearBy.object)]; }
    if (rh) { let o = rh.object; while (o && !(o.userData && o.userData.id)) o = o.parent; if (o) return o.userData.mesh || o; }
    const hs = ray.intersectObjects(bodies, false).sort((a, b) => a.object.geometry.parameters.radius - b.object.geometry.parameters.radius);
    if (hs[0]) return hs[0].object.userData.mesh || hs[0].object;
    if (extras.belt.visible && !sel && ray.intersectObject(extras.beltHit, false).length) return T.ceres; return null; };
  const nameOf = (id) => PL[id][cur][0];
  let hoverEv = null; const hover = () => { const e = hoverEv; hoverEv = null; const o = pick(e); hoverObj = o; renderer.domElement.style.cursor = o ? 'pointer' : 'grab'; if (o && !sel) { const r = box.getBoundingClientRect(); label.textContent = nameOf(o.userData.id); label.style.transform = `translate(${e.clientX - r.left + 14}px,${e.clientY - r.top - 10}px)`; label.style.opacity = 1; } else label.style.opacity = 0; };
  renderer.domElement.addEventListener('pointermove', (e) => { hovering = true; if (!hoverEv) requestAnimationFrame(hover); hoverEv = e; });
  renderer.domElement.addEventListener('pointerleave', () => { label.style.opacity = 0; hovering = false; });
  let hovering = false; renderer.domElement.addEventListener('pointerenter', () => hovering = true);
  let down = null, hoverObj = null;
  let drag = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; if (sel) { drag = [e.clientX, e.clientY]; renderer.domElement.style.cursor = 'grabbing'; } });
  addEventListener('pointermove', (e) => { if (!drag || !sel) return; const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; drag = [e.clientX, e.clientY]; const o = sel; if (o === extras.iss) { o.userData.ry += dx * 0.01; o.userData.rx = Math.max(-1.4, Math.min(1.4, o.userData.rx + dy * 0.01)); return; } o.rotation.y += dx * 0.01; o.rotation.x = Math.max(-1.2, Math.min(1.2, o.rotation.x + dy * 0.01)); });
  addEventListener('pointerup', () => { if (drag) { drag = null; renderer.domElement.style.cursor = ''; } });
  renderer.domElement.addEventListener('pointerup', (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; const o = pick(e); if (o && o !== sel) focus(o.userData.id === 'sun' ? sun : o); });

  // camera views
  let sel = null, fly = null, view = null;
  const _kc = new THREE.Vector3(), _kd = new THREE.Vector3();
  function keepOut() { // never let a flight cut through a planet or moon
    const list = Object.values(planets).map((q) => q.mesh); if (extras.moon) list.push(extras.moon);
    for (const m of list) { if (!m.visible) continue; m.getWorldPosition(_kc); const R = trueR(m) * 1.12; _kd.subVectors(camera.position, _kc); const d = _kd.length(); if (d < R && d > 1e-6) camera.position.copy(_kc).add(_kd.multiplyScalar(R / d)); }
  }
  const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const isNarrow = () => narrow;
  let zf = 1, zfT = 1; // zoom factor for the selected body (1 = framed, smaller = closer)
  const trueR = (m) => { const id = m.userData.id; return id === 'sun' ? 10 : (m.userData.rTrue != null ? m.userData.rTrue : (m.userData.r || 1)); };
  const closest = (id) => id === 'earth' ? 1.22 : (id === 'phobos' || id === 'deimos') ? 2 : 1.18;   // nearest camera distance in radii (lumpy moons stick out)
  const minZ = (m) => { const id = m.userData.id, r = id === 'sun' ? 10 : m.userData.r * (id === 'saturn' ? 2.2 : id === 'uranus' ? 1.45 : (id === 'phobos' || id === 'deimos') ? 1.45 : 1); const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), D0 = r / ((isNarrow() ? 0.62 : 0.6) * halfH); return Math.max(0.02, (id === 'iss' ? 0.045 : trueR(m) * closest(id)) / D0); };
  // desktop: the free 'lane' between the text column and the zoom buttons, in px of the canvas box
  const lane = { cx: 0, half: 400, t: 0 };
  function measureLane() { const b = box.getBoundingClientRect(), w = b.width; let tr = w * 0.48; document.querySelectorAll('.space-ui .pinfo, .space-ui .sp-why' + (innerWidth < 1100 ? ', .space-ui .psels' : '')).forEach((e) => { const r = e.getBoundingClientRect(); if (r.width) tr = Math.max(tr, r.right - b.left); }); const z = box.querySelector('.zctl'); const cl = z && z.getBoundingClientRect().width ? z.getBoundingClientRect().left - b.left : w - 80; lane.cx = (tr + cl) / 2; lane.half = Math.max(120, (cl - tr) / 2); }
  let offCur = 0;
  function laneOffset(dt) { const w = box.clientWidth, h = box.clientHeight || w; if (performance.now() - lane.t > 800) { lane.t = performance.now(); measureLane(); }
    const zk = sel ? Math.max(0, Math.min(1, (zf - 0.35) / 0.65)) : 0; const want = sel && !isNarrow() ? (lane.cx - w / 2) * zk : 0;
    offCur += (want - offCur) * Math.min(1, dt * 4); if (Math.abs(want - offCur) < 0.3) offCur = want;
    if (Math.abs(offCur) > 0.5) camera.setViewOffset(w, h, -offCur, 0, w, h); else if (camera.view && camera.view.enabled) camera.clearViewOffset(); }
  function featureView(m) {
    const id = m.userData.id, r = id === 'sun' ? 10 : m.userData.r * (id === 'saturn' ? 2.2 : id === 'uranus' ? 1.45 : (id === 'phobos' || id === 'deimos') ? 1.45 : 1);
    return () => {
      const p = m.getWorldPosition(new THREE.Vector3());
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const fill = isNarrow() ? 0.62 : Math.max(0.28, Math.min(0.5, (lane.half - 44) / 1.15 / (box.clientHeight / 2 || 1)));               // planet diameter vs viewport height
      const D = Math.max(r / (fill * halfH) * (sel === m ? zf : 1), id === 'iss' ? 0.04 : trueR(m) * closest(id));
      let side;
      if (id === 'sun') side = new THREE.Vector3(0.2, 0.15, 1).normalize();
      else if (id === 'ceres') { side = p.clone().setY(0).normalize().negate(); side.y = 0.45; side.normalize(); }
      else if (id === 'comet') { const out = p.clone().setY(0).normalize(); side = new THREE.Vector3().crossVectors(out, new THREE.Vector3(0, 1, 0)).multiplyScalar(0.85).addScaledVector(out, -0.5); side.y = 0.42; side.normalize(); } // from the sunny side, so the tails sweep up and away
      else if (m.userData.out) { const out = p.clone().sub(planets[m.userData.parent].mesh.getWorldPosition(new THREE.Vector3())).normalize(), toSun = p.clone().normalize().negate(); side = toSun.clone().multiplyScalar(0.85).add(out.clone().multiplyScalar(0.55)); side.y = 0.2; side.normalize(); if (side.dot(out) < 0.4) { // the planet is on the sunny side: look from the flank, so the lit half still shows and the planet stays out of the way
          const flank = out.clone().addScaledVector(toSun, -out.dot(toSun)); flank.y = 0; if (flank.length() < 0.25) flank.crossVectors(new THREE.Vector3(0, 1, 0), toSun); flank.normalize(); side = toSun.clone().multiplyScalar(0.5).add(flank.multiplyScalar(0.85)); side.y = 0.22; side.normalize(); } }
      else { const out = p.clone().normalize(); side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), out).normalize(); side.add(out.multiplyScalar(isNarrow() ? -0.12 : -0.55)).normalize(); side.y = 0.08; side.normalize(); }
      const zd = sel === m && id !== 'iss' ? Math.max(0, Math.min(1, (0.6 - zf) / Math.max(0.05, 0.6 - minZ(m)))) : 0;   // 0 = normal framing, 1 = low flyover
      if (zd > 0 && id !== 'sun') { const toSun = p.clone().normalize().negate(); side.lerp(toSun, zd * 0.6).normalize(); }
      const pos = p.clone().add(side.clone().multiplyScalar(D));
      const fwd = p.clone().sub(pos).normalize(), right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      const zk = sel === m ? Math.max(0, Math.min(1, (zf - 0.35) / 0.65)) : 1; const shift = 0;   // desktop centring is done with a projection offset (see laneOffset)   // push planet to the right half (centred when zoomed in)
      const tgt = p.clone().sub(right.clone().multiplyScalar(shift));
      if (zd > 0) { const upv = new THREE.Vector3().crossVectors(right, fwd).normalize(); const half = THREE.MathUtils.degToRad(camera.fov / 2), th = Math.max(0, Math.asin(Math.min(1, trueR(m) / D)) - 0.42 * half), e = Math.min(1, zd * 1.6); tgt.add(upv.multiplyScalar(D * Math.tan(th) * e * e * (3 - 2 * e))); }   // keeps the horizon in the upper third
      return [pos, tgt];
    };
  }
  const overView = () => () => { const n = isNarrow(); return [new THREE.Vector3(n ? 0 : -60, n ? 170 : 115, n ? 260 : 205), new THREE.Vector3(n ? 0 : -60, 0, 0)]; };
  const isolate = (m0) => { const m = m0 && m0.userData.parent ? planets[m0.userData.parent].mesh : m0; if (extras.belt) { extras.belt.visible = !m0 || m0 === T.ceres; extras.belt.children[0].visible = !m0; extras.field.visible = m0 === T.ceres; } if (extras.sats) extras.sats.visible = !m0 || m0 === planets.earth.mesh; if (extras.comet) { extras.comet.visible = !m0 || m0 === T.comet; } for (const id in planets) { const q = planets[id]; const show = !m || q.mesh === m; q.mesh.visible = show; q.orbit.visible = !m; } sun.visible = !m || m === sun || true; };
  function go(v, dur = 1800) { const [p1, t1] = v(); fly = { t0: performance.now(), dur, p0: camera.position.clone(), q0: controls.target.clone(), v };
    // orbit-style arc when both ends are close to the same planet (e.g. Earth -> ISS)
    const hub = sel ? (sel.userData.parent ? planets[sel.userData.parent].mesh : sel) : null;
    if (hub && hub !== sun) { const c = hub.getWorldPosition(new THREE.Vector3()), R = trueR(hub); const r0 = fly.p0.distanceTo(c), r1 = p1.distanceTo(c); if (r0 < R * 9 && r1 < R * 9) fly.arc = { hub, R, rel0: fly.p0.clone().sub(c) }; }
    view = v; }
  function focus(m) {
    sel = m; zf = zfT = 1; setDeep(false); label.style.opacity = 0; box.classList.add('zoom'); controls.enabled = false;
    selP = m.userData.id; hero.classList.toggle('scrim', !!m.userData.parent && m.userData.id !== 'iss'); showInfo(selP); isolate(m === sun ? sun : m); go(featureView(m));
  }
  function home() { hero.classList.remove('scrim'); sel = null; selP = null; zf = zfT = 1; setDeep(false); box.classList.remove('zoom'); showInfo(null); isolate(null); go(overView()); controls.enabled = !matchMedia('(pointer:coarse)').matches; }
  document.getElementById('overview').onclick = () => home();
  document.querySelectorAll('.psel').forEach((b) => b.onclick = () => focus(byId(b.dataset.p)));
  function byId(id) { return id === 'sun' ? sun : (T[id] || extras[id] || planets[id].mesh); }

  // ---- zoom in on the selected body: buttons, double-click, pinch, ctrl/trackpad wheel
  const hero = box.closest('.space-hero') || box;
  let deep = false; function setDeep(v) { if (v === deep) return; deep = v; hero.classList.toggle('deep', v); }
  const zc = document.createElement('div'); zc.className = 'zctl';
  zc.innerHTML = '<button type="button" data-z="in" aria-label="Zoom in">+</button><button type="button" data-z="out" aria-label="Zoom out">−</button><button type="button" data-z="reset" aria-label="Reset zoom">⟲</button><button type="button" class="zhelp" aria-expanded="false"></button><p class="ztip"></p>';
  // on a phone the buttons are folded behind one that says what it is; it folds itself again
  const zh1 = zc.querySelector('.zhelp'), zt = zc.querySelector('.ztip'); queueMicrotask(() => box.appendChild(zt)); let zT = 0;
  const zText = () => { const en = document.documentElement.lang.startsWith('en'), o = zc.classList.contains('open'); zh1.textContent = o ? (en ? 'Close' : '收起') : (en ? 'Controls' : '操作'); zh1.setAttribute('aria-expanded', o); zt.innerHTML = (en ? ['Swipe left or right to turn it', 'Pinch with two fingers to zoom', 'Tap a moon or the station to fly there'] : ['左右滑，轉動星球', '兩指開合，放大縮小', '點月球或太空站，飛過去看']).map((x) => '<span>' + x + '</span>').join(''); };
  const zOpen = (v) => { clearTimeout(zT); if (v !== zc.classList.contains('open')) { zc.classList.toggle('open', v); zText(); } if (v) zT = setTimeout(() => zOpen(false), 9000); };
  zText(); new MutationObserver(zText).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  renderer.domElement.addEventListener('pointerdown', () => zOpen(false));
  box.appendChild(zc);
  const zoomBy = (k) => { if (!sel) return; zfT = Math.max(minZ(sel), Math.min(1, zfT * k)); };
  zc.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); if (b === zh1) { zOpen(!zc.classList.contains('open')); return; } if (zc.classList.contains('open')) zOpen(true); const z = b.dataset.z; if (z === 'in') zoomBy(0.55); else if (z === 'out') zoomBy(1 / 0.55); else zfT = 1; });
  zc.addEventListener('pointerdown', (e) => e.stopPropagation());
  renderer.domElement.addEventListener('dblclick', (e) => { if (!sel) return; e.preventDefault(); zfT = zfT > 0.6 ? Math.max(minZ(sel), 0.3) : (zfT > minZ(sel) * 1.3 ? minZ(sel) : 1); });
  renderer.domElement.addEventListener('wheel', (e) => { if (!sel) return; if (!e.ctrlKey && zfT >= 0.999 && e.deltaY > 0) return; if (!e.ctrlKey && zfT >= 0.999 && Math.abs(e.deltaY) < 40) return; e.preventDefault(); zoomBy(Math.exp(e.deltaY * (e.ctrlKey ? 0.012 : 0.0016))); }, { passive: false });
  let pinch = 0; const tdist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  renderer.domElement.addEventListener('touchstart', (e) => { if (sel && e.touches.length === 2) pinch = tdist(e.touches); }, { passive: true });
  renderer.domElement.addEventListener('touchmove', (e) => { if (!sel || e.touches.length !== 2 || !pinch) return; e.preventDefault(); const d = tdist(e.touches); zoomBy(pinch / d); pinch = d; }, { passive: false });
  renderer.domElement.addEventListener('touchend', (e) => { if (e.touches.length < 2) pinch = 0; }, { passive: true });
  await breathe();
  // surface detail that only loads once someone zooms in
  // generated in the fragment shader from the point on the sphere: no texture, no seams, stays sharp at any zoom
  const SURF = { mercury: [1, 1], moon: [1, 0.8], mars: [0.28, 1], io: [0.1, 0.8], europa: [0.05, 0.6], ganymede: [0.6, 0.8], callisto: [1, 0.8], triton: [0.2, 0.7], phobos: [1, 1], deimos: [0.6, 1], ceres: [1, 0.7], comet: [0.5, 1] };   // [craters, roughness]
  const GAS = { jupiter: 0.2, saturn: 0.1, uranus: 0.05, neptune: 0.1, venus: 0.12 };
  const surface = (mat, id, R) => { const rock = SURF[id], gas = GAS[id]; if (!rock && !gas) return; const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => { if (prev) prev.call(mat, sh, r);
      sh.vertexShader = 'varying vec3 vSP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vSP = normalize(position);');
      const OCT = LOW ? 4 : 6;
      let f = `varying vec3 vSP;
float sh1(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
vec3 sh3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float sn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(sh1(i),sh1(i+vec3(1,0,0)),f.x),mix(sh1(i+vec3(0,1,0)),sh1(i+vec3(1,1,0)),f.x),f.y),mix(mix(sh1(i+vec3(0,0,1)),sh1(i+vec3(1,0,1)),f.x),mix(sh1(i+vec3(0,1,1)),sh1(i+vec3(1,1,1)),f.x),f.y),f.z)-.5;}
float sfbm(vec3 p,float w){float a=.5,s=0.,q=1.;for(int i=0;i<${OCT};i++){s+=a*sn(p*q)*smoothstep(1.,.3,q*w);a*=.52;q*=2.07;}return s;}
`;
      if (rock) f += `float crat(vec3 p,float w){float k=smoothstep(.6,.12,w);if(k<=0.)return 0.;vec3 b=floor(p-.5);float s=0.;for(int i=0;i<8;i++){vec3 c=b+vec3(float(i&1),float((i>>1)&1),float(i>>2));vec3 h=sh3(c);float r=.1+.32*h.x*h.x;if(h.y<.58)continue;float x=length(p-c-.5-(h-.5)*.5)/r;if(x>1.7)continue;s+=x<1.?(x*x-1.)*r:0.;s+=.42*r*exp(-14.*(x-1.)*(x-1.));}return s*k;}
float sHeight(vec3 p,float w){return ${rock[1].toFixed(2)}*sfbm(p*22.,w*22.)*.016+${rock[0].toFixed(2)}*(crat(p*9.,w*9.)/9.+crat(p*26.+7.,w*26.)/26.${LOW ? '' : '+crat(p*70.+3.,w*70.)/70.'})*.55;}
`;
      sh.fragmentShader = f + sh.fragmentShader;
      const col = rock ? `{float w=length(fwidth(vSP));sH=sHeight(vSP,w);diffuseColor.rgb*=clamp(1.+${(0.5 * rock[1]).toFixed(2)}*sfbm(vSP*40.+5.,w*40.)+sH*5.,.6,1.4);}`
        : `{float w=length(fwidth(vSP));vec3 q=vSP*vec3(9.,34.,9.);q+=1.6*vec3(sn(vSP*14.),sn(vSP*14.+9.)*.6,sn(vSP*14.+21.));diffuseColor.rgb*=1.+${(gas * 2.4).toFixed(2)}*sfbm(q*1.6,w*52.);}`;
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', (rock ? 'float sH;\n' : '') + 'void main() {').replace('#include <map_fragment>', '#include <map_fragment>\n' + col);
      if (rock) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 {vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);float hh=sH*${R.toFixed(4)}*1.25;vec3 r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 gr=sign(dt)*(dFdx(hh)*r1+dFdy(hh)*r2);normal=normalize(abs(dt)*normal-gr);}`); };
    mat.customProgramCacheKey = () => 'surf-' + id; mat.needsUpdate = true; };
  const upgraded = new Set();
  const upgrade = (m) => { const id = m.userData.id; if (upgraded.has(id) || !m.isMesh) return; upgraded.add(id);
    const g = m.geometry; if (g.type === 'SphereGeometry' && g.parameters.widthSegments < 160) { const pr2 = g.parameters; m.geometry = new THREE.SphereGeometry(pr2.radius, 192, 144); g.dispose(); m.children.forEach((c) => { if (c.isMesh && c.geometry.type === 'SphereGeometry' && c.material && c.material.visible !== false && c.geometry.parameters.widthSegments < 160) { const og = c.geometry; c.geometry = new THREE.SphereGeometry(og.parameters.radius, 192, 144); og.dispose(); } }); }
    const mat = m.material; if (mat) { if (mat.map) { mat.map.anisotropy = renderer.capabilities.getMaxAnisotropy(); mat.map.needsUpdate = !!mat.map.image; } surface(mat, id, trueR(m)); if (m.userData.paint) { const w = LOW ? 768 : 1536; surfTex(w, w / 2, m.userData.paint, (t) => { const old = mat.map; t.anisotropy = 8; mat.map = t; if (old) old.dispose(); }); } }
    if (id === 'earth') { tl.load('tex/hi/earth_4k.jpg', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); mat.map = t; mat.needsUpdate = true; }); tl.load('tex/hi/earth_n_2k.jpg', (t) => { mat.normalMap = t; mat.needsUpdate = true; }); } };
  const issLbl = document.createElement('div'); issLbl.className = 'iss-lbls'; box.appendChild(issLbl);
  const ISSL = [['Destiny', '命運號實驗艙', 0, 0.03, 0.07], ['Harmony', '和諧號節點艙', 0, 0.035, 0.145], ['Columbus', '哥倫布號實驗艙', 0.07, 0.03, 0.145], ['Kibo', '希望號實驗艙', -0.1, 0.035, 0.145], ['Dragon', '龍飛船', 0, 0.03, 0.24], ['Cupola', '穹頂觀測艙', -0.055, -0.04, -0.035], ['Zarya', '曙光號', 0, 0.03, -0.13], ['Zvezda', '星辰號', 0, 0.035, -0.26], ['Soyuz', '聯盟號', 0, -0.09, -0.13], ['Solar arrays', '太陽能板', 0.47, 0.3, 0], ['Radiators', '散熱板', 0.2, -0.03, -0.2], ['Canadarm2', '加拿大機械臂', 0.12, 0.1, 0.03]];
  issLbl.innerHTML = ISSL.map(() => '<span></span>').join('');
  const issLabels = () => { const on = sel === extras.iss && zf < 0.17 && !fly; issLbl.classList.toggle('on', on); if (!on) return; const r = box.getBoundingClientRect(), v = new THREE.Vector3(); const zr = zc.getBoundingClientRect(); const right = r.width - (zr.width ? (r.right - zr.left) + 6 : 8); const placed = [];
    ISSL.forEach((l, i) => { v.set(l[2], l[3], l[4]); extras.iss.localToWorld(v); v.project(camera); const el = issLbl.children[i]; const t = cur === 'en' ? l[0] : l[1]; if (el.textContent !== t) { el.textContent = t; el._w = 0; } const x = (v.x + 1) / 2 * r.width, y = (1 - v.y) / 2 * r.height; let hide = v.z > 1 || x < 4 || y < 14 || y > r.height - 14 || x > r.width - 4; const w = el._w || (el._w = el.offsetWidth || 90);
      const flip = x + 8 + w > right; let x0 = flip ? x - 8 - w : x + 8; if (x0 < 4) hide = true; const box2 = [x0, y - 12, x0 + w, y + 12];
      if (!hide && placed.some((b) => b[0] < box2[2] && box2[0] < b[2] && b[1] < box2[3] && box2[1] < b[3])) hide = true; if (!hide) placed.push(box2);
      el.classList.toggle('l', flip); el.style.opacity = hide ? 0 : 1; el.style.transform = `translate(${x}px,${y}px)`; }); };
  window.__space3d = { pr: () => pr, cam: () => camera.position.toArray(), lane: () => [lane.cx, lane.half, offCur, box.clientWidth], focus: (id) => focus(byId(id)), home, zoom: (k) => { if (sel) zfT = Math.max(minZ(sel), Math.min(1, k)); }, zf: () => zf, screen: (id) => { const v = byId(id).getWorldPosition(new THREE.Vector3()).project(camera); const r = renderer.domElement.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; } };
  await breathe();
  // start featured on Earth, already framed
  scene.updateMatrixWorld(true);
  { const v = featureView(planets.earth.mesh); sel = planets.earth.mesh; selP = 'earth'; box.classList.add('zoom'); controls.enabled = false; view = v; isolate(planets.earth.mesh); const [p0, t0] = v(); camera.position.copy(p0); controls.target.copy(t0); showInfo('earth'); }

  // render loop (only while visible)
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = false, ready = false, last = performance.now(), simT = 0;
  let running = false; const kick = () => { if (visible && ready && !running) { running = true; last = performance.now(); requestAnimationFrame(loop); } };
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; kick(); }).observe(box);
  // safety net: some browsers miss an IntersectionObserver update after a programmatic scroll
  const checkVis = () => { const r = box.getBoundingClientRect(); const v = r.bottom > 0 && r.top < innerHeight && r.height > 0; if (v !== visible) { visible = v; if (v) kick(); } };
  addEventListener('scroll', checkVis, { passive: true }); addEventListener('resize', checkVis); setTimeout(checkVis, 600); setTimeout(checkVis, 2500);
  const hidden = []; scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  const warm = renderer.compileAsync(scene, camera); hidden.forEach((o) => { o.visible = false; });
  const cv = renderer.domElement; cv.style.opacity = 0; cv.style.transition = 'opacity .6s ease'; let shown = false;
  const ld = document.createElement('div'); ld.className = 'gl-load'; ld.setAttribute('aria-hidden', 'true'); box.appendChild(ld);
  warm.catch(() => {}).then(() => { ready = true; checkVis(); kick(); });
  // phones: skip drawing while the page is being scrolled so the GPU stays free for scrolling
  let scrolling = 0; if (LOW) addEventListener('scroll', () => { clearTimeout(scrolling); scrolling = setTimeout(() => { scrolling = 0; }, 150); }, { passive: true });
  let lastDraw = 0; const slow = { n: 0, t: 0, cap: false };
  function loop(now) {
    if (!visible) { running = false; return; }
    if (now - lastDraw < 15 || ((LOW || slow.cap) && (scrolling || now - lastDraw < 32))) { requestAnimationFrame(loop); return; } lastDraw = now;
    if (LOW && !scrolling && !fly) { // phones: sharper when there is headroom, softer when frames take too long
      slow.n++; slow.t += Math.min(200, now - last); if (slow.n === 45) { const av = slow.t / 45, max = Math.min(devicePixelRatio, 2, slow.top || 2); slow.n = slow.t = 0;
        if (av > 44 && pr > 0.75) { slow.top = Math.max(0.75, pr - 0.25); pr = slow.top; renderer.setPixelRatio(pr); resize(); } else if (av < 36.5 && pr < max) { pr = Math.min(max, pr + 0.25); renderer.setPixelRatio(pr); resize(); } } }
    if (!LOW && !slow.cap) { slow.n++; slow.t += now - last; if (slow.n === 90) { if (slow.t / 90 > 22) { if (pr > 1) { pr = Math.max(1, pr - 0.25); renderer.setPixelRatio(pr); resize(); } else slow.cap = true; } slow.n = slow.t = 0; } }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    { const em = planets.earth.mesh, su = em.material.userData.sunV; if (su && em.visible) { const ep = em.getWorldPosition(new THREE.Vector3()); su.value.copy(ep).negate().normalize().transformDirection(camera.matrixWorldInverse); } }
    if (Math.abs(zfT - zf) > 1e-4) zf += (zfT - zf) * Math.min(1, dt * 7); else zf = zfT;
    { const cl = planets.earth.mesh.userData.clouds; if (cl) cl.material.opacity = sel === planets.earth.mesh ? 0.35 + 0.65 * Math.max(0, Math.min(1, (zf - 0.3) / 0.5)) : 1; }
    if (sel) { setDeep(zf < 0.9); if (zf < 0.8) upgrade(sel); const dS = camera.position.distanceTo(sel.getWorldPosition(new THREE.Vector3())) - (sel === extras.iss ? 0.12 : trueR(sel)); const nr = Math.max(0.0015, Math.min(0.1, dS * 0.25)); if (Math.abs(nr - camera.near) / camera.near > 0.15) { camera.near = nr; camera.updateProjectionMatrix(); } }
    else if (camera.near !== 0.1) { camera.near = 0.1; camera.updateProjectionMatrix(); }
    const speed = reduce ? 0 : (sel ? 0.25 : (hoverObj ? 0 : (hovering ? 0.35 : 1)));
    const rt = reduce ? 0 : dt; // reduced motion: nothing moves by itself
    simT += dt * speed;
    for (const id in planets) { const p = planets[id]; p.pivot.rotation.y += dt * speed * (0.3 / Math.sqrt(p.period)); p.mesh.rotation.y += rt * 0.25 * (sel === p.mesh ? zf * zf : 1); if (p.mesh.userData.clouds) p.mesh.userData.clouds.rotation.y += rt * 0.05; if (p.mesh.userData.moon) p.mesh.userData.moon.rotation.y += dt * speed * 1.2; }
    sun.rotation.y += rt * 0.03;
    for (const [o, sp] of spin) o.rotation.y += rt * sp * (sel ? 0.4 * (zf < 0.9 ? zf * zf : 1) : 1);
    if (extras.iss) { const u = extras.iss.userData; extras.iss.lookAt(camera.position); extras.iss.rotateY(0.55 + u.ry); extras.iss.rotateX(-0.25 + u.rx); }
    if (extras.satTick) extras.satTick(simT); if (extras.cometTick) extras.cometTick(simT); if (extras.fieldTick) extras.fieldTick(reduce ? 0 : now / 1000, rt); if (extras.ceresTick) extras.ceresTick(reduce ? 0 : now / 1000);
    if (fly) { const t = Math.min(1, (now - fly.t0) / fly.dur), k = ease(t); const [p1, t1] = fly.v(); if (fly.arc) { const a = fly.arc, c = a.hub.getWorldPosition(new THREE.Vector3()), r1v = p1.clone().sub(c), r0 = a.rel0.length(), r1 = r1v.length(); const dir = a.rel0.clone().normalize().lerp(r1v.normalize(), k); if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0); dir.normalize(); camera.position.copy(c).add(dir.multiplyScalar(r0 + (r1 - r0) * k + Math.sin(Math.PI * k) * a.R * 0.55)); } else camera.position.lerpVectors(fly.p0, p1, k); if (t < 1) keepOut(); controls.target.lerpVectors(fly.q0, t1, k); camera.lookAt(controls.target); if (t >= 1) fly = null; }
    else if (sel && view) { const [p1, t1] = view(); camera.position.copy(p1); controls.target.copy(t1); camera.lookAt(t1); }
    else controls.update();
    { // desktop: moons of the featured planet fade out while they pass behind the text column
      const txt = lane.cx - lane.half, bw = box.clientWidth || 1;
      for (const mo of extras.moon ? [extras.moon, ...small] : small) { const pm = mo.userData.parent && planets[mo.userData.parent] && planets[mo.userData.parent].mesh; const mt = mo.material; let o = 1;
        if (sel && sel === pm && !isNarrow() && !fly) { const v = mo.getWorldPosition(_kc).project(camera); const sx = (v.x + 1) / 2 * bw; o = Math.max(0, Math.min(1, (sx - txt + 10) / 90)); }
        if (Math.abs((mt.opacity ?? 1) - o) > 0.004) { mt.opacity += (o - mt.opacity) * Math.min(1, dt * 6); if (Math.abs(mt.opacity - o) < 0.01) mt.opacity = o; const tr = mt.opacity < 0.999; if (tr !== mt.transparent) { mt.transparent = tr; mt.needsUpdate = true; } }
        if (sel === pm) { const show = mt.opacity > 0.01; if (!show && mo.visible) { mo.visible = false; mo.userData.faded = true; } else if (show && mo.userData.faded) { mo.visible = true; mo.userData.faded = false; } } else if (mo.userData.faded) { mo.userData.faded = false; mo.visible = true; } }
    }
    laneOffset(dt);
    renderer.render(scene, camera); if (extras.iss) issLabels();
    if (!shown) { shown = true; requestAnimationFrame(() => { cv.style.opacity = 1; ld.classList.add('off'); { const w = window.__spWant; if (w && w !== 'earth') window.__space3d.focus(w); } { const st = document.getElementById('glStill'); if (st) { st.classList.add('off'); setTimeout(() => st.remove(), 1200); } } setTimeout(() => ld.remove(), 700); }); }
    requestAnimationFrame(loop);
  }
}
