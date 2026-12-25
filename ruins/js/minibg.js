/* 小遊戲專屬背景：每個小遊戲有自己的主題場景（不用主玩法的廢墟背景），每局重新隨機配色與擺設。
 * RR.MiniBg.show(key)  切到某個小遊戲（換主題並隨機一版）
 * RR.MiniBg.reroll()   新的一局：同主題換一版（配色不會和上一局一樣）
 * RR.MiniBg.hide()     離開小遊戲 */
(function () {
  'use strict';
  const RR = window.RR = window.RR || {};
  let cv = null, cx = null, cur = null, seed = 1, lastVar = {};

  function mulberry(a) { return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function ensure() {
    if (cv) return true;
    if (!document.body) return false;
    cv = document.createElement('canvas'); cv.id = 'miniBg'; cv.setAttribute('aria-hidden', 'true'); cv.className = 'hide';
    document.body.insertBefore(cv, document.body.firstChild.nextSibling);
    cx = cv.getContext('2d');
    let rt = 0; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (cur === 'lobby') lobbyKick(); else if (cur) paint(); }, 150); });
    return true;
  }

  /* ---------- 小工具 ---------- */
  let R = Math.random;
  function rr(a, b) { return a + R() * (b - a); }
  function ri(a, b) { return Math.floor(rr(a, b + 1)); }
  function pick(a) { return a[Math.floor(R() * a.length)]; }
  function lin(x0, y0, x1, y1, stops) { const g = cx.createLinearGradient(x0, y0, x1, y1); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; }
  function rad(x, y, r0, r1, stops) { const g = cx.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); return g; }
  function fill(style) { cx.fillStyle = style; cx.fillRect(0, 0, W, H); }
  function circle(x, y, r, style) { cx.fillStyle = style; cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fill(); }
  function vignette(k) { fill(rad(W / 2, H / 2, Math.min(W, H) * 0.25, Math.max(W, H) * 0.75, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,' + k + ')']])); }
  function bokeh(n, cols, r0, r1, a) {
    cx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) { const x = rr(0, W), y = rr(0, H), r = rr(r0, r1), c = pick(cols); cx.globalAlpha = rr(a * 0.4, a); circle(x, y, r, rad(x, y, 0, r, [[0, c], [1, 'rgba(0,0,0,0)']])); }
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
  }
  function grain(n, col) { cx.fillStyle = col; for (let i = 0; i < n; i++) cx.fillRect(rr(0, W), rr(0, H), rr(1, 2.2), rr(1, 2.2)); }
  function rrect(x, y, w, h, r) { cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }
  // 起伏的山脊線（用幾層正弦疊出來）
  function ridge(baseY, amp, col, rough) {
    const f = [rr(0.002, 0.004), rr(0.006, 0.011), rr(0.02, 0.035)], ph = [rr(0, 6), rr(0, 6), rr(0, 6)];
    cx.fillStyle = col; cx.beginPath(); cx.moveTo(0, H);
    for (let x = 0; x <= W; x += 6) {
      const y = baseY - amp * (Math.sin(x * f[0] + ph[0]) * 0.6 + Math.sin(x * f[1] + ph[1]) * 0.3 + Math.sin(x * f[2] + ph[2]) * 0.1 * rough);
      cx.lineTo(x, y);
    }
    cx.lineTo(W, H); cx.closePath(); cx.fill();
  }
  let W = 0, H = 0;

  /* ---------- 各小遊戲的主題 ---------- */
  const THEMES = {
    // 西洋棋：大理石殿堂，透視棋盤地板與兩側石柱
    chess: { vars: [['#e9e4d8', '#2b2b33', '#c9a24a', '#1b1d2a'], ['#d7efe2', '#1f4a3a', '#d6b25a', '#0f2a22'], ['#f1d9dc', '#4a3340', '#e0b070', '#2a1b24'], ['#dfe9f5', '#22324d', '#9fc3ff', '#101a2c']], draw: function (v) {
      const [lt, dk, acc, sky] = v, hz = H * rr(0.5, 0.58);
      fill(lin(0, 0, 0, hz, [[0, sky], [1, dk]]));
      cx.globalAlpha = 0.18; cx.strokeStyle = lt; cx.lineWidth = 1.2;   // 大理石紋路
      for (let i = 0; i < 14; i++) { cx.beginPath(); let x = rr(0, W), y = rr(0, hz); cx.moveTo(x, y); for (let k = 0; k < 4; k++) { x += rr(-120, 120); y += rr(20, 70); cx.quadraticCurveTo(x + rr(-60, 60), y - rr(10, 40), x, y); } cx.stroke(); }
      cx.globalAlpha = 1;
      const n = 16, vx = W / 2 + rr(-W * 0.08, W * 0.08);   // 透視地板
      for (let r = 0; r < 10; r++) {
        const y0 = hz + (H - hz) * Math.pow(r / 10, 1.6), y1 = hz + (H - hz) * Math.pow((r + 1) / 10, 1.6);
        for (let c = -n; c < n; c++) {
          const sx = function (cc, yy) { return vx + (cc * 140) * ((yy - hz) / (H - hz) + 0.04); };
          cx.fillStyle = (r + c) % 2 ? lt : dk; cx.globalAlpha = 0.85;
          cx.beginPath(); cx.moveTo(sx(c, y0), y0); cx.lineTo(sx(c + 1, y0), y0); cx.lineTo(sx(c + 1, y1), y1); cx.lineTo(sx(c, y1), y1); cx.closePath(); cx.fill();
        }
      }
      cx.globalAlpha = 1;
      const cols = ri(2, 3);
      for (let side = 0; side < 2; side++) for (let i = 0; i < cols; i++) {   // 石柱
        const w = W * rr(0.045, 0.06) * (1 - i * 0.22), x = side ? W - W * (0.04 + i * 0.13) - w : W * (0.04 + i * 0.13), top = H * 0.02, bot = hz + (H - hz) * (0.15 - i * 0.04);
        cx.fillStyle = lin(x, 0, x + w, 0, [[0, dk], [0.35, lt], [0.7, lt], [1, dk]]); cx.globalAlpha = 0.9 - i * 0.2; cx.fillRect(x, top, w, bot - top);
        cx.fillStyle = acc; cx.fillRect(x - w * 0.15, bot - 12, w * 1.3, 12); cx.fillRect(x - w * 0.15, top, w * 1.3, 14);
      }
      cx.globalAlpha = 1;
      fill(rad(W / 2, hz * 0.4, 0, W * 0.6, [[0, 'rgba(255,240,200,.22)'], [1, 'rgba(0,0,0,0)']]));
      vignette(0.55);
    } },
    // 中國象棋：水墨山水，紅色印章
    xq: { vars: [['#e8dcc2', '#2a2622', '#b8322a'], ['#d9cfb8', '#1f2a2a', '#a83a2a'], ['#2b3240', '#d8d2c0', '#c9402f'], ['#e3d4c0', '#3a2e2a', '#c43a3a']], draw: function (v) {
      const [paper, ink, red] = v, night = paper === '#2b3240';
      fill(lin(0, 0, 0, H, [[0, paper], [1, night ? '#1a1f29' : '#cbbd9e']]));
      circle(W * rr(0.15, 0.85), H * rr(0.12, 0.3), Math.min(W, H) * rr(0.06, 0.1), night ? 'rgba(240,235,215,.85)' : red);
      for (let i = 0; i < 4; i++) {
        const a = 0.18 + i * 0.17;
        ridge(H * (0.45 + i * 0.13), H * rr(0.12, 0.22) * (1 - i * 0.15), night ? 'rgba(10,14,20,' + a + ')' : 'rgba(40,36,32,' + a + ')', 1);
        fill(lin(0, H * (0.48 + i * 0.13), 0, H * (0.62 + i * 0.13), [[0, 'rgba(0,0,0,0)'], [1, night ? 'rgba(43,50,64,.35)' : 'rgba(232,220,194,.45)']]));   // 霧
      }
      cx.strokeStyle = ink; cx.lineWidth = 1.6; cx.globalAlpha = 0.7;   // 飛鳥
      for (let i = 0, n = ri(3, 7), bx = rr(W * 0.2, W * 0.7), by = rr(H * 0.15, H * 0.35); i < n; i++) {
        const x = bx + rr(-90, 90), y = by + rr(-40, 40), s = rr(5, 10);
        cx.beginPath(); cx.moveTo(x - s, y - s * 0.4); cx.quadraticCurveTo(x - s * 0.4, y - s * 0.6, x, y); cx.quadraticCurveTo(x + s * 0.4, y - s * 0.6, x + s, y - s * 0.4); cx.stroke();
      }
      cx.globalAlpha = 0.9; const sx = pick([W * 0.06, W * 0.86]), sy = H * rr(0.08, 0.2), ss = Math.min(W, H) * 0.06;   // 印章
      cx.fillStyle = red; rrect(sx, sy, ss, ss, 4); cx.fill(); cx.fillStyle = paper; cx.fillRect(sx + ss * 0.2, sy + ss * 0.2, ss * 0.6, ss * 0.12); cx.fillRect(sx + ss * 0.44, sy + ss * 0.2, ss * 0.12, ss * 0.6); cx.fillRect(sx + ss * 0.2, sy + ss * 0.68, ss * 0.6, ss * 0.12);
      cx.globalAlpha = 1; grain(900, night ? 'rgba(255,255,255,.04)' : 'rgba(60,40,20,.06)'); vignette(0.4);
    } },
    // 五子棋：枯山水庭園，耙過的沙紋與石頭，季節落葉
    gomoku: { vars: [['#cfc4ad', '#d24a2a'], ['#c4c6c0', '#f3a6c0'], ['#d3c7a8', '#e8902a'], ['#bfc3c6', '#ffffff']], draw: function (v) {
      const [sand, leaf] = v;
      fill(sand);
      cx.strokeStyle = 'rgba(0,0,0,.09)'; cx.lineWidth = 2;
      for (let y = 8; y < H; y += 14) { cx.beginPath(); for (let x = 0; x <= W; x += 20) cx.lineTo(x, y + Math.sin(x * 0.01 + y * 0.05) * 3); cx.stroke(); }
      const stones = [];
      for (let i = 0, n = ri(2, 4); i < n; i++) stones.push({ x: rr(W * 0.1, W * 0.9), y: rr(H * 0.15, H * 0.9), r: rr(26, 60) });
      stones.forEach(function (s) {
        cx.fillStyle = sand; cx.beginPath(); cx.arc(s.x, s.y, s.r * 3.4, 0, Math.PI * 2); cx.fill();   // 清掉直線紋
        cx.strokeStyle = 'rgba(0,0,0,.11)';
        for (let k = 1; k <= 7; k++) { cx.beginPath(); cx.ellipse(s.x, s.y, s.r * (1 + k * 0.33), s.r * (0.75 + k * 0.3), 0, 0, Math.PI * 2); cx.stroke(); }
        cx.fillStyle = 'rgba(0,0,0,.25)'; cx.beginPath(); cx.ellipse(s.x + 6, s.y + 8, s.r, s.r * 0.72, 0, 0, Math.PI * 2); cx.fill();
        cx.fillStyle = rad(s.x - s.r * 0.3, s.y - s.r * 0.3, 2, s.r * 1.2, [[0, '#8a8a86'], [1, '#35352f']]); cx.beginPath(); cx.ellipse(s.x, s.y, s.r, s.r * 0.72, rr(-0.4, 0.4), 0, Math.PI * 2); cx.fill();
        cx.fillStyle = 'rgba(80,120,60,.55)'; for (let m = 0; m < 6; m++) circle(s.x + rr(-s.r, s.r) * 0.9, s.y + s.r * 0.55 + rr(-4, 4), rr(4, 9), 'rgba(80,120,60,.5)');
      });
      for (let i = 0; i < 40; i++) {   // 落葉／花瓣
        const x = rr(0, W), y = rr(0, H), s = rr(4, 9);
        cx.save(); cx.translate(x, y); cx.rotate(rr(0, 6.3)); cx.globalAlpha = rr(0.5, 0.9); cx.fillStyle = leaf;
        cx.beginPath(); cx.ellipse(0, 0, s, s * 0.55, 0, 0, Math.PI * 2); cx.fill(); cx.restore();
      }
      cx.globalAlpha = 1; grain(1400, 'rgba(0,0,0,.05)'); vignette(0.45);
    } },
    // 四子連珠：霓虹街機，合成波地平線與發光圓片
    c4: { vars: [['#ff3fa4', '#2ad8ff', '#1a0630'], ['#ffd23f', '#ff4f4f', '#20061a'], ['#7cff6b', '#3fa4ff', '#04131f'], ['#ff7b2a', '#b04cff', '#12051f']], draw: function (v) {
      const [a, b, bg] = v, hz = H * 0.6;
      fill(lin(0, 0, 0, H, [[0, bg], [0.6, '#000'], [1, bg]]));
      const sr = Math.min(W, H) * 0.22, sx = W / 2 + rr(-W * 0.2, W * 0.2);
      cx.fillStyle = lin(0, hz - sr, 0, hz, [[0, a], [1, b]]); cx.beginPath(); cx.arc(sx, hz, sr, Math.PI, 0); cx.fill();
      cx.fillStyle = bg; for (let i = 0; i < 6; i++) cx.fillRect(sx - sr, hz - sr * 0.08 - i * sr * 0.14, sr * 2, 2 + i * 1.6);
      cx.strokeStyle = b; cx.lineWidth = 1.5; cx.shadowColor = b; cx.shadowBlur = 10;
      for (let i = 0; i <= 12; i++) { const y = hz + (H - hz) * Math.pow(i / 12, 2); cx.beginPath(); cx.moveTo(0, y); cx.lineTo(W, y); cx.stroke(); }
      for (let i = -14; i <= 14; i++) { cx.beginPath(); cx.moveTo(W / 2 + i * 12, hz); cx.lineTo(W / 2 + i * 160, H); cx.stroke(); }
      cx.shadowBlur = 0;
      for (let i = 0; i < 14; i++) { const x = rr(0, W), y = rr(0, hz * 0.95), r = rr(10, 30), c = R() < 0.5 ? a : b; cx.globalAlpha = rr(0.25, 0.6); circle(x, y, r * 1.8, rad(x, y, 0, r * 1.8, [[0, c], [1, 'rgba(0,0,0,0)']])); circle(x, y, r * 0.6, c); }
      cx.globalAlpha = 1; vignette(0.5);
    } },
    // 飛行棋：藍天航線，雲與飛機尾跡
    flight: { vars: [['#7ec8ff', '#d8f0ff', 'day'], ['#ff9a6a', '#ffd8a0', 'dusk'], ['#0d1b3a', '#29407a', 'night'], ['#9fd8f0', '#fff0d0', 'morning']], draw: function (v) {
      const [top, bot, tod] = v;
      fill(lin(0, 0, 0, H, [[0, top], [1, bot]]));
      if (tod === 'night') { for (let i = 0; i < 260; i++) circle(rr(0, W), rr(0, H), rr(0.4, 1.6), 'rgba(255,255,255,' + rr(0.3, 0.9) + ')'); circle(W * rr(0.1, 0.9), H * 0.18, 34, 'rgba(250,245,220,.9)'); }
      else circle(W * rr(0.1, 0.9), H * rr(0.12, 0.25), 60, 'rgba(255,250,220,.75)');
      for (let i = 0, n = ri(4, 7); i < n; i++) {   // 尾跡
        const y = rr(H * 0.05, H * 0.7), x0 = rr(-W * 0.2, W * 0.5), len = rr(W * 0.3, W * 0.8), ang = rr(-0.25, 0.1);
        cx.strokeStyle = tod === 'night' ? 'rgba(200,220,255,.22)' : 'rgba(255,255,255,.6)'; cx.lineWidth = rr(2, 5); cx.lineCap = 'round';
        cx.beginPath(); cx.moveTo(x0, y); cx.lineTo(x0 + len * Math.cos(ang), y + len * Math.sin(ang)); cx.stroke();
        cx.fillStyle = tod === 'night' ? '#cfe' : '#334'; cx.save(); cx.translate(x0 + len * Math.cos(ang), y + len * Math.sin(ang)); cx.rotate(ang);
        cx.beginPath(); cx.moveTo(10, 0); cx.lineTo(-6, -2); cx.lineTo(-6, 2); cx.closePath(); cx.fill(); cx.fillRect(-2, -7, 3, 14); cx.restore();
      }
      const cc = tod === 'night' ? 'rgba(60,80,130,.6)' : tod === 'dusk' ? 'rgba(255,220,200,.85)' : 'rgba(255,255,255,.9)';
      for (let i = 0, n = ri(6, 10); i < n; i++) { const x = rr(0, W), y = rr(H * 0.35, H), s = rr(30, 70); for (let k = 0; k < 6; k++) circle(x + rr(-s * 1.6, s * 1.6), y + rr(-s * 0.3, s * 0.3), s * rr(0.5, 1), cc); }
      vignette(0.3);
    } },
    // 德國麻將：咖啡桌木紋，散落的數字牌與杯印
    rummi: { vars: [['#6b4426', '#8a5a34'], ['#4a3424', '#6e4e36'], ['#8a6a48', '#a88560'], ['#3a2a22', '#5a4030']], draw: function (v) {
      const [d, l] = v, pw = rr(90, 150);
      for (let x = 0; x < W; x += pw) {
        fill(d); cx.fillStyle = lin(x, 0, x + pw, 0, [[0, d], [0.5, l], [1, d]]); cx.fillRect(x, 0, pw - 2, H);
        cx.strokeStyle = 'rgba(0,0,0,.12)'; cx.lineWidth = 1; for (let k = 0; k < 8; k++) { cx.beginPath(); const ox = x + rr(5, pw - 5); cx.moveTo(ox, 0); for (let y = 0; y <= H; y += 40) cx.lineTo(ox + Math.sin(y * 0.01 + k) * 6, y); cx.stroke(); }
      }
      for (let x = pw; x < W; x += pw) { cx.fillStyle = 'rgba(0,0,0,.35)'; cx.fillRect(x - 2, 0, 2, H); }
      for (let i = 0; i < 3; i++) { const x = rr(0, W), y = rr(0, H), r = rr(40, 60); cx.strokeStyle = 'rgba(60,30,10,.35)'; cx.lineWidth = rr(3, 6); cx.beginPath(); cx.arc(x, y, r, rr(0, 1), rr(4, 6.2)); cx.stroke(); }
      const cols = ['#d33', '#2a5bd8', '#111', '#e08a00'];
      for (let i = 0; i < 18; i++) {
        const x = rr(0, W), y = rr(0, H), w = 34, h = 46;
        cx.save(); cx.translate(x, y); cx.rotate(rr(-0.6, 0.6)); cx.globalAlpha = rr(0.35, 0.6);
        cx.fillStyle = 'rgba(0,0,0,.4)'; rrect(-w / 2 + 3, -h / 2 + 4, w, h, 5); cx.fill();
        cx.fillStyle = '#f2ead8'; rrect(-w / 2, -h / 2, w, h, 5); cx.fill();
        cx.fillStyle = pick(cols); cx.font = 'bold 22px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(String(ri(1, 13)), 0, -2); cx.restore();
      }
      cx.globalAlpha = 1; fill(rad(W / 2, H * 0.3, 0, W * 0.7, [[0, 'rgba(255,220,160,.18)'], [1, 'rgba(0,0,0,0)']])); vignette(0.55);
    } },
    // 麻將：麻將館，絨布桌面與燈籠光斑
    mj: { vars: [['#0f5a3a', '#073020'], ['#0f4f5a', '#06262c'], ['#5a1420', '#2a070e'], ['#2a4a1a', '#14240c']], draw: function (v) {
      const [felt, edge] = v;
      fill(rad(W / 2, H * 0.6, 0, Math.max(W, H) * 0.8, [[0, felt], [1, edge]]));
      cx.globalAlpha = 0.07; cx.fillStyle = '#fff';
      for (let y = 0; y < H; y += 3) cx.fillRect(0, y, W, 1);
      cx.globalAlpha = 1;
      for (let i = 0, n = ri(5, 8); i < n; i++) {   // 燈籠
        const x = W * (i + 0.5) / n + rr(-20, 20), y = rr(H * 0.04, H * 0.14), r = rr(18, 28), c = pick(['#e0312a', '#f0a020', '#e0312a']);
        cx.strokeStyle = 'rgba(0,0,0,.5)'; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x, y - r); cx.stroke();
        cx.globalAlpha = 0.35; circle(x, y, r * 3.2, rad(x, y, 0, r * 3.2, [[0, c], [1, 'rgba(0,0,0,0)']])); cx.globalAlpha = 1;
        cx.globalAlpha = 0.95; cx.fillStyle = rad(x - r * 0.3, y - r * 0.3, 2, r * 1.2, [[0, '#ffd080'], [1, c]]); cx.beginPath(); cx.ellipse(x, y, r * 0.85, r, 0, 0, Math.PI * 2); cx.fill();
        cx.fillStyle = '#f0c040'; cx.fillRect(x - r * 0.4, y - r - 4, r * 0.8, 5); cx.fillRect(x - r * 0.4, y + r - 1, r * 0.8, 5); cx.globalAlpha = 1;
      }
      for (let i = 0; i < 14; i++) {   // 牌背剪影
        const x = rr(0, W), y = rr(H * 0.3, H), w = 30, h = 40;
        cx.save(); cx.translate(x, y); cx.rotate(rr(-0.8, 0.8)); cx.globalAlpha = 0.22; cx.fillStyle = '#e8e0c8'; rrect(-w / 2, -h / 2, w, h, 4); cx.fill(); cx.fillStyle = pick(['#2a8a4a', '#2a5a9a']); rrect(-w / 2, -h / 2 + h * 0.62, w, h * 0.38, 4); cx.fill(); cx.restore();
      }
      cx.globalAlpha = 1; fill(lin(0, 0, 0, H, [[0, 'rgba(40,20,0,.25)'], [0.3, 'rgba(0,0,0,0)']])); vignette(0.6);
    } },
    // 21 點：賭場桌，聚光燈、金色桌緣與籌碼
    bj: { vars: [['#0e6b45', '#04261a'], ['#173f7a', '#07152b'], ['#6b1428', '#24050d'], ['#4a1f6b', '#150722']], draw: function (v) {
      const [felt, edge] = v;
      fill(rad(W / 2, -H * 0.1, 0, Math.max(W, H) * 1.05, [[0, felt], [0.75, edge], [1, '#000']]));
      fill(rad(W / 2, H * 0.1, 0, W * 0.5, [[0, 'rgba(255,240,200,.28)'], [1, 'rgba(0,0,0,0)']]));
      cx.strokeStyle = 'rgba(230,190,90,.55)'; cx.lineWidth = 3;
      for (let k = 0; k < 2; k++) { cx.beginPath(); cx.ellipse(W / 2, -H * 0.35, W * (0.55 + k * 0.03), H * (1.05 + k * 0.03), 0, 0, Math.PI); cx.stroke(); }
      const chipCols = pick([['#d33', '#222', '#fff'], ['#2a7ad8', '#e0b030', '#fff'], ['#2aa860', '#7a2ad8', '#fff']]);
      for (let i = 0; i < 16; i++) {
        const x = rr(0, W), y = rr(H * 0.45, H), r = rr(16, 26), c = pick(chipCols.slice(0, 2));
        for (let s = 0, n = ri(1, 4); s < n; s++) {
          const yy = y - s * 6; circle(x + 2, yy + 4, r, 'rgba(0,0,0,.35)'); circle(x, yy, r, c);
          cx.strokeStyle = chipCols[2]; cx.lineWidth = 4; cx.setLineDash([5, 7]); cx.beginPath(); cx.arc(x, yy, r - 3, 0, Math.PI * 2); cx.stroke(); cx.setLineDash([]);
          circle(x, yy, r * 0.5, 'rgba(255,255,255,.15)');
        }
      }
      for (let i = 0; i < 5; i++) { const x = rr(0, W), y = rr(H * 0.2, H); cx.save(); cx.translate(x, y); cx.rotate(rr(-0.7, 0.7)); cx.globalAlpha = 0.18; cx.strokeStyle = '#fff'; cx.lineWidth = 2; rrect(-30, -42, 60, 84, 6); cx.stroke(); cx.restore(); }
      cx.globalAlpha = 1; grain(1200, 'rgba(255,255,255,.035)'); vignette(0.55);
    } },
    // 轉珠：寶石洞窟，發光水晶
    orb: { vars: [[200, 280], [300, 20], [150, 190], [30, 50]], draw: function (v) {
      const [h1, h2] = v;
      fill(lin(0, 0, 0, H, [[0, 'hsl(' + h1 + ',45%,10%)'], [1, 'hsl(' + h2 + ',50%,6%)']]));
      bokeh(60, ['hsla(' + h1 + ',90%,70%,.5)', 'hsla(' + h2 + ',90%,70%,.5)', 'rgba(255,255,255,.4)'], 2, 14, 0.8);
      const cluster = function (bx, by, up) {
        for (let i = 0, n = ri(5, 9); i < n; i++) {
          const x = bx + rr(-90, 90), w = rr(14, 34), h = rr(60, 180) * (up ? 1 : -1), hue = pick([h1, h2]), tilt = rr(-0.35, 0.35);
          cx.save(); cx.translate(x, by); cx.rotate(tilt); cx.globalAlpha = rr(0.55, 0.85);
          cx.shadowColor = 'hsl(' + hue + ',90%,60%)'; cx.shadowBlur = 24;
          cx.fillStyle = lin(-w, 0, w, 0, [[0, 'hsl(' + hue + ',70%,35%)'], [0.5, 'hsl(' + hue + ',90%,72%)'], [1, 'hsl(' + hue + ',70%,30%)']]);
          cx.beginPath(); cx.moveTo(-w / 2, 0); cx.lineTo(-w / 2, -h * 0.75); cx.lineTo(0, -h); cx.lineTo(w / 2, -h * 0.75); cx.lineTo(w / 2, 0); cx.closePath(); cx.fill(); cx.restore();
        }
      };
      for (let i = 0, n = ri(2, 4); i < n; i++) cluster(rr(0, W), H + 10, true);
      for (let i = 0, n = ri(1, 3); i < n; i++) cluster(rr(0, W), -10, false);
      cx.globalAlpha = 1; cx.shadowBlur = 0; vignette(0.6);
    } },
    // 2048：糖果色方塊漂浮
    g2048: { vars: [['#ffe9c7', '#ffc9a8'], ['#d9f2ff', '#c7d4ff'], ['#e8ffd9', '#c9f0e0'], ['#ffd9ec', '#e8d0ff']], draw: function (v) {
      const [a, b] = v;
      fill(lin(0, 0, W, H, [[0, a], [1, b]]));
      const tiles = ['#fff3d1', '#ffe0a3', '#ffc27a', '#ff9f5a', '#ff7a6b', '#ff5a4a', '#ffd84a'], nums = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048];
      for (let i = 0; i < 26; i++) {
        const s = rr(30, 120), x = rr(-s, W), y = rr(-s, H), k = ri(0, tiles.length - 1);
        cx.save(); cx.translate(x, y); cx.rotate(rr(-0.5, 0.5)); cx.globalAlpha = rr(0.25, 0.6);
        cx.fillStyle = 'rgba(0,0,0,.12)'; rrect(4, 6, s, s, s * 0.14); cx.fill();
        cx.fillStyle = tiles[k]; rrect(0, 0, s, s, s * 0.14); cx.fill();
        cx.fillStyle = k > 1 ? '#fff' : '#7a5a3a'; cx.font = 'bold ' + Math.round(s * 0.34) + 'px sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(String(pick(nums)), s / 2, s / 2); cx.restore();
      }
      cx.globalAlpha = 1; fill('rgba(30,20,40,.28)'); vignette(0.35);
    } },
    // 康樂球：木頭地板與斜射的光
    kangle: { vars: [['#7a4a22', '#a8703a'], ['#5a3a1e', '#7e5430'], ['#8e6a40', '#b89060'], ['#4a2a18', '#6e4428']], draw: function (v) {
      const [d, l] = v, ph = rr(40, 70);
      for (let y = 0, row = 0; y < H; y += ph, row++) {
        let x = -rr(0, 200);
        while (x < W) { const w = rr(160, 340); cx.fillStyle = lin(0, y, 0, y + ph, [[0, l], [1, d]]); cx.globalAlpha = rr(0.85, 1); cx.fillRect(x, y, w - 3, ph - 3); x += w; }
      }
      cx.globalAlpha = 1;
      cx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) { const x = rr(0, W); cx.fillStyle = 'rgba(255,220,160,.06)'; cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x + 120, 0); cx.lineTo(x + 520, H); cx.lineTo(x + 300, H); cx.closePath(); cx.fill(); }
      cx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 12; i++) { const x = rr(0, W), y = rr(0, H), r = rr(14, 22), c = pick(['#f4ecd8', '#222', '#c8302a']); circle(x + 2, y + 3, r, 'rgba(0,0,0,.35)'); circle(x, y, r, c); cx.strokeStyle = 'rgba(0,0,0,.25)'; cx.lineWidth = 2; cx.beginPath(); cx.arc(x, y, r * 0.6, 0, Math.PI * 2); cx.stroke(); }
      vignette(0.6);
    } },
    // 打地鼠：晴天草地（天空、起伏的山丘、小花、木柵欄）
    whack: { vars: [['#8fd3ff', '#d9f2ff', '#6cbf4a', '#4a9a35'], ['#ffb98a', '#ffe7c4', '#7fb84a', '#5a8a30'], ['#a7c8ff', '#e8f0ff', '#5fb070', '#3a8a50'], ['#c9b8ff', '#f4e8ff', '#79c25a', '#4f8f3a']], draw: function (v) {
      const [s1, s2, g1, g2] = v;
      fill(lin(0, 0, 0, H, [[0, s1], [0.55, s2], [1, s2]]));
      circle(W * rr(0.7, 0.9), H * 0.12, Math.min(W, H) * 0.07, 'rgba(255,250,220,.9)');
      for (let i = 0; i < 4; i++) {   // 雲：幾個圓合成一個形狀再一次填色，重疊處不會有接縫
        const x = rr(0, W), y = rr(H * 0.02, H * 0.1), r = rr(12, 20); cx.fillStyle = 'rgba(255,255,255,.85)'; cx.beginPath();
        [[0, 0, 1], [0.9, -0.4, 1.2], [1.9, 0, 0.95], [0.95, 0.25, 1]].forEach(function (c) { cx.moveTo(x + c[0] * r + c[2] * r, y + c[1] * r); cx.arc(x + c[0] * r, y + c[1] * r, c[2] * r, 0, Math.PI * 2); }); cx.fill();
      }
      ridge(H * 0.15, H * 0.03, g1, 1); ridge(H * 0.19, H * 0.02, g2, 1);   // 地平線放高，地洞才會在草地上而不是浮在天空
      for (let i = 0; i < 7; i++) { const y0 = H * (0.2 + 0.8 * (i / 7) * (i / 7)), y1 = H * (0.2 + 0.8 * ((i + 1) / 7) * ((i + 1) / 7)); if (i % 2) { cx.fillStyle = 'rgba(255,255,200,.07)'; cx.fillRect(0, y0, W, y1 - y0); } }   // 割草的深淺條紋
      fill(lin(0, H * 0.3, 0, H, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(20,60,10,.35)']]));
      for (let i = 0; i < 260; i++) { const x = rr(0, W), y = rr(H * 0.2, H); cx.strokeStyle = pick(['#3f8a2a', '#5aa83a', '#7cc85a']); cx.lineWidth = 2; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + rr(-4, 4), y - rr(6, 14)); cx.stroke(); }
      for (let i = 0; i < 46; i++) { const x = rr(0, W), y = rr(H * 0.24, H), c = pick(['#fff', '#ffd84a', '#ff8ab8', '#b78cff']); [0, 1, 2, 3, 4].forEach(function (k) { const a = k / 5 * Math.PI * 2; circle(x + Math.cos(a) * 3, y + Math.sin(a) * 3, 2.4, c); }); circle(x, y, 1.8, '#ffcf3a'); }
      cx.fillStyle = '#a8763f'; const fy = H * 0.185; for (let x = rr(-20, 0); x < W; x += 34) cx.fillRect(x, fy - 26, 8, 30); cx.fillRect(0, fy - 20, W, 5); cx.fillRect(0, fy - 8, W, 5);
      vignette(0.25);
    } },
    // 彈珠台：夜晚街燈與霓虹招牌
    pachi: { vars: [['#ff3fa4', '#2ad8ff', '#0a0a1f'], ['#ffd23f', '#ff5a3f', '#120a14'], ['#3fff9a', '#b04cff', '#070f14'], ['#ff8a3f', '#3fa4ff', '#0d0a12']], draw: function (v) {
      const [a, b, bg] = v;
      fill(lin(0, 0, 0, H, [[0, bg], [1, '#000']]));
      bokeh(40, [a, b, '#fff'], 8, 40, 0.35);
      let x = 0;
      while (x < W) {   // 大樓剪影與窗戶
        const w = rr(60, 140), h = rr(H * 0.25, H * 0.7);
        cx.fillStyle = '#05050a'; cx.fillRect(x, H - h, w - 4, h);
        for (let wy = H - h + 12; wy < H - 10; wy += 16) for (let wx = x + 8; wx < x + w - 14; wx += 14) if (R() < 0.35) { cx.fillStyle = R() < 0.8 ? 'rgba(255,220,140,.7)' : (R() < 0.5 ? a : b); cx.fillRect(wx, wy, 6, 8); }
        if (R() < 0.35) { const sw = w * 0.7, sh = 22, sx = x + w * 0.15, sy = H - h - 34, c = pick([a, b]); cx.strokeStyle = c; cx.lineWidth = 3; cx.shadowColor = c; cx.shadowBlur = 16; rrect(sx, sy, sw, sh, 6); cx.stroke(); cx.shadowBlur = 0; }
        x += w;
      }
      vignette(0.5);
    } },
    // 跳關：像素山丘與雲
    plat: { vars: [['#6ec6ff', '#5aa83a', '#3a7a2a'], ['#ff9a6a', '#8a5a7a', '#5a3a5a'], ['#1a2a5a', '#2a5a4a', '#1a3a2a'], ['#bfe8ff', '#e8e8f0', '#a0a8c0']], draw: function (v) {
      const [sky, hill, hill2] = v, p = 8;
      fill(sky);
      const step = function (baseY, amp, col) {
        const f = rr(0.004, 0.008), ph = rr(0, 6); cx.fillStyle = col;
        for (let x = 0; x < W; x += p) { const y = Math.round((baseY - amp * Math.sin(x * f + ph)) / p) * p; cx.fillRect(x, y, p, H - y); }
      };
      for (let i = 0, n = ri(5, 9); i < n; i++) {
        const cx0 = Math.round(rr(0, W) / p) * p, cy0 = Math.round(rr(H * 0.05, H * 0.4) / p) * p, s = ri(3, 6);
        cx.fillStyle = sky === '#1a2a5a' ? 'rgba(200,210,255,.35)' : 'rgba(255,255,255,.9)';
        for (let k = 0; k < s; k++) cx.fillRect(cx0 + k * p * 2, cy0 - (k % 2) * p, p * 4, p * 2);
      }
      step(H * 0.62, H * 0.12, hill); step(H * 0.78, H * 0.08, hill2);
      for (let i = 0; i < 10; i++) { const x = Math.round(rr(0, W) / p) * p, y = Math.round(rr(H * 0.85, H * 0.95) / p) * p; cx.fillStyle = '#e8b84a'; cx.fillRect(x, y, p * 2, p * 2); cx.fillStyle = '#7a5a1a'; cx.fillRect(x + p / 2, y + p / 2, p, p); }
      vignette(0.3);
    } },
    // 彈珠：星空星雲與行星
    marble: { vars: [[260, 320], [190, 230], [10, 40], [120, 170]], draw: function (v) {
      const [h1, h2] = v;
      fill('#03030a');
      for (let i = 0; i < 5; i++) { const x = rr(0, W), y = rr(0, H), r = rr(W * 0.2, W * 0.5), h = pick([h1, h2]); cx.globalCompositeOperation = 'lighter'; fill(rad(x, y, 0, r, [[0, 'hsla(' + h + ',80%,45%,.35)'], [1, 'rgba(0,0,0,0)']])); }
      cx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 380; i++) circle(rr(0, W), rr(0, H), rr(0.3, 1.5), 'rgba(255,255,255,' + rr(0.3, 1) + ')');
      const px = rr(W * 0.1, W * 0.9), py = rr(H * 0.15, H * 0.8), pr = Math.min(W, H) * rr(0.08, 0.15), ph = pick([h1, h2]);
      circle(px, py, pr, rad(px - pr * 0.4, py - pr * 0.4, pr * 0.1, pr * 1.2, [[0, 'hsl(' + ph + ',60%,65%)'], [1, 'hsl(' + ph + ',60%,12%)']]));
      if (R() < 0.6) { cx.strokeStyle = 'hsla(' + ph + ',60%,80%,.6)'; cx.lineWidth = 3; cx.beginPath(); cx.ellipse(px, py, pr * 1.8, pr * 0.45, rr(-0.4, 0.4), 0, Math.PI * 2); cx.stroke(); }
      vignette(0.4);
    } },
    // 怪物卡牌：石牆競技場與火把
    card: { vars: [['#3a3430', '#ff9a3a'], ['#2a3038', '#5ac8ff'], ['#3a2a3a', '#d070ff'], ['#2e3a2a', '#9aff6a']], draw: function (v) {
      const [stone, fire] = v, bh = rr(34, 48);
      fill(stone);
      for (let y = 0, r = 0; y < H; y += bh, r++) for (let x = (r % 2) * -bh; x < W; x += bh * 2.2) {
        cx.fillStyle = 'rgba(0,0,0,' + rr(0.05, 0.3) + ')'; cx.fillRect(x + 2, y + 2, bh * 2.2 - 4, bh - 4);
        cx.fillStyle = 'rgba(255,255,255,.04)'; cx.fillRect(x + 2, y + 2, bh * 2.2 - 4, 3);
      }
      for (let i = 0, n = ri(2, 4); i < n; i++) {
        const x = W * (i + 0.5) / n, y = H * rr(0.2, 0.32);
        cx.globalCompositeOperation = 'lighter'; cx.globalAlpha = 0.3; fill(rad(x, y, 0, H * 0.35, [[0, fire], [1, 'rgba(0,0,0,0)']])); cx.globalAlpha = 1;
        cx.globalCompositeOperation = 'source-over';
        cx.fillStyle = '#2a1a10'; cx.fillRect(x - 5, y, 10, 50);
        cx.fillStyle = fire; cx.shadowColor = fire; cx.shadowBlur = 30; cx.beginPath(); cx.moveTo(x - 10, y); cx.quadraticCurveTo(x, y - 46, x + 10, y); cx.closePath(); cx.fill(); cx.shadowBlur = 0;
      }
      fill(lin(0, H * 0.75, 0, H, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.6)']])); vignette(0.6);
    } }
  };

  function paint() {
    const T = THEMES[cur]; if (!T || !ensure()) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    R = mulberry(seed);
    // 每局換一個配色，而且不跟上一局一樣
    let vi = Math.floor(R() * T.vars.length);
    if (T.vars.length > 1 && vi === lastVar[cur + ':v']) vi = (vi + 1) % T.vars.length;
    lastVar[cur + ':v'] = vi;
    cx.save();
    try { T.draw(T.vars[vi]); } catch (e) { fill('#222'); }
    cx.restore(); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over'; cx.shadowBlur = 0;
  }

  /* ---------- 休閒大廳：會動的「遊戲樂園」背景 ---------- */
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const LOBBY_PAL = [['#1a0b3a', '#0b2a4a', [280, 190]], ['#2a0b22', '#0b1a3a', [330, 210]], ['#0b2a22', '#1a1240', [160, 260]], ['#2a1a0b', '#0b2232', [30, 195]]];
  let lob = null, lobRaf = 0, lobLast = 0, lobPal = -1;
  // 漂浮物件先畫成小圖，動畫時只要貼圖，很省效能
  function sprite(kind, s) {
    const c = document.createElement('canvas'); c.width = c.height = Math.ceil(s * 1.6); const g = c.getContext('2d'), m = c.width / 2;
    g.translate(m, m); g.lineWidth = Math.max(2, s * 0.06); g.strokeStyle = '#111';
    const rr_ = function (x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    if (kind === 'card') { rr_(-s * 0.36, -s * 0.5, s * 0.72, s, s * 0.08); g.fillStyle = '#f7f1e3'; g.fill(); g.stroke(); g.fillStyle = Math.random() < 0.5 ? '#d8342c' : '#111'; g.font = 'bold ' + Math.round(s * 0.5) + 'px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(['♠', '♥', '♦', '♣'][Math.floor(Math.random() * 4)], 0, 2); }
    else if (kind === 'die') { rr_(-s * 0.4, -s * 0.4, s * 0.8, s * 0.8, s * 0.14); g.fillStyle = '#f2c94c'; g.fill(); g.stroke(); g.fillStyle = '#111'; [[-1, -1], [1, 1], [0, 0], [1, -1], [-1, 1]].slice(0, 1 + Math.floor(Math.random() * 5)).forEach(function (p) { g.beginPath(); g.arc(p[0] * s * 0.2, p[1] * s * 0.2, s * 0.07, 0, 7); g.fill(); }); }
    else if (kind === 'tile') { rr_(-s * 0.32, -s * 0.44, s * 0.64, s * 0.88, s * 0.08); g.fillStyle = '#f4ecd8'; g.fill(); g.stroke(); g.fillStyle = '#2a8a4a'; g.fillRect(-s * 0.32, s * 0.22, s * 0.64, s * 0.22); g.fillStyle = '#c8302a'; g.font = 'bold ' + Math.round(s * 0.36) + 'px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(['中', '發', '萬', '東'][Math.floor(Math.random() * 4)], 0, -s * 0.08); }
    else if (kind === 'chip') { const col = ['#d8342c', '#2a7ad8', '#2aa860', '#7a2ad8'][Math.floor(Math.random() * 4)]; g.beginPath(); g.arc(0, 0, s * 0.42, 0, 7); g.fillStyle = col; g.fill(); g.stroke(); g.setLineDash([s * 0.12, s * 0.14]); g.strokeStyle = '#fff'; g.lineWidth = s * 0.1; g.beginPath(); g.arc(0, 0, s * 0.32, 0, 7); g.stroke(); }
    else if (kind === 'orb') { const h = Math.floor(Math.random() * 360), gr = g.createRadialGradient(-s * 0.12, -s * 0.14, s * 0.04, 0, 0, s * 0.42); gr.addColorStop(0, 'hsl(' + h + ',90%,85%)'); gr.addColorStop(1, 'hsl(' + h + ',70%,40%)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, s * 0.4, 0, 7); g.fill(); }
    else if (kind === 'n2048') { const v = [2, 4, 8, 16, 32, 64, 128, 2048][Math.floor(Math.random() * 8)]; rr_(-s * 0.4, -s * 0.4, s * 0.8, s * 0.8, s * 0.12); g.fillStyle = v < 8 ? '#ffe0a3' : v < 128 ? '#ff7a6b' : '#ffd84a'; g.fill(); g.stroke(); g.fillStyle = v < 8 || v >= 128 ? '#1d2b4a' : '#fff'; g.font = 'bold ' + Math.round(s * (v > 99 ? 0.26 : 0.38)) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(v), 0, 1); }
    else if (kind === 'pawn') { g.fillStyle = Math.random() < 0.5 ? '#f7f1e3' : '#222'; g.beginPath(); g.arc(0, -s * 0.22, s * 0.14, 0, 7); g.moveTo(-s * 0.1, -s * 0.1); g.lineTo(-s * 0.22, s * 0.3); g.lineTo(s * 0.22, s * 0.3); g.lineTo(s * 0.1, -s * 0.1); g.closePath(); g.fill(); g.stroke(); g.fillRect(-s * 0.3, s * 0.3, s * 0.6, s * 0.12); g.strokeRect(-s * 0.3, s * 0.3, s * 0.6, s * 0.12); }
    else { g.fillStyle = '#ffe066'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.18 : s * 0.42, a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke(); }
    return c;
  }
  function lobbyInit() {
    lobPal = (lobPal + 1 + Math.floor(Math.random() * (LOBBY_PAL.length - 1))) % LOBBY_PAL.length;
    if (lob) { lob.pal = LOBBY_PAL[lobPal]; return; }   // 漂浮物件的小圖畫過一次就留著，再進來只換底色
    const kinds = ['card', 'die', 'tile', 'chip', 'orb', 'n2048', 'pawn', 'star'], items = [], n = Math.round(Math.min(34, 14 + (window.innerWidth * window.innerHeight) / 40000));
    for (let i = 0; i < n; i++) {
      const z = Math.random(), s = 26 + z * 46;
      items.push({ img: sprite(kinds[i % kinds.length], s), x: Math.random(), y: Math.random(), z: z, vy: 0.012 + z * 0.03, sway: 10 + Math.random() * 30, ph: Math.random() * 6.3, rot: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.6 });
    }
    const stars = []; for (let i = 0; i < 70; i++) stars.push({ x: Math.random(), y: Math.random(), r: 0.5 + Math.random() * 1.4, ph: Math.random() * 6.3, sp: 1 + Math.random() * 2 });
    lob = { pal: LOBBY_PAL[lobPal], items: items, stars: stars, t: Math.random() * 100 };
  }
  function lobbyKick() { if (lobRaf) cancelAnimationFrame(lobRaf); lobRaf = 0; lobLast = 0; lobbyFrame(0); }
  function lobbyFrame(ts) {
    lobRaf = 0;
    if (!lob || !cv || cv.classList.contains('hide') || cur !== 'lobby') return;
    const liteOn = (function () { try { return localStorage.getItem('rr_lite') === '1'; } catch (e) { return false; } })();
    if (!document.hidden && !reduce && !liteOn) lobRaf = requestAnimationFrame(lobbyFrame);
    if (ts && ts - lobLast < 33) return;   // 最多 30 幀，省電
    const dt = lobLast && ts ? Math.min(0.1, (ts - lobLast) / 1000) : 0.016; lobLast = ts || 0;
    lob.t += dt;
    const dpr = Math.min(1.25, window.devicePixelRatio || 1);
    if (W !== window.innerWidth || H !== window.innerHeight || cv.width !== Math.round(window.innerWidth * dpr)) { W = window.innerWidth; H = window.innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const P = lob.pal, t = lob.t;
    cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1;
    cx.fillStyle = lin(0, 0, W * (0.5 + 0.5 * Math.sin(t * 0.05)), H, [[0, P[0]], [1, P[1]]]); cx.fillRect(0, 0, W, H);
    cx.globalCompositeOperation = 'lighter';   // 極光：幾團柔光沿著不同軌跡慢慢飄
    for (let k = 0; k < 3; k++) {
      const x = W * (0.5 + 0.38 * Math.sin(t * (0.07 + k * 0.03) + k * 2)), y = H * (0.45 + 0.3 * Math.cos(t * (0.05 + k * 0.02) + k)), r = Math.max(W, H) * (0.35 + k * 0.08), h = P[2][k % 2] + Math.sin(t * 0.1 + k) * 25;
      cx.fillStyle = rad(x, y, 0, r, [[0, 'hsla(' + h + ',85%,55%,.22)'], [1, 'rgba(0,0,0,0)']]); cx.fillRect(0, 0, W, H);
    }
    lob.stars.forEach(function (s) { cx.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(t * s.sp + s.ph)); circle(s.x * W, s.y * H, s.r, '#fff'); });
    cx.globalCompositeOperation = 'source-over';
    lob.items.forEach(function (it) {   // 漂浮的牌、骰子、麻將、籌碼…：遠的小又淡、近的大又清楚
      it.y -= it.vy * dt; if (it.y < -0.12) { it.y = 1.12; it.x = Math.random(); }
      it.rot += it.vr * dt;
      const x = it.x * W + Math.sin(t * 0.6 + it.ph) * it.sway, y = it.y * H, w = it.img.width;
      cx.globalAlpha = 0.28 + it.z * 0.55; cx.save(); cx.translate(x, y); cx.rotate(it.rot); cx.drawImage(it.img, -w / 2, -w / 2); cx.restore();
    });
    cx.globalAlpha = 1; vignette(0.45);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && cur === 'lobby' && cv && !cv.classList.contains('hide')) lobbyKick(); });
  // 畫面 id → 主題
  const SCREEN = { scrWhack: 'whack', scrPlat: 'plat', scrMarble: 'marble', scrBj: 'bj', scrOrb: 'orb', scrMj: 'mj', scr2048: 'g2048', scrGomoku: 'gomoku', scrC4: 'c4', scrFlight: 'flight', scrPachi: 'pachi', scrKangle: 'kangle', scrRummi: 'rummi', scrXq: 'xq', scrChess: 'chess', scrCard: 'card' };
  RR.MiniBg = {
    keys: Object.keys(THEMES),
    screen: function (id) {
      if (SCREEN[id]) { RR.MiniBg.show(SCREEN[id]); return; }
      const menu = document.getElementById('scrMenu');
      if (id === 'scrMenu' && menu && menu.classList.contains('casualLobby')) { RR.MiniBg.lobby(); return; }
      RR.MiniBg.hide();
    },
    // 休閒大廳：會動的背景
    lobby: function () {
      if (!ensure()) return;
      const fresh = cur !== 'lobby' || cv.classList.contains('hide');
      cur = 'lobby'; cv.classList.remove('hide'); document.body.classList.add('miniBgOn', 'casLobbyOn');
      if (fresh || !lob) lobbyInit();
      if (fresh || !lobRaf) lobbyKick();
    },
    show: function (key) {
      if (!THEMES[key] || !ensure()) { RR.MiniBg.hide(); return; }
      const fresh = cur !== key || cv.classList.contains('hide');
      cur = key; cv.classList.remove('hide'); document.body.classList.add('miniBgOn'); document.body.classList.remove('casLobbyOn');
      if (fresh) { seed = (Math.random() * 0x7fffffff) | 0; paint(); }
    },
    reroll: function () { if (!cur || !cv || cv.classList.contains('hide')) return; seed = (Math.random() * 0x7fffffff) | 0; paint(); },
    hide: function () { if (cv) cv.classList.add('hide'); document.body.classList.remove('miniBgOn', 'casLobbyOn'); if (lobRaf) { cancelAnimationFrame(lobRaf); lobRaf = 0; } }
  };
})();
