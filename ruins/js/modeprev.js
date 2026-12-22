/* 模式預覽：選到某個模式時，卡片（休閒大廳還有大預覽框）會反覆播放該模式的玩法樣貌（程式即時繪製的小動畫，約 4 秒一輪）。
 * RR.ModePrev.show(mode, [canvas…])：在這些畫布上播放；換模式或畫布不在畫面上時自動停。 */
(function () {
  'use strict';
  const RR = window.RR = window.RR || {};
  const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let mode = null, cvs = [], raf = 0, t0 = 0, last = 0;
  const TAU = Math.PI * 2;
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function dot(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  function ease(k) { k = Math.max(0, Math.min(1, k)); return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }
  function txt(g, s, x, y, size, c) { g.fillStyle = c; g.font = 'bold ' + size + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); }
  // 迷宮俯視圖（主玩法共用）
  function maze(g, w, h, col) {
    g.fillStyle = '#1e2430'; g.fillRect(0, 0, w, h);
    g.fillStyle = col || '#3b4658'; const c = w / 10;
    [[1, 1, 3, 1], [6, 1, 3, 1], [1, 3, 1, 3], [4, 3, 2, 1], [8, 3, 1, 3], [3, 5, 4, 1], [1, 7, 3, 1], [6, 7, 3, 1]].forEach(function (r) { g.fillRect(r[0] * c, r[1] * c * h / w, r[2] * c, r[3] * c * h / w); });
  }
  // 每個模式的小動畫：k = 0～1 的循環進度，T = 秒
  const D = {
    coop: function (g, w, h, k) {
      maze(g, w, h); const van = [w * 0.5, h * 0.88];
      rr(g, van[0] - 14, van[1] - 8, 28, 14, 3); g.fillStyle = '#f0c040'; g.fill();
      [['#4dabf7', 0], ['#69db7c', 0.33], ['#ff8787', 0.66]].forEach(function (p) {
        const q = (k + p[1]) % 1, a = q * TAU, x = w * 0.5 + Math.cos(a) * w * 0.32, y = h * 0.45 + Math.sin(a) * h * 0.28;
        dot(g, x, y, 5, p[0]); if (q < 0.5) dot(g, x + 6, y - 6, 3, '#ffd43b');
      });
      dot(g, w * (0.2 + 0.6 * k), h * 0.2, 4, '#ffd43b');
    },
    solo: function (g, w, h, k) {
      maze(g, w, h, '#4a4040'); const path = [[0.15, 0.85], [0.15, 0.3], [0.5, 0.3], [0.5, 0.6], [0.85, 0.6], [0.85, 0.15]], n = path.length - 1, s = k * n, i = Math.min(n - 1, Math.floor(s)), f = s - i;
      const x = w * (path[i][0] + (path[i + 1][0] - path[i][0]) * f), y = h * (path[i][1] + (path[i + 1][1] - path[i][1]) * f);
      g.fillStyle = 'rgba(255,240,180,.18)'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, w * 0.3, -0.6, 0.6); g.fill();
      dot(g, x, y, 5, '#4dabf7'); [[0.5, 0.45], [0.85, 0.35]].forEach(function (c, j) { if (k < 0.45 + j * 0.3) dot(g, w * c[0], h * c[1], 3.5, '#ffd43b'); });
    },
    hunt: function (g, w, h, k, T) {
      maze(g, w, h, '#4a2b2b'); const px = w * 0.2, py = h * 0.7; dot(g, px, py, 6, '#4dabf7');
      for (let i = 0; i < 3; i++) {
        const mk = (k * 3 + i * 0.33) % 1, mx = w * (0.85 - mk * 0.4), my = h * (0.25 + i * 0.22);
        if (mk < 0.8) { dot(g, mx, my, 7, '#c0392b'); dot(g, mx - 2, my - 2, 1.5, '#fff'); dot(g, mx + 2, my - 2, 1.5, '#fff'); }
        else { g.strokeStyle = 'rgba(255,200,80,' + (1 - (mk - 0.8) * 5) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(mx, my, 6 + (mk - 0.8) * 60, 0, TAU); g.stroke(); }
        const bk = (T * 3 + i * 0.3) % 1; dot(g, px + (mx - px) * bk, py + (my - py) * bk, 2, '#ffe066');
      }
    },
    td: function (g, w, h, k, T) {
      g.fillStyle = '#20283a'; g.fillRect(0, 0, w, h); const cx = w / 2, cy = h / 2;
      rr(g, cx - 14, cy - 9, 28, 18, 3); g.fillStyle = '#f0c040'; g.fill();
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (d, i) { const tx = cx + d[0] * 26, ty = cy + d[1] * 18; g.fillStyle = '#8fa3bf'; g.fillRect(tx - 4, ty - 4, 8, 8); });
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * TAU + 0.3, q = (k + i / 6) % 1, r = Math.max(w, h) * 0.6 * (1 - q), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (r > 30) { dot(g, x, y, 5, '#c0392b'); if ((T * 4 + i) % 1 < 0.5) { g.strokeStyle = '#ffe066'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx + Math.sign(Math.cos(a)) * 26, cy + Math.sign(Math.sin(a)) * 18); g.lineTo(x, y); g.stroke(); } }
      }
    },
    escape: function (g, w, h, k, T) {   // 逃離出口：隊員沿路跑向右上角發光的出口，跑到就消失
      maze(g, w, h, '#2f3b4a'); const ex = w * 0.86, ey = h * 0.18;
      g.fillStyle = 'rgba(255,194,74,' + (0.25 + 0.15 * Math.sin(T * 5)) + ')'; g.beginPath(); g.arc(ex, ey, 14, 0, TAU); g.fill();
      g.strokeStyle = '#ffc24a'; g.lineWidth = 2; g.beginPath(); g.arc(ex, ey, 9, 0, TAU); g.stroke();
      [['#4dabf7', 0], ['#69db7c', 0.18], ['#ff8787', 0.36]].forEach(function (p) {
        const q = Math.max(0, Math.min(1, (k - p[1]) / 0.55)); if (q >= 1) return;
        dot(g, w * 0.12 + (ex - w * 0.12) * ease(q), h * 0.85 + (ey - h * 0.85) * ease(q), 5, p[0]);
      });
      const m = (k * 1.6) % 1; dot(g, w * (0.1 + m * 0.5), h * 0.6, 6, '#c0392b');
    },
    relic: function (g, w, h, k, T) {   // 奪寶：獎盃一座座出現，被搶走後換位置，右上角計數
      maze(g, w, h, '#4a3f2b'); const spots = [[0.25, 0.3], [0.75, 0.65], [0.5, 0.2]], n = Math.min(2, Math.floor(k * 3)), f = (k * 3) % 1, sp = spots[n];
      const tx = w * sp[0], ty = h * sp[1], px = w * 0.5 + (tx - w * 0.5) * ease(Math.min(1, f * 1.6)), py = h * 0.85 + (ty - h * 0.85) * ease(Math.min(1, f * 1.6));
      if (f < 0.8) { g.fillStyle = '#ffd43b'; g.fillRect(tx - 4, ty - 6, 8, 7); g.fillRect(tx - 1, ty + 1, 2, 3); g.fillRect(tx - 4, ty + 4, 8, 2); }
      else { g.strokeStyle = 'rgba(255,212,59,' + (1 - (f - 0.8) * 5) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(tx, ty, 6 + (f - 0.8) * 50, 0, TAU); g.stroke(); }
      if (f > 0.55 && f < 0.8) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(px, py, 9, -Math.PI / 2, -Math.PI / 2 + TAU * (f - 0.55) / 0.25); g.stroke(); }
      dot(g, px, py, 5, '#4dabf7'); txt(g, (n + (f >= 0.8 ? 1 : 0)) + '/3', w - 18, 12, 11, '#ffd43b');
    },
    br: function (g, w, h, k) {
      g.fillStyle = '#2b3a2b'; g.fillRect(0, 0, w, h); const r = Math.max(w, h) * (0.65 - 0.4 * ease(k));
      g.fillStyle = 'rgba(180,40,60,.45)'; g.fillRect(0, 0, w, h); g.save(); g.globalCompositeOperation = 'destination-out'; dot(g, w / 2, h / 2, r, '#000'); g.restore();
      g.strokeStyle = '#ff6b6b'; g.lineWidth = 2; g.beginPath(); g.arc(w / 2, h / 2, r, 0, TAU); g.stroke();
      for (let i = 0; i < 6; i++) { const a = i * 1.1 + k * 2, d = r * (0.3 + (i % 3) * 0.2); dot(g, w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 4, ['#4dabf7', '#ffd43b', '#69db7c', '#ff8787', '#da77f2', '#fff'][i]); }
    },
    ar: function (g, w, h, k, T) {
      g.fillStyle = '#3a4a5a'; g.fillRect(0, 0, w, h); g.fillStyle = '#4a5a48'; g.fillRect(0, h * 0.6, w, h * 0.4);
      const mx = w / 2 + Math.sin(T * 1.3) * w * 0.15, my = h * 0.45 + Math.sin(T * 3) * 4, caught = k > 0.7;
      if (!caught) { dot(g, mx, my, 13, '#9c6bdc'); dot(g, mx - 4, my - 3, 3, '#fff'); dot(g, mx + 4, my - 3, 3, '#fff'); }
      if (k > 0.45) { const q = Math.min(1, (k - 0.45) / 0.25); const nx = w / 2 + (mx - w / 2) * q, ny = h * 0.95 + (my - h * 0.95) * q; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(nx, ny, 8 + (caught ? (k - 0.7) * 40 : 0), 0, TAU); g.stroke(); }
      if (caught) txt(g, '抓到了！', w / 2, h * 0.3, 12, '#ffe066');
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; const s = 10; [[4, 4, 1, 1], [w - 4, 4, -1, 1], [4, h - 4, 1, -1], [w - 4, h - 4, -1, -1]].forEach(function (c) { g.beginPath(); g.moveTo(c[0], c[1] + s * c[3]); g.lineTo(c[0], c[1]); g.lineTo(c[0] + s * c[2], c[1]); g.stroke(); });
    },
    card: function (g, w, h, k) {
      g.fillStyle = '#2a1e3a'; g.fillRect(0, 0, w, h);
      const hit = k > 0.4 && k < 0.6, off = hit ? Math.sin(k * 80) * 2 : 0;
      [[0.3, '#7ab8ff', -1], [0.7, '#ff8a5a', 1]].forEach(function (c) {
        const x = w * c[0] + (k > 0.25 && k < 0.45 ? c[2] * -(k - 0.25) * w * 0.4 : 0) + (c[2] > 0 ? off : 0), y = h * 0.5 + Math.sin(k * TAU * 2 + c[2]) * 2;
        rr(g, x - 16, y - 22, 32, 44, 4); g.fillStyle = '#f4ecd8'; g.fill(); g.fillStyle = c[1]; g.fillRect(x - 12, y - 18, 24, 22); dot(g, x, y - 7, 5, '#fff');
      });
      if (k > 0.45 && k < 0.85) txt(g, '-3', w * 0.75, h * 0.2 - (k - 0.45) * 30, 13, '#ff6b6b');
    },
    race: function (g, w, h, k) {
      g.fillStyle = '#2e3a2a'; g.fillRect(0, 0, w, h);
      const rx = w * 0.38, ry = h * 0.32; g.strokeStyle = '#3a3d44'; g.lineWidth = 14; g.beginPath(); g.ellipse(w / 2, h / 2, rx, ry, 0, 0, TAU); g.stroke();
      g.strokeStyle = '#f7e9a8'; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); g.ellipse(w / 2, h / 2, rx, ry, 0, 0, TAU); g.stroke(); g.setLineDash([]);
      [['#d9573a', 0], ['#3a8fd9', 0.06], ['#4caf50', 0.12]].forEach(function (c) { const a = (k - c[1]) * TAU; g.save(); g.translate(w / 2 + Math.cos(a) * rx, h / 2 + Math.sin(a) * ry); g.rotate(a + Math.PI / 2); g.fillStyle = c[0]; g.fillRect(-3, -5, 6, 10); g.restore(); });
    },
    chess: function (g, w, h, k) {
      const n = 4, s = Math.min(w, h) / n * 0.9, ox = (w - s * n) / 2, oy = (h - s * n) / 2;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { g.fillStyle = (r + c) % 2 ? '#8a6a48' : '#f0d9b5'; g.fillRect(ox + c * s, oy + r * s, s, s); }
      const q = ease(Math.min(1, k / 0.6)), from = [0, 3], to = [1, 1], x = ox + (from[0] + (to[0] - from[0]) * q + 0.5) * s, y = oy + (from[1] + (to[1] - from[1]) * q + 0.5) * s - Math.sin(q * Math.PI) * s * 0.4;
      if (k < 0.6) { dot(g, ox + 1.5 * s, oy + 1.5 * s, s * 0.28, '#222'); }
      else if (k < 0.8) { g.strokeStyle = 'rgba(255,200,80,' + (1 - (k - 0.6) * 5) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(ox + 1.5 * s, oy + 1.5 * s, s * (0.3 + (k - 0.6) * 3), 0, TAU); g.stroke(); }
      txt(g, '♞', x, y, s * 0.8, '#fff'); g.strokeStyle = '#000';
    },
    xq: function (g, w, h, k) {
      g.fillStyle = '#e8c88a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#6b4a1e'; g.lineWidth = 1;
      for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(w * 0.1, h * (0.1 + i * 0.16)); g.lineTo(w * 0.9, h * (0.1 + i * 0.16)); g.stroke(); }
      for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(w * (0.1 + i * 0.133), h * 0.1); g.lineTo(w * (0.1 + i * 0.133), h * 0.9); g.stroke(); }
      const q = ease(k / 0.6), x = w * (0.233 + 0.4 * q), y = h * 0.74 - h * 0.32 * q - Math.abs(Math.sin(k * TAU * 3)) * 2, pr = Math.min(w, h) * 0.08;
      dot(g, x, y, pr, '#fff7e6'); g.strokeStyle = '#c0392b'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, pr, 0, TAU); g.stroke(); txt(g, '車', x, y, pr * 1.2, '#c0392b');
      dot(g, w * 0.766, h * 0.26, pr, '#fff7e6'); g.strokeStyle = '#222'; g.beginPath(); g.arc(w * 0.766, h * 0.26, pr, 0, TAU); g.stroke(); txt(g, '馬', w * 0.766, h * 0.26, pr * 1.2, '#222');
    },
    gomoku: function (g, w, h, k) {
      g.fillStyle = '#dcb67a'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(80,50,20,.6)'; g.lineWidth = 1; const s = Math.min(w, h) / 8;
      for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(i * s + (w - 8 * s) / 2, 0); g.lineTo(i * s + (w - 8 * s) / 2, h); g.stroke(); g.beginPath(); g.moveTo(0, i * s + (h - 8 * s) / 2); g.lineTo(w, i * s + (h - 8 * s) / 2); g.stroke(); }
      const ox = (w - 8 * s) / 2, oy = (h - 8 * s) / 2, n = Math.floor(k * 12);
      for (let i = 0; i < Math.min(n, 9); i++) { const b = i % 2 === 0, j = Math.floor(i / 2); dot(g, ox + (2 + j) * s, oy + (b ? 4 : 5) * s, s * 0.42, b ? '#111' : '#f4f4f4'); }
      if (n >= 9) { g.strokeStyle = '#ffd43b'; g.lineWidth = 3; g.beginPath(); g.moveTo(ox + 2 * s, oy + 4 * s); g.lineTo(ox + 6 * s, oy + 4 * s); g.stroke(); }
    },
    c4: function (g, w, h, k) {
      g.fillStyle = '#1f4fa8'; rr(g, w * 0.08, h * 0.08, w * 0.84, h * 0.84, 6); g.fill();
      const C = 6, R = 5, s = Math.min(w * 0.84 / C, h * 0.84 / R), ox = (w - s * C) / 2, oy = (h - s * R) / 2;
      const seq = [[2, 'r'], [3, 'y'], [3, 'r'], [4, 'y'], [4, 'r'], [5, 'y'], [4, 'r'], [5, 'y'], [5, 'r'], [0, 'y'], [5, 'r']], hgt = [0, 0, 0, 0, 0, 0], n = k * seq.length;
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) dot(g, ox + (c + 0.5) * s, oy + (r + 0.5) * s, s * 0.38, '#0d2a5a');
      for (let i = 0; i < seq.length && i < n; i++) {
        const c = seq[i][0], row = R - 1 - hgt[c]++, f = Math.min(1, n - i), y = oy + (row + 0.5) * s * ease(f);
        dot(g, ox + (c + 0.5) * s, Math.max(oy + 0.5 * s, y), s * 0.38, seq[i][1] === 'r' ? '#e03b3b' : '#f2c230');
      }
    },
    bj: function (g, w, h, k) {
      g.fillStyle = '#0e6b45'; g.fillRect(0, 0, w, h);
      [['A', '♠', 0.38, 0], ['K', '♥', 0.62, 0.2]].forEach(function (c) {
        const q = ease((k - c[3]) / 0.25); if (q <= 0) return; const x = w * 0.5 + (w * c[2] - w * 0.5) * q, y = h * 0.5;
        g.save(); g.translate(x, y); g.rotate((1 - q) * 0.6); rr(g, -14, -20, 28, 40, 3); g.fillStyle = '#fff'; g.fill(); txt(g, c[0], 0, -6, 12, c[1] === '♥' ? '#d33' : '#111'); txt(g, c[1], 0, 9, 11, c[1] === '♥' ? '#d33' : '#111'); g.restore();
      });
      if (k > 0.5) txt(g, '21！', w / 2, h * 0.16, 13, '#ffe066');
      for (let i = 0; i < 3; i++) dot(g, w * (0.15 + i * 0.04), h * (0.85 - i * 0.03), 7, ['#d33', '#222', '#2a7ad8'][i]);
    },
    // 廢墟掃雷：格子一格格翻開，數字浮出，最後插上一面旗
    mine: function (g, w, h, k) {
      g.fillStyle = '#3a2a16'; g.fillRect(0, 0, w, h);
      const n = 6, sz = Math.min(w, h) * 0.86, c = sz / n, x0 = (w - sz) / 2, y0 = (h - sz) / 2;
      const nums = [0, 0, 1, 1, 2, 0, 0, 1, 2, 9, 2, 1, 1, 2, 9, 3, 2, 1, 1, 9, 2, 2, 9, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0];
      const order = [0, 1, 6, 7, 2, 12, 13, 5, 30, 31, 24, 25, 26, 32, 33, 34, 35, 29, 28, 27, 18, 11, 23, 17, 3, 4, 10, 16, 20, 21, 8, 15];
      const shown = Math.floor(k * 1.15 * order.length), col = ['', '#1f5fbf', '#2b8a3e', '#c92a2a'];
      for (let i = 0; i < n * n; i++) {
        const x = x0 + (i % n) * c, y = y0 + Math.floor(i / n) * c, o = order.indexOf(i), open = o >= 0 && o < shown;
        rr(g, x + 1, y + 1, c - 2, c - 2, 3); g.fillStyle = open ? '#eadfc6' : '#a88f62'; g.fill();
        if (open && nums[i] && nums[i] < 9) txt(g, String(nums[i]), x + c / 2, y + c / 2 + 1, c * 0.55, col[nums[i]] || '#222');
        if (!open && nums[i] === 9 && k > 0.6) { g.fillStyle = '#d6463a'; g.beginPath(); g.moveTo(x + c * 0.38, y + c * 0.22); g.lineTo(x + c * 0.75, y + c * 0.38); g.lineTo(x + c * 0.38, y + c * 0.54); g.fill(); g.fillStyle = '#2a1a0a'; g.fillRect(x + c * 0.34, y + c * 0.2, c * 0.06, c * 0.6); }
      }
    },
    g2048: function (g, w, h, k) {
      g.fillStyle = '#bba'; g.fillRect(0, 0, w, h); const s = Math.min(w, h) / 4 * 0.86, ox = (w - s * 4) / 2, oy = (h - s * 4) / 2;
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { rr(g, ox + c * s + 2, oy + r * s + 2, s - 4, s - 4, 4); g.fillStyle = '#cdc1b4'; g.fill(); }
      const q = ease(Math.min(1, k / 0.4)), merged = k > 0.4;
      const tile = function (c, r, v, sc) { const x = ox + c * s + 2, y = oy + r * s + 2; g.save(); g.translate(x + (s - 4) / 2, y + (s - 4) / 2); g.scale(sc, sc); rr(g, -(s - 4) / 2, -(s - 4) / 2, s - 4, s - 4, 4); g.fillStyle = v >= 8 ? '#f2b179' : '#eee4da'; g.fill(); txt(g, String(v), 0, 0, s * 0.4, v >= 8 ? '#fff' : '#776e65'); g.restore(); };
      if (!merged) { tile(3 - 3 * q, 1, 4, 1); tile(1 - q, 1, 4, 1); tile(2, 3, 2, 1); }
      else { tile(0, 1, 8, 1 + Math.max(0, 0.2 - (k - 0.4)) ); tile(2 - Math.min(1, (k - 0.4) * 3) * 2, 3, 2, 1); }
    },
    orb: function (g, w, h, k) {
      g.fillStyle = '#1a1530'; g.fillRect(0, 0, w, h); const C = 6, R = 4, s = Math.min(w / C, h / R), ox = (w - s * C) / 2, oy = (h - s * R) / 2, cols = ['#e0553a', '#3a8ee6', '#f2c230', '#4caf50', '#9c6bdc'];
      const pop = k > 0.4 && k < 0.6;
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        const hit = r === 2 && c >= 1 && c <= 3, col = hit ? cols[2] : cols[(r * 7 + c * 3) % 5];
        if (hit && k >= 0.4) { if (pop) { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(ox + (c + 0.5) * s, oy + (r + 0.5) * s, s * 0.4 + (k - 0.4) * 60, 0, TAU); g.stroke(); } continue; }
        const x = ox + (c + 0.5) * s, y = oy + (r + 0.5) * s + Math.sin(k * TAU * 2 + c + r) * 1.2, gr = g.createRadialGradient(x - s * 0.1, y - s * 0.12, 1, x, y, s * 0.42); gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, col); gr.addColorStop(1, col);
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, s * 0.4, 0, TAU); g.fill();
      }
      if (k > 0.45) txt(g, 'COMBO', w / 2, h * 0.12, 11, '#ffe066');
    },
    mj: function (g, w, h, k) {
      g.fillStyle = '#0f5a3a'; g.fillRect(0, 0, w, h); const n = 7, tw = w * 0.11, th = tw * 1.35, ox = (w - n * tw) / 2, y = h * 0.62;
      for (let i = 0; i < n; i++) { const up = i === 4 ? Math.sin(Math.min(1, k * 2) * Math.PI) * 10 + (k > 0.5 ? -(k - 0.5) * h * 0.8 : 0) : 0; if (i === 4 && k > 0.85) continue; rr(g, ox + i * tw + 1, y - th / 2 + up, tw - 2, th, 3); g.fillStyle = '#f4ecd8'; g.fill(); txt(g, ['一', '二', '三', '五', '中', '東', '發'][i], ox + i * tw + tw / 2, y + up, tw * 0.55, i === 4 ? '#c0392b' : '#1a4a2a'); }
      if (k > 0.7) txt(g, '胡！', w / 2, h * 0.22, 14, '#ffe066');
    },
    rummi: function (g, w, h, k) {
      g.fillStyle = '#6b4426'; g.fillRect(0, 0, w, h); const cols = ['#d33', '#2a5bd8', '#111', '#e08a00'];
      for (let i = 0; i < 4; i++) {
        const q = ease(Math.min(1, Math.max(0, k * 2 - i * 0.2))), sx = w * (0.1 + (i * 0.37) % 0.8), sy = h * (0.75 - (i % 2) * 0.12), tx = w * (0.22 + i * 0.16), ty = h * 0.4;
        const x = sx + (tx - sx) * q, y = sy + (ty - sy) * q; rr(g, x - 10, y - 13, 20, 26, 3); g.fillStyle = '#f2ead8'; g.fill(); txt(g, String(4 + i), x, y, 13, cols[1]);
      }
      if (k > 0.75) { g.strokeStyle = '#69db7c'; g.lineWidth = 2; rr(g, w * 0.22 - 14, h * 0.4 - 17, w * 0.48 + 28, 34, 6); g.stroke(); }
    },
    flight: function (g, w, h, k) {
      g.fillStyle = '#f4ecd8'; g.fillRect(0, 0, w, h); const cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.38, cols = ['#e2554f', '#4f8ee0', '#4fbf6a', '#f2c94c'];
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; dot(g, cx + Math.cos(a) * R, cy + Math.sin(a) * R, 4.5, cols[i % 4]); }
      const a = k * TAU; g.save(); g.translate(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.rotate(a + Math.PI); g.fillStyle = '#e2554f'; g.beginPath(); g.moveTo(0, -8); g.lineTo(5, 6); g.lineTo(-5, 6); g.closePath(); g.fill(); g.restore();
      g.fillStyle = '#fff'; rr(g, cx - 9, cy - 9, 18, 18, 4); g.fill(); g.strokeStyle = '#333'; g.stroke(); const pips = 1 + Math.floor(k * 6) % 6; for (let i = 0; i < pips; i++) dot(g, cx - 4 + (i % 3) * 4, cy - 3 + Math.floor(i / 3) * 6, 1.4, '#333');
    },
    pachi: function (g, w, h, k) {
      g.fillStyle = '#0a0a1f'; g.fillRect(0, 0, w, h);
      for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) dot(g, w * (0.12 + c * 0.13 + (r % 2) * 0.065), h * (0.18 + r * 0.14), 1.8, '#d8dde4');
      const y = h * (0.05 + 0.8 * k), x = w * 0.5 + Math.sin(k * 22) * w * 0.12;
      dot(g, x, y, 4, '#ffe066');
      [0.2, 0.35, 0.5, 0.65, 0.8].forEach(function (px, i) { g.fillStyle = i === 2 ? '#ff3fa4' : '#2ad8ff'; g.fillRect(w * px - 7, h * 0.9, 14, 4); });
      if (k > 0.85) txt(g, '大獎！', w / 2, h * 0.5, 13, '#ff3fa4');
    },
    kangle: function (g, w, h, k) {
      g.fillStyle = '#c9a26a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#6b4a1e'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
      [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8]].forEach(function (p) { dot(g, p[0], p[1], 7, '#222'); });
      const q = ease(Math.min(1, k / 0.35)), sx = w * 0.5, sy = h * 0.85 - q * h * 0.35; dot(g, sx, sy, 6, '#f4f4f4');
      const c2 = k < 0.35 ? [w * 0.5, h * 0.45] : [w * 0.5 + (w - 8 - w * 0.5) * ease((k - 0.35) / 0.4), h * 0.45 + (8 - h * 0.45) * ease((k - 0.35) / 0.4)];
      if (k < 0.8) dot(g, c2[0], c2[1], 5, '#c8302a');
      [[0.35, 0.35], [0.65, 0.55], [0.4, 0.6]].forEach(function (p, i) { dot(g, w * p[0], h * p[1], 5, i % 2 ? '#222' : '#f4ecd8'); });
    },
    plat: function (g, w, h, k) {
      g.fillStyle = '#6ec6ff'; g.fillRect(0, 0, w, h); const p = 4, scroll = k * w * 0.6;
      g.fillStyle = '#5aa83a'; for (let x = -scroll % 40 - 40; x < w + 40; x += 40) if (Math.floor((x + scroll) / 40) % 3 !== 1) g.fillRect(x, h * 0.78, 40, h * 0.22);
      const jumpK = (k * 3) % 1, y = h * 0.78 - 10 - Math.sin(jumpK * Math.PI) * h * 0.3;
      g.fillStyle = '#e03b3b'; g.fillRect(w * 0.3 - p * 1.5, y - p * 3, p * 3, p * 3); g.fillStyle = '#f2c9a0'; g.fillRect(w * 0.3 - p, y - p * 4.5, p * 2, p * 1.5);
      for (let i = 0; i < 4; i++) { const cxp = (i * 60 - scroll * 1.0) % (w + 60); if (cxp > w * 0.32) { g.fillStyle = '#e8b84a'; g.fillRect(cxp, h * 0.45, 8, 8); } }
    },
    whack: function (g, w, h, k) {
      g.fillStyle = '#7fb257'; g.fillRect(0, 0, w, h); g.fillStyle = '#6a9c46'; g.fillRect(0, h * 0.55, w, h * 0.45);
      const u = Math.min(w / 6, h / 3.2);
      [[0.2, 0.42], [0.5, 0.42], [0.8, 0.42], [0.35, 0.86], [0.65, 0.86]].forEach(function (p, i) {
        const x = w * p[0], y = h * p[1], q = (k * 2 + i * 0.37) % 1, up = q < 0.5 ? Math.sin(q * 2 * Math.PI) : 0;
        g.fillStyle = '#4a3524'; g.beginPath(); g.ellipse(x, y, u * 0.62, u * 0.24, 0, 0, TAU); g.fill();
        if (up > 0.05) {
          g.save(); g.beginPath(); g.rect(x - u, y - u * 2, u * 2, u * 2.02); g.clip(); const t = y - up * u * 0.95;
          rr(g, x - u * 0.42, t, u * 0.84, u * 1.4, u * 0.4); g.fillStyle = '#9a6b43'; g.fill();
          dot(g, x - u * 0.16, t + u * 0.34, u * 0.07, '#1b1b1b'); dot(g, x + u * 0.16, t + u * 0.34, u * 0.07, '#1b1b1b'); dot(g, x, t + u * 0.5, u * 0.1, '#f2a3a3'); g.restore();
        }
      });
      const hit = Math.max(0, Math.sin(k * 4 * Math.PI)); g.save(); g.translate(w * 0.7, h * 0.3); g.rotate(-0.9 + hit * 0.9);
      g.fillStyle = '#c98b4a'; g.fillRect(-u * 0.08, 0, u * 0.16, u * 1.1); rr(g, -u * 0.5, -u * 0.35, u, u * 0.5, u * 0.12); g.fillStyle = '#d64545'; g.fill(); g.restore();
    },
    marble: function (g, w, h, k) {
      g.fillStyle = '#0b1026'; g.fillRect(0, 0, w, h); const bw = w / 6;
      for (let i = 0; i < 6; i++) if (!(k > 0.55 && i === 3)) { rr(g, i * bw + 2, h * 0.12, bw - 4, h * 0.18, 4); g.fillStyle = ['#5fe0b0', '#7ab8ff', '#ffd04a', '#ff8a5a', '#5fe0b0', '#7ab8ff'][i]; g.fill(); dot(g, i * bw + bw * 0.35, h * 0.2, 2, '#fff'); dot(g, i * bw + bw * 0.65, h * 0.2, 2, '#fff'); }
      const lx = w / 2, ly = h * 0.9, tx = 3.5 * bw, ty = h * 0.32, q = k < 0.55 ? k / 0.55 : 1 - (k - 0.55) / 0.45;
      dot(g, lx + (tx - lx) * q, ly + (ty - ly) * q, 4, '#9fe8ff');
      g.fillStyle = '#46e0c8'; g.beginPath(); g.arc(lx, ly + 4, 9, Math.PI, 0); g.fill();
    }
  };

  function frame(ts) {
    raf = 0;
    const live = cvs.filter(function (c) { return c.isConnected && c.offsetParent !== null; });
    if (!mode || !live.length) return;
    const liteOn = (function () { try { return localStorage.getItem('rr_lite') === '1'; } catch (e) { return false; } })();
    if (!document.hidden && !reduce && !liteOn) raf = requestAnimationFrame(frame);
    if (ts && ts - last < 33) return;   // 最多 30 幀
    last = ts || 0;
    const T = ((ts || 0) - t0) / 1000, k = (T % 4) / 4, f = D[mode];
    live.forEach(function (c) {
      const r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(r.width), H = Math.round(r.height);
      if (!W || !H) return;
      if (c.width !== W * dpr || c.height !== H * dpr) { c.width = W * dpr; c.height = H * dpr; }
      const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      try { f(g, W, H, k, T); } catch (e) { /* 單一動畫出錯不影響其他 */ }
    });
  }
  // 每張卡片的靜態畫面：各挑一個最看得出玩法的瞬間，尺寸沒變就不重畫
  const STILL = { solo: 0.4, hunt: 0.3, td: 0.45, escape: 0.55, relic: 0.5, br: 0.4, race: 0.3, marble: 0.35, plat: 0.5, pachi: 0.6, whack: 0.36, mine: 0.6, flight: 0.45 };
  function still(m, c) {
    const f = D[m], W = c.clientWidth, H = c.clientHeight; if (!f || !W || !H) return false;
    const dpr = Math.min(2, window.devicePixelRatio || 1); if (c._w === W && c._h === H) return true;
    c.width = W * dpr; c.height = H * dpr; c._w = W; c._h = H;
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); const k = STILL[m] == null ? 0.5 : STILL[m];
    try { f(g, W, H, k, k * 4); } catch (e) { return false; }
    return true;
  }
  const SHOT = { solo: 1, hunt: 1, escape: 1, relic: 1, td: 1, br: 1 };
  function stills() {
    document.querySelectorAll('#modeStrip .mcard[data-mode]').forEach(function (b) {
      if (!D[b.dataset.mode]) return;
      if (SHOT[b.dataset.mode]) {   // 主玩法：遊戲實景劇照
        if (!b.querySelector('.mpost')) { const im = new Image(); im.className = 'mpost shot'; im.alt = ''; im.decoding = 'async'; im.src = 'img/mode-' + b.dataset.mode + '.webp'; b.insertBefore(im, b.firstChild); }
        return;
      }
      let c = b.querySelector('.mpost'); if (!c) { c = document.createElement('canvas'); c.className = 'mpost'; c.setAttribute('aria-hidden', 'true'); b.insertBefore(c, b.firstChild); }
      still(b.dataset.mode, c);
    });
  }
  let stT = 0; window.addEventListener('resize', function () { clearTimeout(stT); stT = setTimeout(stills, 200); });
  RR.ModePrev = {
    stills: stills,
    has: function (m) { return !!D[m]; }, shot: function (m) { return !!SHOT[m]; },
    show: function (m, list) {
      mode = D[m] ? m : null; cvs = (list || []).filter(Boolean);
      if (mode && !raf) { t0 = performance.now(); last = 0; frame(0); }
      else if (mode) t0 = performance.now();
    },
    stop: function () { mode = null; if (raf) cancelAnimationFrame(raf); raf = 0; }
  };
  document.addEventListener('visibilitychange', function () { if (!document.hidden && mode && !raf) frame(0); });
})();
