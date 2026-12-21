// 康樂球：打進對方棋子放回中央時不能和別的棋子疊在一起；隨機打 100 局都要能結束
const path = require('path'), assert = require('assert');
global.window = global; const K = require(path.join(__dirname, '..', 'js', 'carrom.js'));
let seed = 12345; const rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
let shots = 0;
for (let g = 0; g < 100; g++) {
  let s = K.newGame(), n = 0;
  while (s.winner === null && n < 600) {
    n++; shots++;
    s = K.shoot(s, 60 + rnd() * 280, (rnd() - 0.5) * 1.6, 0.4 + rnd() * 0.6).state;
    const al = s.pieces.filter(function (p) { return p.alive; });
    for (let i = 0; i < al.length; i++) for (let j = i + 1; j < al.length; j++) assert.ok(Math.hypot(al[i].x - al[j].x, al[i].y - al[j].y) >= 1, '兩顆棋子疊在同一點（第 ' + g + ' 局）');
  }
  assert.ok(s.winner !== null, '第 ' + g + ' 局打 600 次還沒結束');
}
console.log('carrom ok', shots);
