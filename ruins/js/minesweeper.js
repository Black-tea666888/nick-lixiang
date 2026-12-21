/* 廢墟掃雷（單人）：純邏輯，不碰畫面。
   廢墟裡埋著未爆彈：翻開一格會顯示周圍 8 格有幾顆，數字 0 會自動往外翻開。
   第一下一定安全（第一下之後才埋雷，而且第一下周圍 3×3 都不放雷，開局就有一片空地）。
   插旗標記懷疑的格子；點已翻開的數字、而且周圍旗子數剛好等於數字時，會一次翻開其他鄰格。
   所有沒有雷的格子都翻開就贏，翻到雷就輸。 */
(function () {
  'use strict';
  const RR = window.RR = window.RR || {};
  const LEVELS = [
    { key: 'easy', name: '簡單', w: 8, h: 8, n: 10 },
    { key: 'mid', name: '普通', w: 10, h: 10, n: 18 },
    { key: 'hard', name: '困難', w: 12, h: 12, n: 30 }
  ];
  function rng(seed) { let s = (seed >>> 0) % 2147483647; if (s <= 0) s += 2147483646; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function neighbors(s, i) {
    const x = i % s.w, y = (i / s.w) | 0, out = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < s.w && ny < s.h) out.push(ny * s.w + nx);
    }
    return out;
  }
  function start(lvl, seed) {
    const L = LEVELS[lvl] || LEVELS[0], N = L.w * L.h;
    return { lvl: LEVELS.indexOf(L), w: L.w, h: L.h, n: L.n, seed: seed == null ? (Math.random() * 2147483646 + 1) | 0 : seed,
      mine: null, count: new Int8Array(N), open: new Uint8Array(N), flag: new Uint8Array(N), opened: 0, flags: 0, over: false, win: false, boom: -1 };
  }
  // 第一下之後才埋雷：避開第一下那格和它周圍
  function plant(s, first) {
    const N = s.w * s.h, safe = {}, r = rng(s.seed);
    safe[first] = 1; neighbors(s, first).forEach(function (j) { safe[j] = 1; });
    const pool = []; for (let i = 0; i < N; i++) if (!safe[i]) pool.push(i);
    s.mine = new Uint8Array(N);
    for (let k = 0; k < s.n && pool.length; k++) { const p = Math.floor(r() * pool.length); s.mine[pool[p]] = 1; pool[p] = pool[pool.length - 1]; pool.pop(); }
    for (let i = 0; i < N; i++) { let c = 0; neighbors(s, i).forEach(function (j) { c += s.mine[j]; }); s.count[i] = c; }
  }
  function mines(s) { let c = 0; if (s.mine) for (let i = 0; i < s.mine.length; i++) c += s.mine[i]; return c; }
  // 翻開一格；回傳這次翻開了幾格（0 表示沒動作）
  function reveal(s, i) {
    if (s.over || i < 0 || i >= s.w * s.h || s.open[i] || s.flag[i]) return 0;
    if (!s.mine) plant(s, i);
    if (s.mine[i]) { s.open[i] = 1; s.over = true; s.win = false; s.boom = i; return 1; }
    let n = 0; const st = [i];
    while (st.length) {
      const c = st.pop(); if (s.open[c] || s.flag[c] || s.mine[c]) continue;
      s.open[c] = 1; s.opened++; n++;
      if (s.count[c] === 0) neighbors(s, c).forEach(function (j) { if (!s.open[j] && !s.flag[j]) st.push(j); });
    }
    if (s.opened === s.w * s.h - mines(s)) { s.over = true; s.win = true; autoFlag(s); }
    return n;
  }
  // 贏了以後把剩下的雷都插上旗，畫面比較清楚
  function autoFlag(s) { for (let i = 0; i < s.mine.length; i++) if (s.mine[i] && !s.flag[i]) { s.flag[i] = 1; s.flags++; } }
  function flag(s, i) {
    if (s.over || i < 0 || i >= s.w * s.h || s.open[i]) return false;
    s.flag[i] ^= 1; s.flags += s.flag[i] ? 1 : -1; return true;
  }
  // 點已翻開的數字：周圍旗子數等於數字時，翻開其他沒插旗的鄰格（旗插錯就會踩到雷）
  function chord(s, i) {
    if (s.over || !s.open[i] || !s.count[i]) return 0;
    const nb = neighbors(s, i); let f = 0; nb.forEach(function (j) { f += s.flag[j]; });
    if (f !== s.count[i]) return 0;
    let n = 0; nb.forEach(function (j) { if (!s.over && !s.open[j] && !s.flag[j]) n += reveal(s, j); });
    return n;
  }
  RR.Mines = { LEVELS: LEVELS, start: start, reveal: reveal, flag: flag, chord: chord, neighbors: neighbors, mines: mines };
})();
