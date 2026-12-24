/* 立體手感：按下去依手指位置往那一側傾斜並反光，放開回彈；手機傾斜／滑鼠移動時大卡片有前後景深。
 * 只動 transform，不改版面；開「減少動態」時整個停用。 */
(function () {
  'use strict';
  const RR = window.RR = window.RR || {};
  const off = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const SEL = '.btn, .icon, .mcard, .tile, .mapCard, .spCard, .eqCard, .gsSlot, .dwCell, .startBtn, .mapChip, .rmTile, .lbCoin, .lvsCard, .shCard';
  /** 視角目標：x、y 皆 -1～1，由手指拖曳、滑鼠、手機傾斜共同決定；首頁 3D 場景也讀這個 */
  const view = RR.Depth = { x: 0, y: 0, touched: 0 };
  if (off) return;
  const clamp = function (v) { return Math.max(-1, Math.min(1, v)); };
  let glare = null, cur = null;
  function glareOn(r, el, x, y) {
    if (!glare) { glare = document.createElement('i'); glare.id = 'glare'; glare.setAttribute('aria-hidden', 'true'); document.body.appendChild(glare); }
    glare.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;border-radius:' + getComputedStyle(el).borderRadius + ';--gx:' + x + '%;--gy:' + y + '%';
    glare.classList.remove('go'); void glare.offsetWidth; glare.classList.add('go');
  }
  function press(el, cx, cy) {
    if (!el.animate) return; const r = el.getBoundingClientRect(); if (!r.width) return;
    const x = clamp((cx - r.left) / r.width * 2 - 1), y = clamp((cy - r.top) / r.height * 2 - 1);
    const cs = getComputedStyle(el).transform, base = cs === 'none' ? '' : cs, big = Math.min(1, 150 / Math.max(r.width, r.height));   // 越大的卡片角度越小，邊緣位移才差不多
    const to = 'perspective(520px) ' + base + ' rotateX(' + (-y * 20 * big).toFixed(1) + 'deg) rotateY(' + (x * 20 * big).toFixed(1) + 'deg) translateZ(-14px)';
    const a = el.animate([{ transform: base || 'none' }, { transform: to }], { duration: 80, easing: 'ease-out', fill: 'forwards' });
    cur = { el: el, a: a, to: to, base: base }; glareOn(r, el, (x + 1) * 50, (y + 1) * 50);
  }
  function release() {
    if (!cur) return; const c = cur; cur = null;
    if (!c.el.isConnected) return;
    const b = c.el.animate([{ transform: c.to }, { transform: 'perspective(520px) ' + c.base + ' translateZ(16px)', offset: 0.45 }, { transform: 'perspective(520px) ' + c.base + ' translateZ(-3px)', offset: 0.75 }, { transform: c.base || 'none' }], { duration: 300, easing: 'ease-out' });
    c.a.cancel(); b.onfinish = function () { b.cancel(); };
  }
  document.addEventListener('pointerdown', function (e) {
    release(); if (document.body.classList.contains('playing') && !e.target.closest('.screen')) return;
    const el = e.target.closest && e.target.closest(SEL); if (el && !el.disabled) press(el, e.clientX, e.clientY);
  }, { passive: true, capture: true });
  ['pointerup', 'pointercancel', 'blur'].forEach(function (t) { window.addEventListener(t, release, { passive: true, capture: true }); });
  // 視角：滑鼠跟著游標；觸控用拖曳量；手機傾斜（不需要另外要權限的裝置才會有）
  let sx = 0, sy = 0, drag = false, tx0 = 0, ty0 = 0, b0 = null, g0 = null;
  window.addEventListener('pointermove', function (e) {
    if (document.body.classList.contains('playing')) return;
    if (e.pointerType === 'mouse') { view.x = clamp(e.clientX / innerWidth * 2 - 1); view.y = clamp(e.clientY / innerHeight * 2 - 1); view.touched = performance.now(); }
    else if (drag) { view.x = clamp(tx0 + (e.clientX - sx) / innerWidth * 2.4); view.y = clamp(ty0 + (e.clientY - sy) / innerHeight * 1.6); view.touched = performance.now(); }
  }, { passive: true });
  window.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') { drag = true; sx = e.clientX; sy = e.clientY; tx0 = view.x; ty0 = view.y; } }, { passive: true });
  ['pointerup', 'pointercancel'].forEach(function (t) { window.addEventListener(t, function () { drag = false; }, { passive: true }); });
  window.addEventListener('deviceorientation', function (e) {
    if (e.beta == null || e.gamma == null || drag || document.body.classList.contains('playing')) return;
    if (b0 == null) { b0 = e.beta; g0 = e.gamma; } b0 += (e.beta - b0) * 0.01; g0 += (e.gamma - g0) * 0.01;   // 基準慢慢跟上，換個拿法也不會一直歪著
    const land = innerWidth > innerHeight, dg = e.gamma - g0, db = e.beta - b0, nx = clamp((land ? db : dg) / 16), ny = clamp((land ? -dg : db) / 16);
    if (Math.abs(nx - view.x) + Math.abs(ny - view.y) > 0.02) { view.x = nx; view.y = ny; view.touched = performance.now(); }
  }, { passive: true });
  // 大塊面板的景深：只有視角真的在動時才更新
  let px = 0, py = 0, run = false;
  function step() {
    px += (view.x - px) * 0.12; py += (view.y - py) * 0.12;
    const T = function (id, k) { const e = document.getElementById(id); if (e && e.offsetParent) e.style.transform = 'perspective(900px) rotateY(' + (px * k).toFixed(2) + 'deg) rotateX(' + (-py * k * 0.7).toFixed(2) + 'deg)'; };
    if (!document.body.classList.contains('playing')) { T('hubMain', 9); T('hubCas', 9); T('gearStage', 7); T('modeStrip', 4); }
    if (Math.abs(view.x - px) + Math.abs(view.y - py) > 0.004) requestAnimationFrame(step); else run = false;
  }
  setInterval(function () { if (!run && Math.abs(view.x - px) + Math.abs(view.y - py) > 0.004) { run = true; requestAnimationFrame(step); } }, 60);
})();
