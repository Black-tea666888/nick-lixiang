// 主模式冒煙測試：每個模式開局後模擬 60 秒，不能丟出錯誤，狀態要合理
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'js');
for (const f of ['race_tracks.js', 'race_arenas.js']) eval.call(global, fs.readFileSync(path.join(dir, f), 'utf8').replace(/^const (RACE_\w+)/m, 'global.$1'));
const W = require(path.join(dir, 'sim.js'));
['coop', 'hunt', 'td', 'br'].forEach(function (mode) {
  for (let m = 0; m < Math.min(3, W.RUIN_N || 3); m++) {
    const S = new W.Sim(); S.mode = mode; S.map = m;
    S.addPlayer('a', 'a', {}); S.addPlayer('b', 'b', {});
    S.startDay(1);
    assert.strictEqual(S.phase, 'play', mode + ' 開局');
    for (let i = 0; i < 600; i++) { S.step(0.1); S.events.length = 0; S.snapshot(); }
    S.players.forEach(function (p) { assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), mode + ' 玩家座標'); });
    S.monsters.forEach(function (q) { assert.ok(Number.isFinite(q.x) && Number.isFinite(q.z), mode + ' 怪物座標'); });
  }
  console.log('mode ok', mode);
});
