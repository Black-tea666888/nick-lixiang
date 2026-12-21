// 廢墟掃雷：第一下安全、雷數正確、數字正確、自動展開、插旗與快速翻開、勝負判斷
const path = require('path'), assert = require('assert');
global.window = global; require(path.join(__dirname, '..', 'js', 'minesweeper.js')); const M = window.RR.Mines;
let wins = 0, losses = 0;
for (let g = 0; g < 600; g++) {
  const lvl = g % 3, s = M.start(lvl, g + 1), N = s.w * s.h;
  let rng = g + 11; const rand = function (n) { rng = (rng * 16807) % 2147483647; return rng % n; };
  const first = rand(N);
  assert.ok(M.reveal(s, first) >= 1, '第一下要翻開');
  assert.ok(!s.over || s.win, '第一下不能踩雷（種子 ' + (g + 1) + '）');
  assert.strictEqual(M.mines(s), M.LEVELS[lvl].n, '雷數');
  M.neighbors(s, first).concat([first]).forEach(function (j) { assert.strictEqual(s.mine[j], 0, '第一下周圍不放雷'); });
  for (let i = 0; i < N; i++) { let c = 0; M.neighbors(s, i).forEach(function (j) { c += s.mine[j]; }); assert.strictEqual(s.count[i], c, '數字'); }
  // 翻開的 0 格，鄰格一定都翻開了
  const zeroOk = function () { for (let i = 0; i < N; i++) if (s.open[i] && !s.mine[i] && s.count[i] === 0) M.neighbors(s, i).forEach(function (j) { assert.ok(s.open[j] || s.flag[j], '0 要往外展開'); }); };
  zeroOk();
  // 一半的局用「只點安全格＋正確插旗＋快速翻開」打到贏；另一半隨機點
  const smart = g % 2 === 0;
  let guard = 0;
  while (!s.over && guard++ < 5000) {
    if (smart) {
      const safe = []; for (let i = 0; i < N; i++) if (!s.open[i] && !s.mine[i] && !s.flag[i]) safe.push(i);
      const i = safe[rand(safe.length)];
      if (rand(4) === 0) { M.neighbors(s, i).forEach(function (j) { if (s.mine[j] && !s.flag[j]) M.flag(s, j); }); }
      const nb = M.neighbors(s, i).filter(function (j) { return s.open[j] && s.count[j]; });
      const allFlagged = function (c) { return M.neighbors(s, c).every(function (j) { return !s.mine[j] || s.flag[j]; }); };
      const cand = nb.filter(allFlagged);
      if (cand.length) { const before = s.opened; M.chord(s, cand[0]); assert.ok(!s.over || s.win, '旗插對時快速翻開不會踩雷'); assert.ok(s.opened >= before); }
      else M.reveal(s, i);
    } else {
      const i = rand(N);
      if (rand(5) === 0) M.flag(s, i); else M.reveal(s, i);
    }
    zeroOk();
    let fl = 0; for (let i = 0; i < N; i++) { fl += s.flag[i]; assert.ok(!(s.open[i] && s.flag[i]), '翻開的格子不能有旗'); }
    assert.strictEqual(fl, s.flags, '旗子數');
  }
  assert.ok(s.over, '局要能結束');
  if (smart) assert.ok(s.win, '只點安全格一定會贏（種子 ' + (g + 1) + '）');
  if (s.win) {
    wins++;
    for (let i = 0; i < N; i++) assert.ok(s.mine[i] ? s.flag[i] : s.open[i], '贏了：安全格全開、雷全插旗');
    assert.strictEqual(M.reveal(s, 0), 0, '結束後不能再翻');
  } else {
    losses++; assert.ok(s.boom >= 0 && s.mine[s.boom], '輸了要記錄踩到的雷');
  }
}
// 快速翻開：旗插錯會踩雷
{
  const s = M.start(0, 99); M.reveal(s, 0);
  let tried = false;
  for (let i = 0; i < s.w * s.h && !tried; i++) {
    if (!s.open[i] || s.count[i] !== 1) continue;
    const nb = M.neighbors(s, i).filter(function (j) { return !s.open[j]; });
    const safe = nb.filter(function (j) { return !s.mine[j]; });
    if (!safe.length || nb.length < 2) continue;
    M.flag(s, safe[0]); M.chord(s, i); tried = true;
    assert.ok(s.over && !s.win, '旗插錯時快速翻開會踩到雷');
  }
  assert.ok(tried, '找得到測快速翻開的位置');
}
console.log('mines ok', wins, 'wins', losses, 'losses');
