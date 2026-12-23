/* 遺跡跑酷（休閒模式「跳關」）：原創角色「撿荒者」，橫向捲動。
   機制：跑、跳、衝刺（衝刺撞碎脆石牆、撞碎碎石獸）。收集 12 個古代齒輪，才能打開回收點的齒輪門。 */
(function (root) {
  'use strict';
  const T = 12, VH = 180, STEP = 1 / 60;
  let VW = 320;   // 看得到多寬：橫式 320、直式 186（拉近，畫面大將近一倍）
  const GRAV = 0.42, MAXFALL = 6.5, RUN = 2.0, ACC = 0.3, FRIC = 0.26;
  const JUMP = -6.2, DASH_V = 5.4, DASH_T = 12, DASH_CD = 32, COYOTE = 6, JBUF = 6;
  const PW = 8, PH = 13, GEARS_NEED = 12, LIVES = 3, DEAD_T = 72, END_DELAY = 1500;
  const SOLID = { '#': 1, '=': 1, 'x': 1, 'W': 1 };
  const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyJ: 'dash', KeyK: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash' };

  // 地圖（原創）：# 石磚  = 石台  x 脆石牆（衝刺撞碎）  W 齒輪門  G 回收點  g 古代齒輪  b 碎石獸  P 起點
  function buildMap() {
    const W = 170, H = 15, m = [];
    for (let r = 0; r < H; r++) m.push(new Array(W).fill('.'));
    const put = function (c, r, ch) { if (c >= 0 && c < W && r >= 0 && r < H) m[r][c] = ch; };
    const rect = function (c0, r0, c1, r1, ch) { for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) put(c, r, ch); };
    rect(0, 13, W - 1, 14, '#');
    [[27, 29], [61, 63], [99, 101], [133, 135]].forEach(function (p) { rect(p[0], 13, p[1], 14, '.'); });
    // 石台（不放在坑的正上方，免得起跳時撞頭）
    [[14, 18], [36, 40], [52, 56], [70, 74], [86, 90], [102, 106], [120, 124], [136, 140], [146, 150]].forEach(function (p) { rect(p[0], 10, p[1], 10, '='); });
    rect(46, 8, 46, 12, 'x'); rect(80, 8, 80, 12, 'x'); rect(116, 8, 116, 12, 'x');
    rect(158, 8, 158, 12, 'W');
    rect(166, 11, 166, 12, 'G');
    [[10, 12], [16, 9], [20, 9], [26, 7], [33, 12], [38, 9], [43, 12], [53, 9], [60, 12], [71, 9], [84, 7], [92, 12], [106, 9], [112, 7], [122, 9], [130, 12], [139, 12], [150, 9]].forEach(function (p) { put(p[0], p[1], 'g'); });
    [[32, 12], [58, 12], [76, 12], [98, 12], [118, 12], [141, 12]].forEach(function (p) { put(p[0], p[1], 'b'); });
    put(2, 12, 'P');
    return m;
  }

  let st = null, raf = 0, last = 0, acc = 0, keys = {}, touch = {}, onDone = null, host = null, cvs = null, ctx = null, endTimer = 0;

  function loadLevel(lives, t) {
    const m = buildMap();
    st = { m: m, W: m[0].length, H: m.length, lives: lives, gears: 0, gearList: [], beasts: [], parts: [], msg: '', msgT: 0,
      t: t || 0, over: 0, won: false, dead: 0, deadT: 0, gateOpen: false, prev: {}, cam: 0,
      p: { x: 0, y: 0, w: PW, h: PH, vx: 0, vy: 0, on: false, coy: 0, jbuf: 0, dash: 0, cd: 0, face: 1 } };
    for (let r = 0; r < st.H; r++) for (let c = 0; c < st.W; c++) {
      const ch = m[r][c];
      if (ch === 'P') { st.p.x = c * T; st.p.y = (r + 1) * T - PH; m[r][c] = '.'; }
      else if (ch === 'g') { st.gearList.push({ c: c, r: r, got: false }); m[r][c] = '.'; }
      else if (ch === 'b') { st.beasts.push({ x: c * T + 2, y: (r + 1) * T - 9, w: 8, h: 9, vx: -0.22, vy: 0, alive: true, dead: 0 }); m[r][c] = '.'; }
    }
  }

  function tileAt(c, r) {
    if (c < 0 || c >= st.W) return '#';
    if (r < 0 || r >= st.H) return '.';
    return st.m[r][c];
  }
  function solidBox(x, y, w, h) {
    const c0 = Math.floor(x / T), c1 = Math.floor((x + w - 0.001) / T), r0 = Math.floor(y / T), r1 = Math.floor((y + h - 0.001) / T);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (SOLID[tileAt(c, r)]) return true;
    return false;
  }
  function eachTile(x, y, w, h, fn) {
    const c0 = Math.floor(x / T), c1 = Math.floor((x + w - 0.001) / T), r0 = Math.floor(y / T), r1 = Math.floor((y + h - 0.001) / T);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fn(c, r);
  }
  function overlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) st.parts.push({ x: x, y: y, vx: (Math.random() - 0.5) * 2.2, vy: -Math.random() * 2, life: 24 + Math.random() * 14, color: color });
  }
  function say(txt) { st.msg = txt; st.msgT = 120; }

  // 沿一個軸移動，逐像素檢查；衝刺時撞碎脆石牆
  function moveAxis(e, horiz, amt, dash) {
    let rem = Math.abs(amt); const s = amt >= 0 ? 1 : -1;
    while (rem > 1e-6) {
      const d = Math.min(1, rem); rem -= d;
      const nx = horiz ? e.x + s * d : e.x, ny = horiz ? e.y : e.y + s * d;
      if (dash) eachTile(nx, ny, e.w, e.h, function (c, r) { if (tileAt(c, r) === 'x') { st.m[r][c] = '.'; burst(c * T + 6, r * T + 6, '#9a7a5a', 6); } });
      if (solidBox(nx, ny, e.w, e.h)) return true;
      e.x = nx; e.y = ny;
    }
    return false;
  }

  function die() {
    if (st.dead || st.over) return;
    st.dead = 1; st.deadT = DEAD_T; st.lives--;
    burst(st.p.x + 4, st.p.y + 6, '#ff8a7a', 14);
  }

  function openGate() {
    st.gateOpen = true;
    for (let r = 0; r < st.H; r++) for (let c = 0; c < st.W; c++) if (st.m[r][c] === 'W') { st.m[r][c] = '.'; burst(c * T + 6, r * T + 6, '#8fa3ab', 8); }
    say('齒輪門打開了！');
  }

  function stepPlayer(inp) {
    const p = st.p, pr = st.prev;
    const jumpPressed = inp.jump && !pr.jump, dashPressed = inp.dash && !pr.dash;
    pr.jump = inp.jump; pr.dash = inp.dash;
    if (p.cd > 0) p.cd--;
    if (dashPressed && p.cd === 0 && p.dash === 0) { p.dash = DASH_T; p.cd = DASH_CD; p.vx = DASH_V * p.face; p.vy = 0; }
    if (p.dash > 0) {
      p.dash--;
      if (p.dash === 0) p.vx = p.face * RUN * 0.6;
    } else {
      const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      if (dir) p.face = dir;
      const target = dir * RUN, step = dir ? ACC : FRIC;
      if (p.vx < target) p.vx = Math.min(target, p.vx + step);
      else if (p.vx > target) p.vx = Math.max(target, p.vx - step);
    }
    p.jbuf = jumpPressed ? JBUF : Math.max(0, p.jbuf - 1);
    p.coy = p.on ? COYOTE : Math.max(0, p.coy - 1);
    if (p.jbuf > 0 && p.coy > 0 && p.dash === 0) { p.vy = JUMP; p.on = false; p.coy = 0; p.jbuf = 0; }
    if (p.dash === 0) {
      if (!inp.jump && p.vy < -2) p.vy = -2;   // 放開跳鍵就矮跳
      p.vy = Math.min(MAXFALL, p.vy + GRAV);
    }
    if (moveAxis(p, true, p.vx, p.dash > 0)) { p.vx = 0; p.dash = 0; }
    p.on = false;
    if (moveAxis(p, false, p.vy, false)) { if (p.vy > 0) p.on = true; p.vy = 0; }
  }

  function stepBeasts() {
    st.beasts.forEach(function (b) {
      if (!b.alive) { b.dead++; return; }
      b.vy = Math.min(MAXFALL, b.vy + GRAV);
      if (moveAxis(b, false, b.vy, false)) b.vy = 0;
      if (moveAxis(b, true, b.vx, false)) b.vx = -b.vx;
      const frontX = b.vx > 0 ? b.x + b.w : b.x - 1;
      if (!solidBox(frontX, b.y + b.h + 1, 1, 1)) b.vx = -b.vx;   // 前面沒地就轉身
      if (overlap(st.p, b)) {
        if (st.p.dash > 0) { b.alive = false; b.dead = 0; burst(b.x + 5, b.y + 5, '#9aa0a9', 10); }
        else die();
      }
    });
  }

  function collectAndCheck() {
    const p = st.p;
    st.gearList.forEach(function (g) {
      if (g.got) return;
      const gb = { x: g.c * T + 3, y: g.r * T + 3, w: 6, h: 6 };
      if (overlap(p, gb)) { g.got = true; st.gears++; burst(gb.x + 3, gb.y + 3, '#e8b84a', 6); }
    });
    if (!st.gateOpen && st.gears >= GEARS_NEED) openGate();
    eachTile(p.x, p.y, p.w, p.h, function (c, r) {
      if (tileAt(c, r) !== 'G' || st.over) return;
      if (st.gateOpen) { st.over = 'win'; st.won = true; }
      else say('還差 ' + (GEARS_NEED - st.gears) + ' 個齒輪');
    });
  }

  function updateParts() {
    st.parts = st.parts.filter(function (q) {
      q.x += q.vx; q.y += q.vy; q.vy += 0.12; q.life--;
      return q.life > 0;
    });
  }

  function stepGame(inp) {
    if (st.over) return;
    updateParts();
    if (st.msgT > 0) st.msgT--;
    if (st.dead) {
      st.deadT--;
      if (st.deadT <= 0) { if (st.lives <= 0) st.over = 'lose'; else loadLevel(st.lives, st.t); }
      return;
    }
    st.t += STEP;
    stepPlayer(inp);
    if (st.p.y > st.H * T + 10) { die(); return; }   // 掉進坑裡
    stepBeasts();
    if (!st.dead) collectAndCheck();
  }

  // ---- 畫面（只負責外觀；邏輯不動） ----
  const PAL = { hood: '#1fb5a6', hoodD: '#137a70', face: '#f5d8b4', goggle: '#ffd84a', goggleD: '#a8741a', scarf: '#e8453c', scarfD: '#a52a24', coat: '#5a4a6e', coatD: '#3c3150', pack: '#c98a3a', packD: '#8a5a22', boot: '#2a2230', outline: '#141019', lamp: '#8ff7ff' };
  let scarf = [], fx = { land: 0, lastOn: true, trail: [] }, deco = null;
  // 一次決定好的裝飾（星星、雲、螢火蟲、遠景大樓窗戶），每局一樣、不會閃爍
  function makeDeco() {
    let s = 7; const r = function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const d = { stars: [], clouds: [], flies: [], towers: [], arches: [] };
    for (let i = 0; i < 60; i++) d.stars.push([r() * 320, r() * 70, r() < 0.2 ? 2 : 1, r() * 6.3]);
    for (let i = 0; i < 6; i++) d.clouds.push([r() * 520, 18 + r() * 40, 26 + r() * 30]);
    for (let i = 0; i < 14; i++) d.flies.push([r() * 320, 60 + r() * 90, r() * 6.3, 0.4 + r() * 0.6]);
    for (let i = 0; i < 16; i++) { const w = 18 + Math.floor(r() * 18), h = 40 + Math.floor(r() * 60), win = []; for (let k = 0; k < 10; k++) if (r() < 0.45) win.push([2 + Math.floor(r() * (w - 6)), 6 + Math.floor(r() * (h - 14))]); d.towers.push([i * 44 + Math.floor(r() * 12), w, h, win, r() < 0.5]); }
    for (let i = 0; i < 8; i++) d.arches.push([i * 110 + Math.floor(r() * 30), 34 + Math.floor(r() * 18), r() < 0.6]);
    return d;
  }
  function px(g, c, x, y, w, h) { g.fillStyle = c; g.fillRect(x, y, w, h); }
  function drawGear(g, cx, cy, ang) {
    g.save(); g.translate(cx, cy); g.rotate(ang);
    g.fillStyle = '#7a5410'; for (let k = 0; k < 8; k++) { g.rotate(Math.PI / 4); g.fillRect(-1.5, -5.2, 3, 2.4); }
    g.fillStyle = '#f2c14a'; for (let k = 0; k < 8; k++) { g.rotate(Math.PI / 4); g.fillRect(-1, -4.8, 2, 2); }
    g.beginPath(); g.arc(0, 0, 3.4, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffe9a0'; g.fillRect(-2, -2.5, 2, 1);
    g.fillStyle = '#7a5410'; g.beginPath(); g.arc(0, 0, 1.2, 0, Math.PI * 2); g.fill();
    g.restore();
    const tw = (st.t * 3 + cx * 0.1) % 3; if (tw < 0.35) { g.fillStyle = 'rgba(255,255,230,' + (1 - tw / 0.35).toFixed(2) + ')'; g.fillRect(cx + 3, cy - 5, 1, 3); g.fillRect(cx + 2, cy - 4, 3, 1); }
  }
  // 撿荒者：兜帽＋護目鏡＋會飄的紅圍巾＋背包天線燈；跑步 4 格、跳／落／衝刺各自的姿勢、落地壓扁
  function drawPlayer(g, cam) {
    const p = st.p, f = p.face, x0 = Math.round(p.x - cam), y0 = Math.round(p.y);
    const run = p.on && Math.abs(p.vx) > 0.15, fr = run ? (st.t * 10 | 0) % 4 : 0;
    if (p.on && !fx.lastOn) fx.land = 6; fx.lastOn = p.on; if (fx.land > 0) fx.land--;
    const squash = fx.land > 3 ? 1 : 0, bob = run ? [0, -1, 0, -1][fr] : 0;
    // 衝刺殘影
    if (p.dash > 0) { fx.trail.push([p.x, p.y, 1]); if (fx.trail.length > 5) fx.trail.shift(); } else if (fx.trail.length) fx.trail.shift();
    fx.trail.forEach(function (t, i) { g.globalAlpha = 0.12 + i * 0.06; px(g, '#6ff7e6', Math.round(t[0] - cam) + 1, Math.round(t[1]) + 1, 7, 12); });
    g.globalAlpha = 1;
    // 圍巾：尾端跟著前一個位置拖著走
    const neck = [p.x + (f > 0 ? 2 : 6), p.y + 5 + bob];
    scarf.unshift([neck[0], neck[1]]); if (scarf.length > 7) scarf.length = 7;
    for (let i = 1; i < scarf.length; i++) {
      const s = scarf[i], wave = Math.sin(st.t * 14 + i) * (run || !p.on ? 0.6 : 0.2);
      px(g, i % 2 ? PAL.scarf : PAL.scarfD, Math.round(s[0] - cam - f * i * 1.2), Math.round(s[1] + wave + i * 0.25), 2, 2);
    }
    const X = function (dx) { return f > 0 ? x0 + dx : x0 + (8 - dx - 1); };   // 依面向左右翻轉
    const P = function (c, dx, dy, w, h) { const xx = f > 0 ? x0 + dx : x0 + 8 - dx - w; px(g, c, xx, y0 + dy + bob + squash, w, h - (dy > 6 ? squash : 0)); };
    // 外框（讓角色在背景上很清楚）
    g.globalAlpha = 0.55; P(PAL.outline, 0, 0, 8, 14); g.globalAlpha = 1;
    // 背包＋天線燈
    P(PAL.packD, -2, 5, 3, 5); P(PAL.pack, -2, 5, 2, 4); P('#6a6a7a', -1, 1, 1, 4);
    const lampOn = (st.t * 2 | 0) % 2 === 0; P(lampOn ? PAL.lamp : '#3a8a90', -1, 0, 1, 1);
    if (lampOn) { g.fillStyle = 'rgba(143,247,255,.25)'; g.beginPath(); g.arc(X(-1) + 0.5, y0 + bob + 0.5, 3, 0, Math.PI * 2); g.fill(); }
    // 身體（外套）
    P(PAL.coatD, 1, 6, 6, 5); P(PAL.coat, 2, 6, 4, 4); P('#c8b8e0', 3, 8, 2, 1);
    // 腿：跑步四格、空中收腿、衝刺往後伸
    const L = PAL.boot;
    if (p.dash > 0) { P(L, 0, 11, 3, 2); P(L, 5, 11, 3, 2); }
    else if (!p.on) { if (p.vy < 0) { P(L, 1, 11, 2, 2); P(L, 5, 10, 2, 2); } else { P(L, 1, 11, 2, 3); P(L, 5, 11, 2, 3); } }
    else if (run) { const a = [[1, 11, 5, 12], [2, 11, 4, 11], [1, 12, 5, 11], [3, 11, 3, 11]][fr]; P(L, a[0], a[1], 2, 14 - a[1]); P(L, a[2], a[3], 2, 14 - a[3]); }
    else { P(L, 1, 11, 2, 3); P(L, 5, 11, 2, 3); }
    // 手臂
    P(PAL.coatD, run ? [6, 5, 6, 7][fr] : 6, run ? 7 : 7, 2, 3);
    // 頭：兜帽＋臉＋護目鏡
    P(PAL.hoodD, 1, 0, 7, 6); P(PAL.hood, 1, 0, 6, 5); P(PAL.hood, 0, 2, 1, 3);
    P(PAL.face, 3, 2, 4, 3);
    P(PAL.goggleD, 3, 2, 5, 2); P(PAL.goggle, 4, 2, 3, 1); P('#fff', 5, 2, 1, 1);
    P('#d89a7a', 5, 4, 1, 1);
    // 圍巾（脖子）
    P(PAL.scarf, 1, 5, 6, 1);
  }
  function drawBeast(g, b, cam) {
    const x = Math.round(b.x - cam), y = Math.round(b.y), step = (st.t * 6 | 0) % 2;
    if (!b.alive) { if (b.dead <= 20) { px(g, '#9aa0a9', x, y + 4 + (b.dead >> 3), 2, 2); px(g, '#7a808a', x + 6, y + 2 + (b.dead >> 2), 2, 2); px(g, '#b8bec6', x + 3, y + (b.dead >> 2), 2, 2); } return; }
    px(g, 'rgba(0,0,0,.3)', x, y + b.h - 1, b.w, 1);
    px(g, '#4a4f58', x, y + 2, b.w, b.h - 3); px(g, '#6f747d', x + 1, y + 1, b.w - 2, b.h - 4); px(g, '#9aa0a9', x + 2, y + 1, 3, 2);
    px(g, '#3a3e46', x + 1 + step, y + b.h - 2, 2, 2); px(g, '#3a3e46', x + b.w - 3 - step, y + b.h - 2, 2, 2);
    const blink = (st.t * 1.3 + b.x) % 4 < 0.12;
    if (!blink) { px(g, '#ff5a4e', x + 1, y + 4, 2, 2); px(g, '#ff5a4e', x + b.w - 3, y + 4, 2, 2); g.fillStyle = 'rgba(255,90,78,.35)'; g.fillRect(x, y + 3, b.w, 4); }
  }
  function draw() {
    const g = ctx, p = st.p;
    if (!deco) deco = makeDeco();
    st.cam = Math.max(0, Math.min(st.W * T - VW, p.x + PW / 2 - VW * (VW < 300 ? 0.34 : 0.42)));
    const cam = Math.floor(st.cam), t = st.t;
    // 天空：黃昏漸層＋星星＋發光的月亮
    const grad = g.createLinearGradient(0, 0, 0, VH); grad.addColorStop(0, '#1a1638'); grad.addColorStop(0.45, '#4a3a6a'); grad.addColorStop(0.75, '#c86a5a'); grad.addColorStop(1, '#f0a868');
    g.fillStyle = grad; g.fillRect(0, 0, VW, VH);
    deco.stars.forEach(function (s) { g.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + s[3])); px(g, '#fff', Math.round(s[0]), Math.round(s[1]), s[2], s[2]); }); g.globalAlpha = 1;
    { const mx = VW - 58, mg = g.createRadialGradient(mx, 32, 4, mx, 32, 34); mg.addColorStop(0, 'rgba(255,240,200,.55)'); mg.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = mg; g.fillRect(mx - 42, 0, 90, 70);
      g.fillStyle = '#fff4d6'; g.beginPath(); g.arc(mx, 32, 11, 0, Math.PI * 2); g.fill(); px(g, '#e8d8b0', mx - 6, 28, 3, 3); px(g, '#e8d8b0', mx + 3, 35, 2, 2); }
    deco.clouds.forEach(function (c) { const x = Math.round(((c[0] - cam * 0.1 - t * 3) % 560 + 560) % 560 - 60); g.fillStyle = 'rgba(255,200,210,.25)'; g.fillRect(x, Math.round(c[1]), Math.round(c[2]), 5); g.fillRect(x + 6, Math.round(c[1]) - 3, Math.round(c[2] * 0.6), 4); });
    // 遠景：廢墟城市剪影（有些窗戶還亮著）
    deco.towers.forEach(function (tw) {
      const bx = Math.round(((tw[0] - cam * 0.2) % 704 + 704) % 704 - 40), top = 150 - tw[2];
      px(g, '#2a2342', bx, top, tw[1], tw[2] + 40); if (tw[4]) px(g, '#2a2342', bx + 4, top - 8, 3, 8);
      tw[3].forEach(function (w, i) { if ((i + (t * 0.3 | 0)) % 7) px(g, '#ffc86a', bx + w[0], top + w[1], 2, 2); });
    });
    // 中景：斷掉的拱門與柱子＋垂下的藤蔓
    deco.arches.forEach(function (a) {
      const bx = Math.round(((a[0] - cam * 0.45) % 880 + 880) % 880 - 60), top = 156 - 70;
      px(g, '#3a3352', bx, top, 10, 80); px(g, '#3a3352', bx + 40, top + (a[2] ? 18 : 0), 10, 80);
      px(g, '#463e62', bx + 1, top, 3, 80);
      if (!a[2]) { px(g, '#3a3352', bx, top - 6, 50, 7); px(g, '#463e62', bx, top - 6, 50, 2); }
      for (let k = 0; k < 4; k++) { const vx = bx + 4 + k * 12, len = 8 + ((k * 7 + a[0]) % 14); px(g, '#2f6a4a', vx, top + 1, 1, len); px(g, '#4a9a5a', vx, top + len - 1, 2, 2); }
    });
    // 地形
    const c0 = Math.max(0, Math.floor(cam / T)), c1 = Math.min(st.W - 1, Math.floor((cam + VW) / T) + 1);
    for (let r = 0; r < st.H; r++) for (let c = c0; c <= c1; c++) {
      const ch = st.m[r][c], x = c * T - cam, y = r * T;
      if (ch === '#') {
        const top = tileAt(c, r - 1) !== '#';
        px(g, '#4a4458', x, y, T, T); px(g, '#5c5670', x, y, T, 5); px(g, '#5c5670', x, y + 6, T, 5);
        px(g, '#3a3448', x, y + 5, T, 1); px(g, '#3a3448', x, y + 11, T, 1); px(g, '#3a3448', x + (r % 2 ? 3 : 8), y, 1, 5); px(g, '#3a3448', x + (r % 2 ? 9 : 2), y + 6, 1, 5);
        px(g, '#6e6884', x + 1, y + 1, 3, 1);
        if (top) { px(g, '#3f8a4a', x, y, T, 3); px(g, '#5fb85a', x, y, T, 1); if ((c * 7) % 5 < 2) { px(g, '#7ad86a', x + 3, y - 2, 1, 2); px(g, '#7ad86a', x + 5, y - 3, 1, 3); } if ((c * 3) % 7 === 0) { px(g, '#ff7aa8', x + 8, y - 2, 2, 2); px(g, '#ffe066', x + 8, y - 2, 1, 1); } }
      } else if (ch === '=') {
        px(g, '#8a5a32', x, y, T, 5); px(g, '#b07a46', x, y, T, 2); px(g, '#5a3a22', x, y + 5, T, 1);
        px(g, '#5a3a22', x + (c % 2 ? 0 : 11), y, 1, 5); px(g, '#d8c090', x + 2, y + 2, 1, 1); px(g, '#d8c090', x + 9, y + 2, 1, 1);
        if (tileAt(c - 1, r) !== '=' || tileAt(c + 1, r) !== '=') { px(g, '#3a3448', x + (tileAt(c - 1, r) !== '=' ? 1 : 9), y + 6, 2, 5); }
      } else if (ch === 'x') {
        const glow = 0.5 + 0.5 * Math.sin(t * 3 + r);
        px(g, '#7a6a58', x, y, T, T); px(g, '#968470', x + 1, y + 1, T - 2, 4);
        g.fillStyle = 'rgba(255,150,60,' + (0.45 + glow * 0.5).toFixed(2) + ')';
        g.fillRect(x + 3, y + 1, 1, 4); g.fillRect(x + 4, y + 4, 1, 3); g.fillRect(x + 5, y + 6, 3, 1); g.fillRect(x + 8, y + 7, 1, 4);
      } else if (ch === 'W') {
        px(g, '#3e4a56', x, y, T, T); px(g, '#56626e', x + 1, y + 1, T - 2, T - 2); px(g, '#2e3842', x + 5, y, 2, T);
        px(g, '#9aa8b4', x + 2, y + 2, 1, 1); px(g, '#9aa8b4', x + 9, y + 2, 1, 1); px(g, '#9aa8b4', x + 2, y + 9, 1, 1); px(g, '#9aa8b4', x + 9, y + 9, 1, 1);
        if (tileAt(c, r - 1) !== 'W') { drawGear(g, x + 6, y - 8, t); g.font = 'bold 7px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(Math.max(0, GEARS_NEED - st.gears) + '', x + 6, y - 18); g.textAlign = 'left'; }
      } else if (ch === 'G' && r === 11) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 4);
        for (let k = 3; k > 0; k--) { g.fillStyle = 'rgba(95,242,210,' + (0.08 * k + 0.1 * pulse).toFixed(2) + ')'; g.beginPath(); g.ellipse(x + 6, y + 10, 4 + k * 3, 8 + k * 3, 0, 0, Math.PI * 2); g.fill(); }
        g.strokeStyle = '#5ff2d2'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(x + 6, y + 10, 7, 12, 0, 0, Math.PI * 2); g.stroke();
        for (let k = 0; k < 4; k++) { const a = t * 2 + k * 1.57; px(g, '#c8fff4', Math.round(x + 6 + Math.cos(a) * 7), Math.round(y + 10 + Math.sin(a) * 12), 1, 1); }
      }
    }
    st.gearList.forEach(function (gr) {
      if (gr.got) return;
      const gx = gr.c * T - cam + 6, gy = gr.r * T + 6 + Math.sin(t * 3 + gr.c) * 1.2;
      if (gx < -10 || gx > VW + 10) return;
      g.fillStyle = 'rgba(255,210,90,.18)'; g.beginPath(); g.arc(gx, gy, 7, 0, Math.PI * 2); g.fill();
      drawGear(g, gx, gy, t * 2 + gr.c);
    });
    st.beasts.forEach(function (b) { drawBeast(g, b, cam); });
    drawPlayer(g, cam);
    st.parts.forEach(function (q) { g.fillStyle = q.color; g.fillRect(Math.round(q.x - cam), Math.round(q.y), 2, 2); });
    // 螢火蟲
    deco.flies.forEach(function (f) { const fx2 = Math.round(((f[0] - cam * 0.8 + Math.sin(t * f[3] + f[2]) * 8) % VW + VW) % VW), fy = Math.round(f[1] + Math.cos(t * f[3] * 1.3 + f[2]) * 6); g.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + f[2])); px(g, '#fff6a0', fx2, fy, 1, 1); g.fillStyle = 'rgba(255,240,140,.2)'; g.fillRect(fx2 - 1, fy - 1, 3, 3); }); g.globalAlpha = 1;
    // 資訊列：愛心、齒輪圖示
    px(g, 'rgba(16,12,30,.7)', 0, 0, VW, 14); px(g, 'rgba(255,255,255,.08)', 0, 13, VW, 1);
    for (let i = 0; i < LIVES; i++) { const c = i < st.lives ? '#ff4d6d' : '#4a3a5a', hx = 5 + i * 9; px(g, c, hx, 4, 2, 2); px(g, c, hx + 3, 4, 2, 2); px(g, c, hx, 5, 5, 2); px(g, c, hx + 1, 7, 3, 1); px(g, c, hx + 2, 8, 1, 1); }
    drawGear(g, 40, 7, t); g.fillStyle = '#ffe9a0'; g.font = 'bold 8px sans-serif'; g.textBaseline = 'top';
    g.fillText(st.gears + ' / ' + GEARS_NEED, 48, 3);
    const sec = Math.floor(t); g.fillStyle = '#cfe9ff'; g.textAlign = 'right'; g.fillText(Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'), VW - 5, 3); g.textAlign = 'left';
    if (st.msgT > 0) { g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#1a1030'; g.fillText(st.msg, VW / 2 + 1, 25); g.fillStyle = '#ffe066'; g.fillText(st.msg, VW / 2, 24); g.textAlign = 'left'; }
    if (st.dead) { g.fillStyle = 'rgba(200,40,40,.18)'; g.fillRect(0, 0, VW, VH); }
    if (st.over) {
      g.fillStyle = 'rgba(10,6,24,.65)'; g.fillRect(0, 0, VW, VH);
      g.fillStyle = st.over === 'win' ? '#ffe066' : '#ff8f8f'; g.font = 'bold 15px sans-serif'; g.textAlign = 'center';
      g.fillText(st.over === 'win' ? '抵達回收點！' : '遺跡把你吞了', VW / 2, VH / 2 - 14);
      g.fillStyle = '#fff'; g.font = '10px sans-serif'; g.fillText('齒輪 ' + st.gears + '　用時 ' + st.t.toFixed(1) + ' 秒', VW / 2, VH / 2 + 6); g.textAlign = 'left';
    }
  }

  function currentInput() {
    return { left: !!(keys.left || touch.left), right: !!(keys.right || touch.right), jump: !!(keys.jump || touch.jump), dash: !!(keys.dash || touch.dash) };
  }
  function loop(ts) {
    if (!st) return;
    if (!last) last = ts;
    acc += Math.min(100, ts - last); last = ts;
    while (acc >= STEP * 1000) { stepGame(currentInput()); acc -= STEP * 1000; if (st.over) break; }
    draw();
    if (st.over && !endTimer) {
      const r = { win: st.won, gears: st.gears, time: st.t };
      endTimer = setTimeout(function () { const cb = onDone; stop(); if (cb) cb(r); }, END_DELAY);
    }
    raf = requestAnimationFrame(loop);
  }

  function onKey(e, down) {
    const action = KEYMAP[e.code];
    if (!action) return;
    keys[action] = down;
    e.preventDefault();
  }
  function onKeyDown(e) { if (host && host.offsetParent !== null) onKey(e, true); }
  function onKeyUp(e) { if (host) onKey(e, false); }

  function fit() {
    if (!cvs) return; VW = innerHeight > innerWidth ? 186 : 320;
    const kk = Math.min(4, Math.max(2, (window.devicePixelRatio || 1) * 2)), w = Math.round(VW * kk); if (cvs.width !== w) { cvs.width = w; cvs.height = VH * kk; }
    ctx.setTransform(kk, 0, 0, kk, 0, 0); ctx.imageSmoothingEnabled = false; cvs.style.aspectRatio = VW + ' / ' + VH;
  }
  window.addEventListener('resize', function () { if (st) fit(); });
  function start(el, done) {
    scarf = []; fx = { land: 0, lastOn: true, trail: [] };
    stop();
    host = el; onDone = done; host.innerHTML = '';
    cvs = document.createElement('canvas'); cvs.className = 'platCanvas';
    // 內部解析度依螢幕像素比放大（字與圖才不糊），畫的時候仍用 320×180 的座標
    ctx = cvs.getContext('2d'); fit();
    host.appendChild(cvs);
    const pad = document.createElement('div'); pad.className = 'platPad';
    pad.innerHTML = '<button type="button" data-k="left" aria-label="左"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" data-k="jump" aria-label="跳"><svg viewBox="0 0 24 24"><path d="M12 19V6M6 12l6-6 6 6"/></svg></button><button type="button" data-k="dash" aria-label="衝刺"><svg viewBox="0 0 24 24"><path d="M5 6l6 6-6 6M13 6l6 6-6 6"/></svg></button><button type="button" data-k="right" aria-label="右"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>';
    host.appendChild(pad);
    Array.prototype.forEach.call(pad.querySelectorAll('button'), function (b) {
      const k = b.dataset.k;
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); touch[k] = true; });
      const up = function () { touch[k] = false; };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    });
    keys = {}; touch = {};
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
    loadLevel(LIVES, 0); last = 0; acc = 0; raf = requestAnimationFrame(loop);
  }
  function stop() {
    cancelAnimationFrame(raf); raf = 0; st = null; onDone = null;
    clearTimeout(endTimer); endTimer = 0;
    window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp);
    keys = {}; touch = {};
    if (host) host.innerHTML = '';
  }
  function state() { return st ? { lives: st.lives, gears: st.gears, over: st.over, t: st.t, x: st.p.x, y: st.p.y, beasts: st.beasts.filter(function (b) { return b.alive; }).map(function (b) { return [b.x, b.y]; }) } : null; }

  root.RR = root.RR || {};
  root.RR.Plat = { start: start, stop: stop, state: state };
})(typeof window !== 'undefined' ? window : this);
