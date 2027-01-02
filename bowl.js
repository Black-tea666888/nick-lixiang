// A small bowling lane: own pin physics, drawn with three.js. Loaded only when the visitor gets near it.
import * as THREE from 'three';

const LANE = 1.06, HEAD = -6.4, PR = .06, PH = .381, BR = .115, GAP = .305, MB = 6.4, MP = 1.55;
const SPOTS = []; for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) SPOTS.push([(i - r / 2) * GAP, HEAD - r * GAP * .866]);

// Setting up is cut into small pieces, and waits while the visitor is scrolling, so the page never stops.
let lastScroll = 0; addEventListener('scroll', () => { lastScroll = performance.now(); }, { passive: true });
// Far from this part of the page nothing is prepared, so what the visitor is looking at stays smooth; it goes on when they come back.
let away = false; const watchAway = (el) => { if ('IntersectionObserver' in window) new IntersectionObserver((e) => { away = !e[e.length - 1].isIntersecting; }, { rootMargin: '2200px 0px' }).observe(el); };
const breathe = () => new Promise(r => { const t0 = performance.now(), w = () => (away ? setTimeout(w, 120) : performance.now() - lastScroll < 90 && performance.now() - t0 < 700 ? setTimeout(w, 40) : r()); setTimeout(w, 0); });

export async function mount(host, on) {
  watchAway(host);
  const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
  const gl = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05;
  const S = new THREE.Scene(); S.background = new THREE.Color('#04060b'); S.fog = new THREE.Fog('#04060b', 9, 17);
  const cam = new THREE.PerspectiveCamera(30, 2, .1, 40);

  await breathe();
  // reflections for the shiny things: a dark room with a few light panels
  { const r = new THREE.Scene(), p = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); r.add(m); };
    r.background = new THREE.Color('#0a0e16'); p(6, 1.2, 0, 5, 2, '#fff', 9); p(1, 6, -6, 2, 0, '#cfe4ff', 4); p(1, 6, 6, 2, 0, '#5eead4', 3); p(8, .6, 0, 2.5, -7, '#fff', 5);
    const g = new THREE.PMREMGenerator(gl); S.environment = g.fromScene(r, .03).texture; g.dispose(); }
  await breathe();
  S.add(new THREE.HemisphereLight('#dbe8ff', '#1a140c', .35));
  const key = new THREE.SpotLight('#fff', 60, 9, .62, .7, 1.6); key.position.set(0, 3.2, HEAD + 1.9); key.target.position.set(0, .1, HEAD - .5); S.add(key, key.target);
  const near = new THREE.PointLight('#fff', 5, 6, 1.7); near.position.set(.9, 2.1, .9); S.add(near);

  const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const wood = canvas(512, 1024, (g, w, h) => { const n = 26; for (let i = 0; i < n; i++) { let y = -rnd() * 250; while (y < h) { const L = 210 + rnd() * 350, k = 168 + rnd() * 34; g.fillStyle = `rgb(${k + 26},${k - 18},${k - 74})`; g.fillRect(i * w / n, y, w / n + 1, L); for (let q = 0; q < 13; q++) { g.fillStyle = `rgba(80,42,12,${.03 + rnd() * .07})`; g.fillRect(i * w / n + rnd() * w / n, y + rnd() * L, 1, 30 + rnd() * 120); } g.fillStyle = 'rgba(40,20,5,.45)'; g.fillRect(i * w / n, y, w / n, 1.5); y += L; } g.fillStyle = 'rgba(40,20,5,.4)'; g.fillRect(i * w / n, 0, 1, h); }
    g.fillStyle = '#2b1a0c'; [[-3, 0], [-2, 1], [-1, 2], [0, 3], [1, 2], [2, 1], [3, 0]].forEach(([x, k]) => { const X = w / 2 + x * w / 8, Y = h * .60 - k * 17; g.beginPath(); g.moveTo(X, Y - 20); g.lineTo(X + 9, Y); g.lineTo(X - 9, Y); g.fill(); }); });
  await breathe();
  const len = 10.2, lane = new THREE.Mesh(new THREE.PlaneGeometry(LANE, len), new THREE.MeshStandardMaterial({ map: wood, roughness: .2, metalness: 0, transparent: true, opacity: .86, envMapIntensity: .55 }));
  lane.rotation.x = -Math.PI / 2; lane.position.z = -len / 2 + 2.6; lane.renderOrder = 2; S.add(lane);
  const dark = new THREE.MeshStandardMaterial({ color: '#10141d', roughness: .5, metalness: .3 }), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color('#5eead4').multiplyScalar(1.5), fog: true });
  const under = new THREE.Mesh(new THREE.PlaneGeometry(LANE, len), new THREE.MeshBasicMaterial({ color: '#070504' })); under.rotation.x = -Math.PI / 2; under.position.set(0, -.6, lane.position.z); S.add(under);
  const bx = (w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); S.add(b); return b; };
  for (const s of [-1, 1]) {
    bx(.24, .02, len, s * (LANE / 2 + .12), -.1, lane.position.z, dark); bx(.1, .1, len, s * (LANE / 2 + .29), -.03, lane.position.z, dark); bx(.018, .018, len, s * (LANE / 2 + .25), .02, lane.position.z, glow);
    for (const k of [1, 2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(LANE, len), new THREE.MeshStandardMaterial({ map: wood, roughness: .35, color: '#5a5f6b', envMapIntensity: .3 })); m.rotation.x = -Math.PI / 2; m.position.set(s * k * 1.72, 0, lane.position.z); S.add(m); if (k < 2) bx(.4, .02, len, s * (1.72 + .86), -.1, lane.position.z, dark); }
  }
  bx(40, 5, .1, 0, 3.22, HEAD - 1.75, new THREE.MeshStandardMaterial({ color: '#0b0f18', roughness: .4 })); bx(40, 1.4, .1, 0, .2, HEAD - 2.4, new THREE.MeshBasicMaterial({ color: '#020305' })); const strip = bx(40, .02, .02, 0, .73, HEAD - 1.68, glow.clone());

  await breathe();
  const soft = canvas(64, 64, g => { const q = g.createRadialGradient(32, 32, 2, 32, 32, 31); q.addColorStop(0, 'rgba(0,0,0,.75)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
  const blob = r => { const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .002; m.renderOrder = 3; S.add(m); return m; };
  // pins
  const P = [[0, 0], [.0258, 0], [.0288, .010], [.0452, .057], [.0572, .114], [.0607, .15], [.0558, .19], [.0405, .235], [.0262, .27], [.0228, .29], [.0252, .32], [.0322, .345], [.0312, .363], [.0205, .377], [0, .381]].map(p => new THREE.Vector2(...p));
  const pg = new THREE.LatheGeometry(new THREE.SplineCurve(P.slice(1, -1)).getPoints(44).concat(P[P.length - 1]), 36);
  const band = canvas(4, 256, (g, w, h) => { g.fillStyle = '#f7f8fb'; g.fillRect(0, 0, w, h); g.fillStyle = '#0fae98'; g.fillRect(0, h * .315, w, 8); g.fillRect(0, h * .365, w, 8); });
  const pm = new THREE.MeshPhysicalMaterial({ map: band, roughness: .22, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: .8 }), lowm = new THREE.MeshStandardMaterial({ map: band, roughness: .4, envMapIntensity: .7 });
  const mirror = new THREE.Group(); mirror.scale.y = -1; S.add(mirror);
  const twin = (geo, a, b) => { const g = new THREE.Group(), m = new THREE.Mesh(geo, a); g.add(m); S.add(g); const g2 = new THREE.Group(), m2 = new THREE.Mesh(geo, b); g2.add(m2); mirror.add(g2); return { g, g2 }; };
  const pins = SPOTS.map(([x, z], i) => ({ i, sx: x, sz: z, ...twin(pg, pm, lowm), sh: blob(.13) }));
  await breathe();
  const btex = canvas(512, 256, (g, w, h) => { g.fillStyle = '#0a1020'; g.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${30 + rnd() * 60},${160 + rnd() * 90},${170 + rnd() * 60},${.05 + rnd() * .16})`; g.lineWidth = 2 + rnd() * 14; g.beginPath(); const y = rnd() * h; g.moveTo(-20, y); g.bezierCurveTo(w * .3, y + rnd() * 160 - 80, w * .6, y + rnd() * 160 - 80, w + 20, y); g.stroke(); } g.fillStyle = '#000'; [[250, 92], [272, 92], [261, 118]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, 7, 7, 0, 0, 7); g.fill(); }); });
  const ball = { ...twin(new THREE.SphereGeometry(BR, 48, 32), new THREE.MeshPhysicalMaterial({ map: btex, roughness: .12, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.1 }), new THREE.MeshStandardMaterial({ map: btex, roughness: .3 })), sh: blob(.2) };

  let up = false; const view = { k: 0 }; let narrow = false;
  await breathe();
  let state = 'ready', turn = 0, still = 0, timer = 0, dirty = true, raf = 0, last = 0, acc = 0, shown = false, slow = 0, flash = 0, dpr = Math.min(devicePixelRatio || 1, 2);
  const q = new THREE.Quaternion(), ax = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const setPin = p => { p.x = p.sx; p.z = p.sz; p.vx = p.vz = 0; p.y = 0; p.vy = 0; p.a = 0; p.w = 0; p.dx = 0; p.dz = -1; p.roll = 0; p.vr = 0; p.down = false; p.gone = false; };
  const rack = () => { pins.forEach(setPin); turn = 0; pins.forEach((p, i) => { p.y = .9 + i * .02; p.drop = true; }); };
  const home = () => { Object.assign(ball, { x: 0, z: 0, y: BR, vx: 0, vz: 0, vy: 0, hook: 0, gut: false, live: false }); ball.g.quaternion.setFromAxisAngle(ax.set(1, 0, 0), .5); state = 'ready'; };
  pins.forEach(setPin); home();

  const fell = p => { if (!p.down) { p.down = true; p.w = 1.2; } const s = Math.hypot(p.vx, p.vz) || 1; p.dx = p.vx / s; p.dz = p.vz / s; };
  const kick = (p, vx, vz) => { p.vx += vx; p.vz += vz; const s = Math.hypot(p.vx, p.vz); if (s > .16) { if (!p.down) { p.vy = Math.min(1.5, s * .22) * rnd(); p.vr = (rnd() - .5) * s * 6; } if (p.a < .5) fell(p); } };
  function step(h) {
    if (ball.live) {
      ball.vx += ball.hook * h; ball.x += ball.vx * h; ball.z += ball.vz * h;
      if (!ball.gut && Math.abs(ball.x) > LANE / 2 + .02 && ball.z > HEAD - 1.4) { ball.gut = true; ball.vx = 0; ball.hook = 0; ball.x = Math.sign(ball.x) * (LANE / 2 + .12); }
      if (ball.gut) ball.y = Math.max(BR - .09, ball.y - 2 * h);
      if (ball.z < HEAD - 1.75) { ball.vy -= 9.8 * h; ball.y += ball.vy * h; }
      ax.set(ball.vz, 0, -ball.vx); const s = ax.length(); if (s > 0) { q.setFromAxisAngle(ax.multiplyScalar(1 / s), s / BR * h); ball.g.quaternion.premultiply(q); }
      if (ball.z < HEAD - 3) ball.live = false;
      if (!ball.gut) for (const p of pins) { if (p.gone || p.y > .2) continue; const dx = p.x - ball.x, dz = p.z - ball.z, d = Math.hypot(dx, dz), R = BR + PR * (p.a > 1 ? .8 : 1); if (d < R && d > 0) { const nx = dx / d, nz = dz / d, vn = (ball.vx - p.vx) * nx + (ball.vz - p.vz) * nz; p.x = ball.x + nx * R; p.z = ball.z + nz * R; if (vn > 0) { const j = 1.72 * vn / (1 / MB + 1 / MP); ball.vx -= j / MB * nx; ball.vz -= j / MB * nz; kick(p, j / MP * nx, j / MP * nz); on.hit && on.hit(); } } }
    }
    for (const p of pins) { if (p.gone) continue;
      if (p.drop) { p.y -= 1.5 * h; if (p.y <= 0) { p.y = 0; p.drop = false; } continue; }
      p.x += p.vx * h; p.z += p.vz * h; const f = Math.exp(-(p.a > 1.3 ? 2.1 : .9) * h); p.vx *= f; p.vz *= f;
      if (p.down) { if (p.a < Math.PI / 2) { p.w += (24 * Math.sin(p.a + .08) + Math.hypot(p.vx, p.vz) * 3) * h; p.a += p.w * h; if (p.a >= Math.PI / 2) { p.a = Math.PI / 2; if (p.w > 5) p.vy += .5; } } p.vy -= 9.8 * h; p.y += p.vy * h; const fl = Math.abs(p.x) > LANE / 2 ? -.09 : 0; if (p.y < fl) { p.y = fl; p.vy = p.vy < -.7 ? -p.vy * .3 : 0; } p.roll += p.vr * h; p.vr *= f; }
      const wall = LANE / 2 + .27; if (Math.abs(p.x) > wall) { p.x = Math.sign(p.x) * wall; p.vx *= -.55; if (p.a > .3) p.dx *= -1; } if (p.z < HEAD - 2.1) p.gone = true;
    }
    for (let i = 0; i < 10; i++) for (let k = i + 1; k < 10; k++) { const a = pins[i], b = pins[k]; if (a.gone || b.gone || a.drop || b.drop) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), R = 2 * PR;
      if (d < R && d > 1e-4 && a.a < 1.2 && b.a < 1.2) { const nx = dx / d, nz = dz / d, o = (R - d) / 2; a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o; const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (vn > 0) { const j = .86 * vn; kick(a, -j * nx, -j * nz); kick(b, j * nx, j * nz); } }
      // a falling pin sweeps the ones it reaches
      for (const [f, s] of [[a, b], [b, a]]) if (f.down && f.a > .25 && s.a < .2 && f.y < .3) { const L = PH * .95 * Math.sin(f.a), t = Math.max(0, Math.min(L, (s.x - f.x) * f.dx + (s.z - f.z) * f.dz)), ex = s.x - f.x - f.dx * t, ez = s.z - f.z - f.dz * t, e = Math.hypot(ex, ez), v = Math.hypot(f.vx, f.vz) + f.w * .1 * (t / PH); if (e < PR * 1.45 && v > .3) { const nx = e > 1e-3 ? ex / e : f.dx, nz = e > 1e-3 ? ez / e : f.dz, k2 = v * .74; kick(s, (nx * .6 + f.dx * .4) * k2, (nz * .6 + f.dz * .4) * k2); f.vx *= .8; f.vz *= .8; } }
    }
  }
  const put = o => { o.g2.position.copy(o.g.position); o.g2.quaternion.copy(o.g.quaternion); };
  const spot = new THREE.Vector3();
  function pose() {
    const k = view.k * view.k * (3 - 2 * view.k), n = narrow, L = (a, b) => a + (b - a) * k;
    cam.position.set(0, L(n ? 1.35 : 1.05, n ? 1.15 : .82), L(n ? 3 : 2.2, HEAD + (n ? 3.3 : 2.35))); cam.lookAt(0, L(n ? .05 : 0, .14), L(HEAD * (n ? .5 : .42), HEAD - .4));
  }
  function draw() {
    ball.g.position.set(ball.x, ball.y, ball.z); ball.g.visible = ball.g2.visible = ball.z > HEAD - 2.3; put(ball); ball.sh.position.set(ball.x, ball.gut ? -.085 : .002, ball.z); ball.sh.visible = ball.g.visible && ball.z > HEAD - 1.7;
    for (const p of pins) { p.g.visible = p.g2.visible = p.sh.visible = !p.gone; if (p.gone) continue; const s = Math.sin(p.a); q.setFromAxisAngle(ax.set(p.dz, 0, -p.dx), p.a); p.g.quaternion.copy(q); q.setFromAxisAngle(UP, p.roll); p.g.quaternion.multiply(q); p.g.position.set(p.x, p.y + s * .058, p.z); put(p); p.g2.visible = Math.abs(p.x + p.dx * s * .3) < LANE / 2 - .03; p.sh.position.set(p.x + p.dx * s * .17, .002, p.z + p.dz * s * .17); p.sh.material.opacity = 1; p.sh.visible = p.y < .3 && p.g2.visible; }
    const T = state === 'ready' ? 0 : 1; view.k += (T - view.k) * (T ? .035 : .07); pose(); strip.material.color.set('#5eead4').multiplyScalar(1.5 + flash * 3); key.intensity = 60 + flash * 14; gl.render(S, cam);
  }
  const standing = () => pins.filter(p => !p.gone && !p.down).length;
  function finish() {
    const left = standing(), first = turn === 0; state = 'show'; timer = 0; const all = left === 0; if (all) flash = 1; on.result && on.result(all ? (first ? 'strike' : 'spare') : 'pins', 10 - left); turn = all || !first ? 2 : 1;
  }
  function tick(n) {
    raf = 0; if (!shown || document.hidden) return; const dt = Math.min(n - last, 50); last = n;
    if (dt > 28) { if (++slow > 14 && dpr > 1) { slow = 0; dpr = Math.max(1, dpr - .5); size(); } } else slow = Math.max(0, slow - .3);
    acc += dt / 1000; while (acc > 1 / 240) { step(1 / 240); acc -= 1 / 240; }
    flash *= Math.exp(-dt / 500); if (flash < .004) flash = 0;
    if (state === 'roll' && !ball.live) { state = 'count'; timer = 0; }
    if (state === 'count') { timer += dt; const mv = pins.some(p => !p.gone && (Math.hypot(p.vx, p.vz) > .12 || (p.down && p.a < 1.57))); if ((!mv && timer > 350) || timer > 2600) finish(); }
    if (state === 'show') { timer += dt; if (timer > 1500) { if (turn === 2) rack(); else pins.forEach(p => { if (p.down) p.gone = true; else { p.vx = p.vz = 0; } }); home(); on.ready && on.ready(turn); } }
    draw(); const busy = state !== 'ready' || Math.abs(view.k) > .002 || flash || pins.some(p => p.drop) || held; if (busy) raf = requestAnimationFrame(tick);
  }
  let held = false, sw = 0, sh = 0;
  const wake = () => { if (!raf && shown && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  function size() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; sw = w; sh = h; gl.setPixelRatio(dpr); gl.setSize(w, h, false); cam.aspect = w / h; narrow = w / h < 1.3; cam.fov = narrow ? 34 : 30; cam.updateProjectionMatrix(); const k = view.k; view.k = 0; pose(); cam.updateMatrixWorld(); spot.set(0, BR, 0).project(cam); view.k = k; if (up) draw(); }
  function roll(vx, vz, hook) { if (state !== 'ready') return false; held = false; ball.vx = vx; ball.vz = -vz; ball.hook = hook || 0; ball.live = true; state = 'roll'; wake(); return true; }
  // aim so that the ball crosses the head pin line at x
  const at = (x, vz = 8.2) => { const t = -(HEAD + ball.z * -1) / vz || 1; return roll((x - ball.x) / Math.abs(t), vz, 0); };
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), pl = new THREE.Plane(new THREE.Vector3(0, 0, 1), -HEAD), gp = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BR), hit = new THREE.Vector3();
  const pick = (u, v, plane) => { v2.set(u * 2 - 1, 1 - v * 2); ray.setFromCamera(v2, cam); return ray.ray.intersectPlane(plane, hit); };
  size(); await breathe();
  for (const t of [wood, soft, band, btex]) { gl.initTexture(t); await breathe(); }
  // each kind of material is prepared on its own, away from the main thread where the browser can
  if (gl.compileAsync) { const all = []; S.traverse(o => o.isMesh && all.push(o)); const seen = new Set(); for (const o of all) { const id = o.material.type + !!o.material.map + o.material.transparent + (o.material.clearcoat || 0); if (seen.has(id)) continue; seen.add(id); await gl.compileAsync(o, cam, S); await breathe(); } }
  up = true; draw(); await breathe(); host.append(cv); new ResizeObserver(() => { const w = host.clientWidth, h = host.clientHeight; if (w !== sw || h !== sh) size(); }).observe(host);
  document.addEventListener('visibilitychange', wake);
  return {
    get ready() { return state === 'ready'; }, at, roll,
    aim(u, v) { const h = pick(u, v, pl); return h ? h.x : 0; },
    hold(u, v) { if (state !== 'ready') return; held = true; const h = pick(u, v, gp); if (h) { ball.x = Math.max(-.4, Math.min(.4, h.x)); ball.z = Math.max(-.9, Math.min(.25, h.z)); } wake(); },
    ballAt() { return [(spot.x + 1) / 2, (1 - spot.y) / 2]; },
    drop() { held = false; ball.z = 0; ball.x = 0; wake(); },
    show(s) { shown = s; if (s) wake(); },
    // for tests: how many pins fall for a throw, without drawing
    test(x, vz, hook = 0) { pins.forEach(setPin); home(); const t = -HEAD / vz; ball.vx = x / t; ball.vz = -vz; ball.hook = hook; ball.live = true; for (let i = 0; i < 1400; i++) step(1 / 240); const r = 10 - standing(); pins.forEach(setPin); home(); return r; },
    draw
  };
}
