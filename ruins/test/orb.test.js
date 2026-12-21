// 轉珠：開局和每一步之後，盤面都至少有一步能消（不會卡死只能重開）
const path = require('path'), assert = require('assert');
global.window = global; require(path.join(__dirname, '..', 'js', 'orb.js')); const O = window.RR.Orb;
const C = O.COLS, N = O.COLS * O.ROWS;
let steps = 0;
for (let g = 0; g < 300; g++) {
  const s = O.start(g % 3, g + 1);
  assert.ok(O.hasMove(s.board) && !O.findMatches(s.board).length, '開局要有步可走、不能自動消除（種子 ' + (g + 1) + '）');
  let rng = g + 7; const rand = function (n) { rng = (rng * 16807) % 2147483647; return rng % n; };
  while (!s.over) {
    const mv = [];
    for (let i = 0; i < N; i++) for (const j of [i + 1, i + C]) { if (j >= N || (j === i + 1 && i % C === C - 1)) continue; const b = s.board, t = b[i]; b[i] = b[j]; b[j] = t; const ok = O.findMatches(b).length; b[j] = b[i]; b[i] = t; if (ok) mv.push([i, j]); }
    assert.ok(mv.length, '局還沒結束就沒有步可走（種子 ' + (g + 1) + '）');
    const m = mv[rand(mv.length)]; assert.ok(O.move(s, m[0], m[1])); steps++;
  }
}
console.log('orb ok', steps);
