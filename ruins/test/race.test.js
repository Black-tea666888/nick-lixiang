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
  const cp = S.race.cps[p.rc.next]; p.x = cp[0]; p.z = cp[1];
  for (let i = 0; i < 40; i++) S.step(0.1);
  S.events.forEach(function (e) { if (e.t === 'end') end = e; }); S.events.length = 0;
}
assert.ok(end && end.win && end.rr, '應該完賽');
assert.ok(end.rr.rank >= 1 && end.rr.n >= 1, '要有名次');
console.log('race ok', JSON.stringify(end.rr));
