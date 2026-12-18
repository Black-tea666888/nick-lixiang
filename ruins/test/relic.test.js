// 奪寶冒煙測試：搶 3 座獎盃過關；每搶一座會換地點出現下一座；時間到就失敗
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'js');
for (const f of ['race_tracks.js', 'race_arenas.js']) eval.call(global, fs.readFileSync(path.join(dir, f), 'utf8').replace(/^const (RACE_\w+)/m, 'global.$1'));
const W = require(path.join(dir, 'sim.js'));
const S = new W.Sim(); S.mode = 'relic'; S.map = 0;
S.addPlayer('a', 'a', {}); S.addPlayer('b', 'b', {});
S.startDay(1);
assert.strictEqual(S.phase, 'play', '開局');
assert.ok(S.trophy, '有第一座獎盃');
const pa = S.player('a');
function grab() {
  pa.x = S.trophy[0]; pa.z = S.trophy[1]; pa.rs = true; pa.grabT = 2.95;
  S.step(0.1);
}
const first = S.trophy.slice();
grab();
assert.strictEqual(S.relicN, 1, '搶到第 1 座');
assert.strictEqual(S.phase, 'play', '1 座還沒過關');
assert.ok(S.trophy && (S.trophy[0] !== first[0] || S.trophy[1] !== first[1]), '下一座換地點');
grab();
assert.strictEqual(S.relicN, 2, '搶到第 2 座');
grab();
assert.strictEqual(S.phase, 'won', '3 座過關');
{ const end = S.events.filter(function (e) { return e.t === 'end'; })[0]; assert.ok(end && end.ec && end.ec[0] >= end.ec[1], '結束事件帶進度 ' + JSON.stringify(end && end.ec)); }
const T = new W.Sim(); T.mode = 'relic'; T.map = 0; T.addPlayer('a', 'a', {}); T.startDay(1);
T.time = 0.05; T.step(0.1);
assert.strictEqual(T.phase, 'lost', '時間到就失敗');
console.log('relic ok');
