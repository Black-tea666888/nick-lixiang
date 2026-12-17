// 賽車模擬測試：玩家依序經過所有檢查點跑完 3 圈，應該完賽並得到名次
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'js');
for (const f of ['race_tracks.js', 'race_arenas.js']) {
  const src = fs.readFileSync(path.join(dir, f), 'utf8').replace(/^const (RACE_\w+)/m, 'global.$1');
  eval.call(global, src);
}
const W = require(path.join(dir, 'sim.js'));
const S = new W.Sim(); S.mode = 'race'; S.map = W.arenaIdx(0);
S.addPlayer('me', 'me', {});
const info = S.startDay(1);
assert.strictEqual(S.phase, 'play');
assert.ok(info.spawns.me && info.spawns.me.length === 3, '起跑資訊要帶朝向');
assert.ok(S.race.t < 0, '要有起跑倒數');
assert.ok(!S.boardPos && !S.trophy, '賽道上不能放圈圈叉叉桌與獎盃');
const p = S.player('me'); let end = null;
for (let guard = 0; guard < 500 && S.phase === 'play'; guard++) {
  if (p.rc.next === 0) {   // 回到起點那一段：要從後往前越過終點線才算一圈
    const F = S.race.fin; p.x = F.x - F.dx * 1.5; p.z = F.z - F.dz * 1.5; S.step(0.1); p.x = F.x + F.dx * 1.5; p.z = F.z + F.dz * 1.5;
  } else { const cp = S.race.cps[p.rc.next]; p.x = cp[0]; p.z = cp[1]; }
  for (let i = 0; i < 40; i++) S.step(0.1);
  S.events.forEach(function (e) { if (e.t === 'end') end = e; }); S.events.length = 0;
}
assert.ok(end && end.win && end.rr, '應該完賽');
assert.ok(end.rr.rank >= 1 && end.rr.n >= 1, '要有名次');
// 只是停在終點線附近（沒有從後往前越過）不算一圈
{ const S2 = new W.Sim(); S2.mode = 'race'; S2.map = W.arenaIdx(0); S2.addPlayer('me', 'me', {}); S2.startDay(1);
  const q = S2.player('me'), F = S2.race.fin; for (let i = 0; i < 40; i++) S2.step(0.1);
  q.rc.next = 0; q.x = F.x + F.dx * 2; q.z = F.z + F.dz * 2; S2.step(0.1); q.x = F.x - F.dx * 2; q.z = F.z - F.dz * 2; S2.step(0.1);
  assert.strictEqual(q.rc.lap, 0, '倒著開過終點線不能算一圈'); }
console.log('race ok', JSON.stringify(end.rr));
