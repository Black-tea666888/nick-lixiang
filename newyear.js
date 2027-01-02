// New Year: a countdown on the first screen on 31 December, fireworks above the Earth when it is time.
// Loaded only from 31 December to 3 January (visitor's own clock).
export function start(head, btns, mode) {
  const css = document.createElement('style');
  css.textContent = `.hero .btns{position:relative}
.ny{all:unset;pointer-events:auto;box-sizing:border-box;position:absolute;left:50%;top:calc(100% + 14px);translate:-50% 0;min-height:44px;padding:0 18px;display:flex;align-items:center;gap:8px;white-space:nowrap;border-radius:999px;color:#fff;font-size:16px;font-weight:600;cursor:pointer;font-variant-numeric:tabular-nums;-webkit-tap-highlight-color:transparent;text-shadow:0 1px 10px rgba(0,0,0,.7);transition:scale .25s cubic-bezier(.2,1.6,.4,1)}
.ny small{font-size:14px;font-weight:500;color:rgba(255,255,255,.72)}.ny:active{scale:.95}.ny:focus-visible{outline:3px solid #5eead4;outline-offset:-2px}
.ny.big{font-size:44px;font-weight:800;color:#5eead4}.ny.big small{display:none}
.nyc{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1}
@media(max-width:760px),(max-height:800px){.ny:not(.big){background:rgba(6,10,18,.62)}}@media(max-height:500px){.ny{display:none}}@media print{.ny,.nyc{display:none}}`;
  document.head.append(css);
  const en = () => document.documentElement.lang.startsWith('en'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'ny'; btns.append(b);
  const real = new Date(), nowMs = () => Date.now() + shift; let shift = 0;
  if (mode === 'eve') shift = new Date(real.getFullYear(), 11, 31, 18, 47, 20) - real;
  if (mode === 'last') shift = new Date(real.getFullYear(), 11, 31, 23, 59, 52) - real;
  if (mode === 'day') shift = new Date(real.getFullYear() + 1, 0, 1, 9, 0) - real;
  const d0 = new Date(nowMs()), Y = d0.getMonth() === 11 ? d0.getFullYear() + 1 : d0.getFullYear(), mid = new Date(Y, 0, 1).getTime();
  let shown = '', party = 0;
  const text = () => {
    const s = Math.ceil((mid - nowMs()) / 1000); let main, sub = '';
    if (s > 60) { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; main = en() ? `${h ? h + ' h ' : ''}${m} min to ${Y}` : `離 ${Y} 年還有 ${h ? h + ' 小時 ' : ''}${m} 分`; }
    else if (s > 0) main = String(s); else main = en() ? `Happy ${Y}!` : `${Y} 新年快樂！`;
    if (!calm && s > 60) sub = en() ? 'tap for fireworks' : '點一下放煙火'; if (!calm && s <= 0) sub = en() ? 'tap for more' : '點一下再放';
    const k = main + sub; if (k !== shown) { shown = k; b.replaceChildren(main); if (sub) { const e = document.createElement('small'); e.textContent = sub; b.append(e); } b.classList.toggle('big', s > 0 && s <= 60); b.setAttribute('aria-label', main + (sub ? ', ' + sub : '')); }
    if (s <= 0 && !party) { party = performance.now(); if (!calm) { volley(5); wake(); } }
  };

  // fireworks: one canvas, light added on light, asleep when there is nothing to draw
  const cv = document.createElement('canvas'); cv.className = 'nyc'; cv.setAttribute('aria-hidden', 'true'); if (!calm) head.append(cv);
  const g = cv.getContext('2d'); let W = 0, H = 0, D = 1, raf = 0, last = 0, seen = true, next = 0; let fade = 0, side = Math.random(); const R = [], P = [];
  // words stay easy to read: the light is faint behind them, full above and below
  let T = 0, B = 0, turn = false, left = false;
  const quiet = () => {
    const h = head.querySelector('h1'), p = btns.previousElementSibling || h, o = head.getBoundingClientRect().top; if (!h) return;
    T = h.getBoundingClientRect().top - o; B = p.getBoundingClientRect().bottom - o; if (B <= T) return;
    const m = W < 760 ? `linear-gradient(#000 ${T - 46}px,rgba(0,0,0,.3) ${T + 6}px,rgba(0,0,0,.2) ${B}px,#000 ${B + 70}px)` : `radial-gradient(ellipse ${Math.min(W * .36, 520)}px ${(B - T) * .8}px at 50% ${(T + B) / 2}px,rgba(0,0,0,.2) 55%,#000 100%)`;
    cv.style.maskImage = m; cv.style.webkitMaskImage = m;
  };
  const size = () => { D = Math.min(devicePixelRatio || 1, innerWidth < 760 ? 1.5 : 1.25); W = head.clientWidth; H = Math.min(head.clientHeight, innerHeight); cv.style.height = H + 'px'; cv.width = W * D; cv.height = H * D; quiet(); };
  const cols = [[45, 226, 196], [255, 190, 84], [104, 170, 255], [255, 104, 134], [190, 140, 255]];
  const rocket = (x) => { const low = W < 760 && B && (turn = !turn), top = low ? Math.min(B + 120, H * .6) + Math.random() * 40 : W < 760 ? H * (.1 + Math.random() * .07) : H * (.12 + Math.random() * .24), y = H * (low ? .86 : .66); R.push({ x: W < 760 ? x ?? W * (.12 + Math.random() * .76) : W * ((left = !left) ? .07 + Math.random() * (W < 1000 ? .1 : .17) : (W < 1000 ? .83 : .76) + Math.random() * (W < 1000 ? .1 : .17)), y, vx: (Math.random() - .5) * 30, vy: -Math.sqrt(2 * 260 * (y - top)), c: cols[Math.random() * cols.length | 0] }); };
  const burst = (r) => { const n = W < 760 ? 120 : 210, v = Math.min(W, 860) * (W < 760 ? .5 : H < 520 ? .2 : .4) * (.8 + Math.random() * .45), ring = Math.random() < .3, two = cols[Math.random() * cols.length | 0]; for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, z = Math.random() * 2 - 1, q = ring ? 1 : Math.sqrt(1 - z * z), s = v * (.86 + Math.random() * .2); P.push({ x: r.x, y: r.y, vx: Math.cos(a) * q * s, vy: Math.sin(a) * q * s * (ring ? .45 : 1), t: 0, l: 1.5 + Math.random() * 1.1, c: i % 5 ? r.c : i % 10 ? two : [255, 255, 255] }); } P.push({ x: r.x, y: r.y, f: v * .8, t: 0, l: .45, c: r.c }); };
  const volley = (n) => { for (let i = 0; i < n; i++) setTimeout(() => { if (P.length < 1500) { rocket(W * ((side = (side + .38) % 1) * .8 + .1)); wake(); } }, i * 240); };
  function frame(n) {
    raf = 0; if (!seen || document.hidden) return; const dt = Math.min(n - last, 40) / 1000; last = n;
    if (party && n > next) { const e = (n - party) / 1000; next = n + (e < 25 ? 800 : 4200) * (.7 + Math.random() * .6); if (P.length < 1000) rocket(); }
    g.setTransform(D, 0, 0, D, 0, 0); g.globalCompositeOperation = 'destination-out'; g.fillStyle = `rgba(0,0,0,${(1 - Math.exp(-dt * 7.5)).toFixed(3)})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; g.lineCap = 'round';
    for (let i = R.length; i--;) { const r = R[i]; r.vy += 260 * dt; r.x += r.vx * dt; r.y += r.vy * dt; g.strokeStyle = `rgba(255,235,200,.75)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(r.x, r.y); g.lineTo(r.x - r.vx * .05, r.y - r.vy * .05); g.stroke(); if (r.vy > -24) { R.splice(i, 1); burst(r); } }
    const drag = Math.exp(-2.1 * dt);
    for (let i = P.length; i--;) { const p = P[i]; p.t += dt; const k = 1 - p.t / p.l; if (k <= 0) { P[i] = P[P.length - 1]; P.pop(); continue; }
      if (p.f) { const q = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.f); q.addColorStop(0, `rgba(${p.c},${.045 * k})`); q.addColorStop(1, `rgba(${p.c},0)`); g.fillStyle = q; g.fillRect(p.x - p.f, p.y - p.f, p.f * 2, p.f * 2); continue; }
      p.vx *= drag; p.vy = p.vy * drag + 46 * dt; p.x += p.vx * dt; p.y += p.vy * dt; const a = k < .45 ? k / .45 * (.35 + Math.random() * .65) : 1; g.strokeStyle = `rgba(${p.c},${a.toFixed(2)})`; g.lineWidth = 1.1 + k * 1.5; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * .045, p.y - p.vy * .045); g.stroke(); }
    if (R.length || P.length || party) { fade = 24; raf = requestAnimationFrame(frame); }
    if (!raf && fade > 0) { fade--; raf = fade ? requestAnimationFrame(frame) : (g.clearRect(0, 0, W, H), 0); }
  }
  const wake = () => { if (!calm && !raf && seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  size(); addEventListener('resize', () => { if (head.clientWidth !== W) size(); });
  b.addEventListener('click', () => { if (calm) return; volley(3); });
  if ('IntersectionObserver' in window) new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; wake(); }).observe(head);
  document.addEventListener('visibilitychange', () => { text(); wake(); });
  new MutationObserver(text).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  new MutationObserver(() => requestAnimationFrame(quiet)).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  text(); setInterval(() => { if (!document.hidden) text(); }, 250);
}
