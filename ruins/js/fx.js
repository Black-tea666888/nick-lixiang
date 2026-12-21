/* 小遊戲共用粒子特效：全螢幕透明畫布，只在有粒子時才跑動畫，不擋點擊。
 * RR.FX.confetti()          通關彩帶
 * RR.FX.burst(x, y, opt)    一團火花（opt: n, color, speed, size, life, glow）
 * RR.FX.burstEl(el, opt)    在元素中心爆一團
 * RR.FX.ripple(x, y)        點擊漣漪
 * 另外會自動監看小遊戲畫面：棋盤上出現合併、消除、吃子、連線、落子的格子時自動加特效。 */
(function () {
  'use strict';
  const RR = window.RR = window.RR || {};
  const reduce0 = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function lite() { try { return localStorage.getItem('rr_lite') === '1'; } catch (e) { return false; } }
  let reduce = reduce0;
  const MAX = reduce ? 60 : 420;
  let cv = null, cx = null, W = 0, H = 0, dpr = 1, raf = 0, last = 0;
  const ps = [], rings = [];

  function ensure() {
    if (cv) return true;
    if (!document.body) return false;
    cv = document.createElement('canvas'); cv.id = 'fxLayer'; cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv); cx = cv.getContext('2d');
    resize(); window.addEventListener('resize', resize);
    return true;
  }
  function resize() {
    if (!cv) return;
    dpr = Math.min(2, window.devicePixelRatio || 1); W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  function kick() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }

  function frame(t) {
    const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016); last = t;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
    // 漣漪：一圈慢慢擴大變淡的線
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.t += dt; const k = r.t / r.life;
      if (k >= 1) { rings.splice(i, 1); continue; }
      if (r.flash) {   // 爆開瞬間的一團亮光
        const rad = r.r1 * (0.5 + k * 0.8), g = cx.createRadialGradient(r.x, r.y, 0, r.x, r.y, rad);
        g.addColorStop(0, r.color); g.addColorStop(1, 'rgba(255,255,255,0)');
        cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = (1 - k) * 0.7; cx.fillStyle = g;
        cx.beginPath(); cx.arc(r.x, r.y, rad, 0, Math.PI * 2); cx.fill(); cx.globalCompositeOperation = 'source-over';
        continue;
      }
      cx.globalAlpha = (1 - k) * 0.55; cx.strokeStyle = r.color; cx.lineWidth = 2.5 * (1 - k) + 0.5;
      cx.beginPath(); cx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 3)), 0, Math.PI * 2); cx.stroke();
    }
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i]; p.t += dt;
      if (p.t >= p.life) { ps.splice(i, 1); continue; }
      p.vx *= p.drag; p.vy = p.vy * p.drag + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      const k = p.t / p.life, a = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      cx.globalAlpha = a;
      if (p.kind === 'paper') {   // 彩帶紙片：翻轉的長方形
        cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot); cx.scale(1, Math.cos(p.t * p.flip));
        cx.fillStyle = p.color; cx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); cx.restore();
      } else {                     // 火花：亮點加一點拖尾
        const s = p.size * (1 - k * 0.6);
        if (p.glow) { cx.globalCompositeOperation = 'lighter'; }
        cx.strokeStyle = p.color; cx.lineWidth = s; cx.lineCap = 'round';
        cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); cx.stroke();
        cx.globalCompositeOperation = 'source-over';
      }
    }
    cx.globalAlpha = 1;
    if (ps.length || rings.length) raf = requestAnimationFrame(frame);
    else { raf = 0; cx.clearRect(0, 0, W, H); }
  }

  function add(p) { if (ps.length >= MAX) ps.shift(); ps.push(p); }
  function pick(c) { return Array.isArray(c) ? c[Math.floor(Math.random() * c.length)] : c; }

  const FX = {
    burst: function (x, y, o) {
      if (lite() || !ensure()) return; o = o || {};
      const n = Math.max(1, Math.round((o.n || 12) * (reduce ? 0.3 : 1))), sp = o.speed || 220;
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * Math.PI * 2, v = sp * (0.35 + Math.random() * 0.75);
        add({ kind: 'spark', x: x, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - (o.up || 0), g: o.g == null ? 380 : o.g, drag: 0.9,
          size: (o.size || 3.2) * (0.7 + Math.random() * 0.6), color: pick(o.color || ['#ffe066', '#ffb347', '#fff']), life: (o.life || 0.6) * (0.7 + Math.random() * 0.6),
          t: 0, rot: 0, vr: 0, glow: o.glow !== false });
      }
      if (o.glow !== false && !reduce) rings.push({ flash: true, x: x, y: y, r1: (o.size || 3.2) * 9, t: 0, life: 0.28, color: 'rgba(255,240,200,.9)' });
      kick();
    },
    burstEl: function (el, o) {
      if (!el || !el.getBoundingClientRect) return;
      const r = el.getBoundingClientRect(); if (!r.width && !r.height) return;
      FX.burst(r.left + r.width / 2, r.top + r.height / 2, o);
    },
    ripple: function (x, y, color) {
      if (!ensure() || reduce || lite()) return;
      rings.push({ x: x, y: y, r0: 4, r1: 34, t: 0, life: 0.45, color: color || 'rgba(255,255,255,.9)' }); kick();
    },
    confetti: function () {
      if (lite() || !ensure()) return;
      const cols = ['#ffe066', '#ff6b6b', '#4dabf7', '#69db7c', '#da77f2', '#ffa94d', '#ffffff'], n = reduce ? 30 : 160;
      for (let i = 0; i < n; i++) {
        const fromLeft = i % 2 === 0, x = fromLeft ? -10 : W + 10, y = H * (0.55 + Math.random() * 0.35);
        const ang = (fromLeft ? -1 : -Math.PI + 1) + (Math.random() - 0.5) * 0.7 - (fromLeft ? 0.15 : -0.15), v = 520 + Math.random() * 520;
        add({ kind: 'paper', x: x, y: y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, g: 520, drag: 0.975, size: 7 + Math.random() * 7,
          color: pick(cols), life: 2.2 + Math.random() * 1.2, t: 0, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, flip: 6 + Math.random() * 8 });
      }
      kick();
    }
  };
  FX.alive = function () { return ps.length + rings.length; };
  RR.FX = FX;

  /* ---------- 自動掛到小遊戲 ---------- */
  const SCR = ['scrWhack', 'scrWheel', 'scrPlat', 'scrMarble', 'scrBj', 'scrOrb', 'scrMj', 'scr2048', 'scrGomoku', 'scrC4', 'scrFlight', 'scrPachi', 'scrKangle', 'scrRummi', 'scrXq', 'scrChess'];
  // 格子 class → 特效。win 是連線的格子，重畫時會再出現，所以同一個位置 8 秒內只爆一次
  // 每條規則只在指定的小遊戲畫面生效（同一個 class 在不同遊戲意思不同，例如西洋棋的 hit 是「可以吃的格子」）
  const RULES = [
    { scr: ['scrWhack'], cls: 'hit', n: 12, size: 3.6, speed: 240, life: 0.45, color: ['#ffd24a', '#c98a4b', '#fff'] },   // 打中地鼠
    { scr: ['scrWheel'], cls: 'won', n: 26, size: 4, speed: 300, life: 0.8, color: ['#ffd24a', '#fff3b0', '#ffffff'], hold: 1500 },   // 抽獎機中獎格
    { snd: 'merge', scr: ['scr2048'], cls: 'mg', n: 18, size: 4.4, speed: 280, life: 0.55, useBg: true },        // 2048 合併
    { snd: 'chime', scr: ['scrOrb'], cls: 'hit', n: 10, size: 4, speed: 230, life: 0.5, useBg: true },          // 轉珠消除
    { snd: 'thud', scr: ['scrChess'], cls: 'cap', n: 18, size: 3.4, speed: 280, life: 0.6, color: ['#ff6b6b', '#ffe066', '#fff'] },   // 西洋棋吃子
    { snd: 'tap', scr: ['scrChess', 'scrXq'], cls: 'mv', n: 6, size: 2.4, speed: 130, life: 0.35, g: 200, glow: false, color: ['#fff6d8', '#e8d3a0'] },   // 棋子落下的灰塵
    { snd: 'boom', scr: ['scrFlight'], cls: 'flBoom', n: 22, size: 4, speed: 320, life: 0.7, color: ['#ff922b', '#ffe066', '#ff6b6b'] },  // 飛行棋撞機
    { snd: 'chime', scr: ['scrRummi'], cls: 'rsNew', n: 10, size: 3, speed: 200, life: 0.5, color: ['#69db7c', '#ffe066', '#fff'] },     // 德國麻將新牌組
    { scr: ['scrGomoku', 'scrC4'], cls: 'win', n: 8, size: 3, speed: 170, life: 0.7, color: ['#ffe066', '#fff'], hold: 8000 },   // 連線（重畫時會再出現，8 秒內同一格只爆一次）
    { snd: 'tock', scr: ['scrGomoku', 'scrC4'], cls: 'drop', n: 5, size: 2.4, speed: 120, life: 0.35, g: 200, color: ['#ffffff', '#ffe9a8'] }   // 落子
  ];
  // 動作音效：同一個時間點只響一次（一次合併好幾格時不會疊成一團）
  let sndT = 0;
  function sound(kind, el) {
    const S = RR.Sfx; if (!S || !S.tone) return;
    const now = performance.now(); if (now - sndT < 60) return; sndT = now;
    try {
      if (kind === 'tock') { S.tone(520, 0.05, 'triangle', 0.12, 380); S.noise(0.03, 0.05); }
      else if (kind === 'tap') { S.tone(340, 0.06, 'triangle', 0.1, 260); }
      else if (kind === 'thud') { S.tone(160, 0.14, 'sine', 0.16, 90); S.noise(0.06, 0.08); }
      else if (kind === 'boom') { S.noise(0.25, 0.14); S.tone(110, 0.3, 'sawtooth', 0.08, 50); }
      else if (kind === 'chime') { S.tone(880, 0.08, 'triangle', 0.08, 1320); }
      else if (kind === 'merge') { const v = parseInt(el && el.textContent, 10) || 4, f = 330 * Math.pow(1.12, Math.log2(v)); S.tone(f, 0.09, 'triangle', 0.09, f * 1.5); }
    } catch (e) { /* 沒有聲音也沒關係 */ }
  }
  const SEL = RULES.map(function (R) { return '.' + R.cls; }).join(',');
  const seen = new Map();
  function bgOf(el) {
    const c = getComputedStyle(el).backgroundColor;
    return c && c !== 'transparent' && c !== 'rgba(0, 0, 0, 0)' ? [c, '#ffffff'] : null;
  }
  function check(el, sid) {
    if (!el.classList) return;
    for (let i = 0; i < RULES.length; i++) {
      const R = RULES[i]; if (R.scr.indexOf(sid) < 0 || !el.classList.contains(R.cls)) continue;
      const r = el.getBoundingClientRect(); if (!r.width) return;
      const key = R.cls + ':' + Math.round(r.left / 4) + ':' + Math.round(r.top / 4), now = Date.now();
      if (now - (seen.get(key) || 0) < (R.hold || 250)) return;
      seen.set(key, now);
      if (seen.size > 400) seen.clear();
      if (R.confetti) { FX.confetti(); return; }
      if (R.snd) sound(R.snd, el);
      FX.burst(r.left + r.width / 2, r.top + r.height / 2, { n: R.n, size: R.size, speed: R.speed, life: R.life, g: R.g, glow: R.glow, color: (R.useBg && bgOf(el)) || R.color });
      return;
    }
  }
  function watch() {
    SCR.forEach(function (id) {
      const scr = document.getElementById(id); if (!scr) return;
      new MutationObserver(function (list) {
        if (scr.classList.contains('hide')) return;
        // 等這一輪畫完（位置、顏色都套上）再量
        requestAnimationFrame(function () {
          list.forEach(function (m) {
            if (m.type === 'attributes') { check(m.target, id); return; }
            m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { check(n, id); if (n.querySelectorAll) n.querySelectorAll(SEL).forEach(function (c) { check(c, id); }); } });
          });
        });
      }).observe(scr, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();

  /* ---------- 畫面任何一處點擊：小漣漪＋幾點星火（3D 遊戲進行中和 AR 不加，避免干擾操作） ---------- */
  const TAP_COL = ['#ffe066', '#8fe3ff', '#ffffff', '#ffb3d9'];
  document.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return;
    const b = document.body;
    if (b.classList.contains('playing') || b.classList.contains('racing')) return;
    const t = e.target; if (t.closest && t.closest('input, select, textarea, #arBox')) return;
    FX.ripple(e.clientX, e.clientY);
    FX.burst(e.clientX, e.clientY, { n: 5, size: 2.2, speed: 110, life: 0.32, g: 60, color: [TAP_COL[Math.floor(Math.random() * TAP_COL.length)], '#fff'], glow: true });
  }, { passive: true, capture: true });

  /* ---------- 數字跳動：金幣、收入等數字變大時輕輕彈一下，變小時不彈 ---------- */
  function bumpWatch() {
    ['money', 'hubCoin', 'coinTag', 'coinTag2', 'coinTag3', 'coinTag4', 'coinTag5', 'coinTag6', 'coinTag7'].forEach(function (id) {
      const el = document.getElementById(id); if (!el) return;
      let prev = parseFloat(String(el.textContent).replace(/[^0-9.-]/g, '')) || 0;
      new MutationObserver(function () {
        const v = parseFloat(String(el.textContent).replace(/[^0-9.-]/g, '')) || 0;
        if (v > prev && !reduce && !lite()) { el.classList.remove('numBump'); void el.offsetWidth; el.classList.add('numBump'); }
        prev = v;
      }).observe(el, { childList: true, characterData: true, subtree: true });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bumpWatch); else bumpWatch();

  /* ---------- 全站按鍵按下漣漪 ---------- */
  document.addEventListener('pointerdown', function (e) {
    if (reduce || lite() || e.button > 0) return;
    const b = e.target.closest && e.target.closest('.btn, .icon, .mcard, .tile, .screen:not(#scrMenu):not(#scrHub) button, .g2Cell, .orbCell, .chSq, .xqPt, .gmCell, .c4Slot, .dwCell, .bjCard, .rmTile, .cgCard');   // 小遊戲裡的格子、棋子、牌也有按下效果
    if (!b || b.disabled) return;
    const r = b.getBoundingClientRect(); if (!r.width) return;
    const box = document.createElement('div'), dot = document.createElement('i'), d = Math.hypot(r.width, r.height) * 2;
    box.className = 'pressFx'; box.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;border-radius:' + getComputedStyle(b).borderRadius;
    dot.style.cssText = 'left:' + (e.clientX - r.left) + 'px;top:' + (e.clientY - r.top) + 'px;width:' + d + 'px;height:' + d + 'px';
    box.appendChild(dot); document.body.appendChild(box);
    setTimeout(function () { box.remove(); }, 550);
  }, { passive: true, capture: true });
})();
