/* 彈珠（休閒模式，仿怪物彈珠）：在下方拖曳瞄準、放開發射彈珠，彈珠反彈打怪物方塊。
   每回合發 5 顆；所有彈珠落回後，方塊下降一格、上方補新的一排。撐過 15 回合即過關。 */
(function (root) {
  'use strict';
  const W = 320, H = 480, COLS = 7, CW = 44, TOP = 40, RH = 36, LOSE_ROW = 10, ROUNDS = 15;
  const LX = 160, LY = 446, SHOTS = 5, SPEED = 5.5, RAD = 3.5, FIRE_GAP = 6, MAXR = 10, MIN_UP = 0.21;
  let st = null, raf = 0, last = 0, acc = 0, host = null, cvs = null, ctx = null, onDone = null, endTimer = 0;
  let pointer = null, dragging = false;
  // 方塊布局用的亂數（雙人時兩人用同一個種子，布局才會一樣）；彈跳粒子仍用一般亂數
  let layoutR = Math.random;
  function mulberry(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function hpFor(round) { return 1 + Math.floor(round / 2) + (layoutR() < 0.25 ? 1 : 0); }
  function newRow(r) {
    for (let c = 0; c < COLS; c++) if (layoutR() < 0.6) st.blocks.push({ c: c, r: r, hp: hpFor(st.round), born: st.t || 0, ph: Math.random() * 6.3 });
  }
  function reset(round, gears) {
    st = { blocks: [], balls: [], fireLeft: 0, fireT: 0, round: round || 1, gears: gears || 0, shots: SHOTS,
      over: 0, won: false, msg: '', msgT: 0, parts: [], rings: [], shake: 0, vx: 0, vy: 0, aimed: false, t: 0 };
    for (let r = 0; r < 3; r++) newRow(r);
    st.round = 1;
  }
  function say(t) { st.msg = t; st.msgT = 120; }
  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) st.parts.push({ x: x, y: y, vx: (Math.random() - 0.5) * 2.8, vy: (Math.random() - 0.5) * 2.8 - 0.6, life: 20 + Math.random() * 14, max: 34, color: color, sz: 1 + Math.random() * 1.8 });
  }
  function blockAt(c, r) { for (let i = 0; i < st.blocks.length; i++) { const b = st.blocks[i]; if (b.c === c && b.r === r) return b; } return null; }
  function bx(b) { return b.c * CW + 2; }
  function by(b) { return TOP + b.r * RH + 2; }

  function endTurn() {
    // 下降一格，補新的一排
    st.blocks.forEach(function (b) { b.r++; });
    st.shake = 12;
    st.round++;
    if (st.blocks.some(function (b) { return b.r >= LOSE_ROW; })) { st.over = 'lose'; return; }
    if (st.round > ROUNDS) { st.over = 'win'; st.won = true; return; }
    newRow(0);
    st.shots = SHOTS;
    say('第 ' + st.round + ' 回合');
  }

  function stepBall(ball) {
    for (let k = 0; k < 2; k++) {
      ball.x += ball.vx / 2; ball.y += ball.vy / 2;
      if (ball.x < RAD) { ball.x = RAD; ball.vx = Math.abs(ball.vx); }
      if (ball.x > W - RAD) { ball.x = W - RAD; ball.vx = -Math.abs(ball.vx); }
      if (ball.y < RAD) { ball.y = RAD; ball.vy = Math.abs(ball.vy); }
      for (let i = 0; i < st.blocks.length; i++) {
        const b = st.blocks[i], rx = bx(b), ry = by(b), rw = CW - 4, rh = RH - 4;
        const nx = Math.max(rx, Math.min(ball.x, rx + rw)), ny = Math.max(ry, Math.min(ball.y, ry + rh));
        const dx = ball.x - nx, dy = ball.y - ny;
        if (dx * dx + dy * dy < RAD * RAD) {
          if (Math.abs(dx) > Math.abs(dy)) ball.vx = dx > 0 ? Math.abs(ball.vx) : -Math.abs(ball.vx);
          else ball.vy = dy > 0 ? Math.abs(ball.vy) : -Math.abs(ball.vy);
          b.hp--; b.flash = 5; b.hitT = 8;
          burst(ball.x, ball.y, '#ffe27a', 3);
          if (b.hp <= 0) { st.blocks.splice(i, 1); st.gears++; burst(rx + rw / 2, ry + rh / 2, '#ff8a7a', 8); st.rings.push({ x: rx + rw / 2, y: ry + rh / 2, r: 4, life: 16 }); }
          break;
        }
      }
    }
  }

  function step() {
    if (st.over) return;
    st.t++;
    st.parts = st.parts.filter(function (q) { q.x += q.vx; q.y += q.vy; q.vy += 0.06; q.vx *= 0.97; q.life--; return q.life > 0; });
    st.rings = st.rings.filter(function (q) { q.r += 2.5; q.life--; return q.life > 0; });
    st.blocks.forEach(function (b) { if (b.flash > 0) b.flash--; if (b.hitT > 0) b.hitT--; });
    if (st.shake > 0) st.shake--;
    if (st.msgT > 0) st.msgT--;
    if (st.fireLeft > 0) {
      st.fireT--;
      if (st.fireT <= 0) { st.balls.push({ x: LX, y: LY, vx: st.vx, vy: st.vy }); st.fireLeft--; st.fireT = FIRE_GAP; }
    }
    st.balls.forEach(stepBall);
    st.balls = st.balls.filter(function (q) { return q.y < LY + 14; });
    if (st.fireLeft === 0 && st.balls.length === 0 && st.aimed) { st.aimed = false; endTurn(); }
  }

  function aimVec() {
    if (!pointer) return null;
    const dx = pointer.x - LX, dy = pointer.y - LY;
    if (dy > -12) return null;
    const len = Math.hypot(dx, dy);
    let x = dx / len, y = dy / len;
    // 最低仰角約 12 度：太貼近水平時彈珠要左右彈半分鐘以上才落回，這回合像卡住一樣
    if (y > -MIN_UP) { y = -MIN_UP; x = (x < 0 ? -1 : 1) * Math.sqrt(1 - MIN_UP * MIN_UP); }
    return { x: x, y: y };
  }

  /* ---------- 畫面（只負責外觀，不影響遊戲邏輯與雙人同步） ---------- */
  let bg = null;
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // 背景先畫好一張：深色星雲、星星、淡淡的格線
  function makeBg(k) {
    const c = document.createElement('canvas'); c.width = W * k; c.height = H * k; const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0);
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0b1026'); gr.addColorStop(0.55, '#141a3a'); gr.addColorStop(1, '#1d1430'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    [[60, 120, '#5a3aa8'], [260, 260, '#1f6a8a'], [140, 380, '#8a2a6a']].forEach(function (n) { const rg = g.createRadialGradient(n[0], n[1], 0, n[0], n[1], 170); rg.addColorStop(0, n[2] + '55'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, W, H); });
    for (let i = 0; i < 120; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.2 + Math.random() * 0.7).toFixed(2) + ')'; g.beginPath(); g.arc(Math.random() * W, Math.random() * H, Math.random() * 0.9 + 0.2, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(140,170,255,.06)'; g.lineWidth = 1;
    for (let x = 0; x <= W; x += CW) { g.beginPath(); g.moveTo(x, TOP); g.lineTo(x, LY); g.stroke(); }
    for (let y = TOP; y <= LY; y += RH) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    const vg = g.createRadialGradient(W / 2, H / 2, W * 0.3, W / 2, H / 2, H * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
    return c;
  }
  // 怪物的顏色依血量分級：越硬越紅紫
  const TIER = [['#5fe0b0', '#1f8a6a'], ['#7ab8ff', '#2a5ab8'], ['#ffd04a', '#c07a10'], ['#ff8a5a', '#c03a2a'], ['#d070ff', '#6a2aa8']];
  function tierOf(hp) { return TIER[Math.min(TIER.length - 1, hp <= 1 ? 0 : hp <= 2 ? 1 : hp <= 4 ? 2 : hp <= 6 ? 3 : 4)]; }
  function drawBlock(g, b, look) {
    const w = CW - 4, h = RH - 4, age = st.t - (b.born || 0), pop = age < 14 ? Math.max(0.05, 1 - Math.pow(1 - age / 14, 3)) : 1;
    let x = bx(b);
    const y = by(b);
    if (b.hitT > 0) x += Math.sin(b.hitT * 2.4) * 1.6;
    const bob = Math.sin(st.t * 0.06 + (b.ph || 0)) * 0.8, cxp = x + w / 2, cyp = y + h / 2 + bob, T = tierOf(b.hp);
    g.save(); g.translate(cxp, cyp); g.scale(pop, pop);
    g.fillStyle = 'rgba(0,0,0,.35)'; rr(g, -w / 2 + 1, -h / 2 + 3, w, h, 8); g.fill();
    const gr = g.createLinearGradient(0, -h / 2, 0, h / 2); gr.addColorStop(0, T[0]); gr.addColorStop(1, T[1]);
    g.fillStyle = gr; rr(g, -w / 2, -h / 2, w, h, 8); g.fill();
    g.strokeStyle = 'rgba(10,10,30,.7)'; g.lineWidth = 1.4; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.35)'; rr(g, -w / 2 + 3, -h / 2 + 2, w - 6, h * 0.32, 5); g.fill();   // 光澤
    // 眼睛：看向彈珠（沒有彈珠時看發射台）
    const ex = Math.max(-1.2, Math.min(1.2, (look.x - cxp) * 0.02)), ey = Math.max(-1, Math.min(1, (look.y - cyp) * 0.02));
    [-7, 7].forEach(function (dx) { g.fillStyle = '#fff'; g.beginPath(); g.arc(dx, -2, 4, 0, 7); g.fill(); g.fillStyle = '#141428'; g.beginPath(); g.arc(dx + ex * 1.6, -2 + ey * 1.6, 2, 0, 7); g.fill(); });
    g.strokeStyle = '#141428'; g.lineWidth = 1.4; g.beginPath();
    if (b.hitT > 0) g.arc(0, 6, 2.5, 0, 7); else g.arc(0, 4, 4, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
    if (b.flash > 0) { g.fillStyle = 'rgba(255,255,255,' + (b.flash / 5 * 0.75).toFixed(2) + ')'; rr(g, -w / 2, -h / 2, w, h, 8); g.fill(); }
    // 血量徽章
    const s = String(b.hp); g.font = 'bold 9px system-ui, sans-serif'; const bw = Math.max(12, g.measureText(s).width + 6);
    g.fillStyle = '#141428'; rr(g, w / 2 - bw + 2, -h / 2 - 4, bw, 11, 5.5); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, w / 2 - bw / 2 + 2, -h / 2 + 1.6);
    g.restore();
  }
  function draw() {
    const g = ctx;
    g.drawImage(bg, 0, 0, W, H);
    g.save();
    if (st.shake > 0) g.translate((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5);
    // 危險線：怪物越靠近越紅、越閃
    const lowest = st.blocks.reduce(function (m, b) { return Math.max(m, b.r); }, 0), danger = Math.max(0, (lowest - (LOSE_ROW - 4)) / 3), dy = TOP + LOSE_ROW * RH;
    g.strokeStyle = 'rgba(255,80,90,' + Math.min(1, 0.18 + danger * (0.45 + 0.3 * Math.sin(st.t * 0.25))).toFixed(2) + ')'; g.lineWidth = 2; g.setLineDash([6, 5]);
    g.beginPath(); g.moveTo(0, dy); g.lineTo(W, dy); g.stroke(); g.setLineDash([]);
    if (danger > 0) { const dg = g.createLinearGradient(0, dy - 40, 0, dy); dg.addColorStop(0, 'rgba(255,40,60,0)'); dg.addColorStop(1, 'rgba(255,40,60,' + Math.min(0.4, danger * 0.25).toFixed(2) + ')'); g.fillStyle = dg; g.fillRect(0, dy - 40, W, 40); }
    const look = st.balls[0] || { x: LX, y: LY };
    st.blocks.forEach(function (b) { drawBlock(g, b, look); });
    const av = aimVec();
    if (av && !st.aimed && st.fireLeft === 0) {
      // 預測軌跡：沿瞄準方向前進，碰到左右牆或天花板就反彈，碰到第一個方塊就停，並在落點畫個小圈
      let x = LX, y = LY, vx = av.x, vy = av.y, hit = null;
      const pts = [];
      for (let k = 0, d = 0; k < 900 && !hit; k++) {
        x += vx * 2; y += vy * 2; d += 2;
        if (x < RAD) { x = RAD; vx = -vx; } if (x > W - RAD) { x = W - RAD; vx = -vx; } if (y < RAD) { y = RAD; vy = -vy; }
        if (y > LY) break;
        for (let i = 0; i < st.blocks.length; i++) { const b = st.blocks[i], bx0 = bx(b), by0 = by(b); if (x > bx0 - RAD && x < bx0 + CW - 4 + RAD && y > by0 - RAD && y < by0 + RH - 4 + RAD) { hit = { x: x, y: y }; break; } }
        if (d % 10 === 0) pts.push([x, y]);
      }
      g.shadowColor = '#8fe3ff'; g.shadowBlur = 6;
      pts.forEach(function (p, i) { const a = Math.max(0.12, 0.95 - i * 0.012); g.fillStyle = 'rgba(190,240,255,' + a.toFixed(2) + ')'; g.beginPath(); g.arc(p[0], p[1], 1.9 - Math.min(1, i * 0.01), 0, 7); g.fill(); });
      if (hit) { g.strokeStyle = 'rgba(255,226,122,.95)'; g.lineWidth = 1.6; g.beginPath(); g.arc(hit.x, hit.y, RAD + 2 + Math.sin(st.t * 0.3), 0, 7); g.stroke(); }
      g.shadowBlur = 0;
    }
    // 彈珠：拖尾＋發光
    st.balls.forEach(function (q) {
      q.tr = q.tr || []; q.tr.push(q.x, q.y); if (q.tr.length > 16) q.tr.splice(0, 2);
      for (let i = 0; i < q.tr.length; i += 2) { const a = (i + 2) / q.tr.length; g.fillStyle = 'rgba(140,220,255,' + (a * 0.35).toFixed(2) + ')'; g.beginPath(); g.arc(q.tr[i], q.tr[i + 1], RAD * a, 0, 7); g.fill(); }
      const rg = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, RAD * 3.2); rg.addColorStop(0, 'rgba(170,240,255,.55)'); rg.addColorStop(1, 'rgba(170,240,255,0)'); g.fillStyle = rg; g.beginPath(); g.arc(q.x, q.y, RAD * 3.2, 0, 7); g.fill();
      const bgr = g.createRadialGradient(q.x - 1.2, q.y - 1.2, 0.3, q.x, q.y, RAD); bgr.addColorStop(0, '#ffffff'); bgr.addColorStop(1, '#7fd8ff'); g.fillStyle = bgr; g.beginPath(); g.arc(q.x, q.y, RAD, 0, 7); g.fill();
    });
    g.globalCompositeOperation = 'lighter';
    st.parts.forEach(function (q) { g.globalAlpha = Math.max(0, q.life / (q.max || 34)); g.fillStyle = q.color; g.beginPath(); g.arc(q.x, q.y, q.sz || 1.5, 0, 7); g.fill(); });
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    // 方塊被打破時的擴散光環
    st.rings.forEach(function (q) { g.strokeStyle = 'rgba(255,226,122,' + (q.life / 16).toFixed(2) + ')'; g.lineWidth = 2.5 * q.life / 16 + 0.5; g.beginPath(); g.arc(q.x, q.y, q.r, 0, 7); g.stroke(); });
    g.restore();
    // 發射台：砲管跟著瞄準方向轉
    const ang = av && !st.aimed ? Math.atan2(av.y, av.x) : (st.aimed ? Math.atan2(st.vy, st.vx) : -Math.PI / 2);
    const pg = g.createRadialGradient(LX, LY + 4, 2, LX, LY + 4, 30); pg.addColorStop(0, 'rgba(143,227,255,.35)'); pg.addColorStop(1, 'rgba(143,227,255,0)'); g.fillStyle = pg; g.fillRect(LX - 30, LY - 26, 60, 50);
    const bodyG = g.createLinearGradient(0, LY - 10, 0, LY + 10); bodyG.addColorStop(0, '#46e0c8'); bodyG.addColorStop(1, '#1f8a7a');
    g.fillStyle = bodyG; g.beginPath(); g.arc(LX, LY + 2, 12, Math.PI, 0); g.closePath(); g.fill(); g.strokeStyle = '#0d2a33'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#0d2a33'; rr(g, LX - 14, LY + 2, 28, 7, 3); g.fill();
    g.save(); g.translate(LX, LY); g.rotate(ang + Math.PI / 2);   // 砲管畫在機身上面
    g.fillStyle = '#2a3150'; rr(g, -4.5, -24, 9, 22, 3); g.fill(); g.strokeStyle = '#0d2a33'; g.lineWidth = 1.2; g.stroke();
    g.fillStyle = '#8fe3ff'; rr(g, -4.5, -24, 9, 4, 2); g.fill(); g.restore();
    g.fillStyle = '#c8fff4'; g.beginPath(); g.arc(LX, LY, 3, 0, 7); g.fill();
    // 上方資訊列
    g.fillStyle = 'rgba(10,14,34,.72)'; rr(g, 6, 6, W - 12, 22, 11); g.fill(); g.strokeStyle = 'rgba(143,227,255,.35)'; g.lineWidth = 1; g.stroke();
    g.font = 'bold 10px system-ui, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#cfe9ff';
    g.fillText('回合 ' + Math.min(st.round, ROUNDS) + ' / ' + ROUNDS, 16, 17);
    g.textAlign = 'center'; g.fillStyle = '#ffe066'; g.fillText('⚙ ' + st.gears, W / 2, 17);
    g.textAlign = 'right'; g.fillStyle = '#8fe3ff'; g.fillText('● × ' + (st.aimed ? st.fireLeft + st.balls.length : st.shots), W - 16, 17);
    if (st.msgT > 0) {
      const a = Math.min(1, st.msgT / 20), sc = 1 + Math.max(0, (st.msgT - 105) / 15) * 0.3;
      g.save(); g.globalAlpha = a; g.translate(W / 2, H * 0.42); g.scale(sc, sc); g.font = 'bold 22px system-ui, sans-serif'; g.textAlign = 'center';
      g.lineWidth = 4; g.strokeStyle = 'rgba(10,14,34,.85)'; g.strokeText(st.msg, 0, 0); g.fillStyle = '#ffe066'; g.fillText(st.msg, 0, 0); g.restore();
    }
    if (st.over) { g.fillStyle = 'rgba(5,8,20,.55)'; g.fillRect(0, 0, W, H); }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  }

  function toCanvas(e) {
    const r = cvs.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  }
  function onDown(e) {
    if (!st || st.over || st.fireLeft > 0 || st.balls.length > 0) return;
    dragging = true; pointer = toCanvas(e); cvs.setPointerCapture && cvs.setPointerCapture(e.pointerId); e.preventDefault();
  }
  function onMove(e) { if (dragging) { pointer = toCanvas(e); e.preventDefault(); } }
  function onUp(e) {
    if (!dragging) return;
    dragging = false; const av = aimVec(); pointer = null;
    if (!av || st.shots <= 0) return;
    st.vx = av.x * SPEED; st.vy = av.y * SPEED;
    st.shots = 0; st.fireLeft = SHOTS; st.fireT = 0; st.aimed = true;
  }

  function loop(ts) {
    if (!st) return;
    if (!last) last = ts;
    acc += Math.min(100, ts - last); last = ts;
    while (acc >= 1000 / 60) { step(); acc -= 1000 / 60; if (st.over) break; }
    draw();
    if (st.over && !endTimer) {
      const r = { win: st.won, gears: st.gears, round: Math.min(st.round, ROUNDS) };
      endTimer = setTimeout(function () { const cb = onDone; stop(); if (cb) cb(r); }, 1500);
    }
    raf = requestAnimationFrame(loop);
  }

  function start(el, done, seed) {
    stop();
    layoutR = seed == null ? Math.random : mulberry(seed);
    host = el; onDone = done; host.innerHTML = '';
    // 用較高解析度的畫布繪製（依螢幕像素比），放大顯示時字與線才不會糊；邏輯座標仍是 W×H
    const k = Math.min(4, Math.max(2, (window.devicePixelRatio || 1) * 2));
    cvs = document.createElement('canvas'); cvs.width = W * k; cvs.height = H * k; cvs.className = 'platCanvas marbleCanvas';
    ctx = cvs.getContext('2d'); ctx.setTransform(k, 0, 0, k, 0, 0); bg = makeBg(k);
    host.appendChild(cvs);
    cvs.addEventListener('pointerdown', onDown);
    cvs.addEventListener('pointermove', onMove);
    cvs.addEventListener('pointerup', onUp);
    cvs.addEventListener('pointercancel', onUp);
    reset(1, 0);
    last = 0; acc = 0; raf = requestAnimationFrame(loop);
  }
  function stop() {
    cancelAnimationFrame(raf); raf = 0; st = null; onDone = null;
    clearTimeout(endTimer); endTimer = 0; dragging = false; pointer = null;
    if (host) host.innerHTML = '';
  }
  function state() { return st ? { round: Math.min(st.round, ROUNDS), gears: st.gears, over: st.over, won: st.won, balls: st.balls.length, blocks: st.blocks.length } : null; }

  root.RR = root.RR || {};
  root.RR.Marble = { start: start, stop: stop, state: state };
})(typeof window !== 'undefined' ? window : this);
