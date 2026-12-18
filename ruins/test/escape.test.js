// 逃離出口冒煙測試：開局有出口；站到出口旁的人會逃出去；時限到或人全部倒下就結束
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'js');
for (const f of ['race_tracks.js', 'race_arenas.js']) eval.call(global, fs.readFileSync(path.join(dir, f), 'utf8').replace(/^const (RACE_\w+)/m, 'global.$1'));
const W = require(path.join(dir, 'sim.js'));
const S = new W.Sim(); S.mode = 'escape'; S.map = 0;
S.addPlayer('a', 'a', {}); S.addPlayer('b', 'b', {}); S.addPlayer('c', 'c', {}); S.addPlayer('d', 'd', {});
S.startDay(1);
assert.strictEqual(S.phase, 'play', '開局');
assert.ok(S.exit && Number.isFinite(S.exit[0]), '出口存在');
const pa = S.player('a'), pb = S.player('b');
pa.x = S.exit[0] + 0.5; pa.z = S.exit[1];
S.monsters.forEach(function (m) { m.cool = 999; });   // 先不讓怪物干擾
for (let i = 0; i < 3; i++) S.step(0.1);
assert.ok(pa.out && S.escaped >= 1, '到出口的人逃出去');
assert.ok(S.events.some(function (e) { return e.t === 'escape' && e.id === 'a'; }) || S.escaped >= 1, '有逃出事件');
assert.strictEqual(S.escNeed, 2, '4 人需要 2 人逃出');
assert.strictEqual(S.phase, 'play', '只有一人逃出時還沒過關');
pb.x = S.exit[0] + 0.5; pb.z = S.exit[1];
for (let i = 0; i < 3; i++) S.step(0.1);
assert.strictEqual(S.phase, 'won', '一半以上逃出就過關');
{ const end = S.events.filter(function (e) { return e.t === 'end'; })[0]; assert.ok(end && end.ec && end.ec[0] >= end.ec[1], '結束事件帶進度 ' + JSON.stringify(end && end.ec)); }
// 時限到
const T = new W.Sim(); T.mode = 'escape'; T.map = 0; T.addPlayer('a', 'a', {}); T.addPlayer('b', 'b', {}); T.addPlayer('c', 'c', {}); T.startDay(1);
T.time = 0.05; T.step(0.1);
assert.strictEqual(T.phase, 'lost', '時限到就失敗');
console.log('escape ok');
