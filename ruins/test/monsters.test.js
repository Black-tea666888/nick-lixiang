// 怪物種類冒煙測試：第 4 關清剿有飛行、鑽地、重型；重型血量約一般的 2.2 倍、走得比較慢
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'js');
for (const f of ['race_tracks.js', 'race_arenas.js']) eval.call(global, fs.readFileSync(path.join(dir, f), 'utf8').replace(/^const (RACE_\w+)/m, 'global.$1'));
const W = require(path.join(dir, 'sim.js'));
const S = new W.Sim(); S.mode = 'hunt'; S.map = 0; S.addPlayer('a', 'a', {}); S.startDay(4);
const types = S.monsters.map(function (m) { return m.type; });
assert.ok(types.indexOf(1) >= 0, '有飛行怪');
assert.ok(types.indexOf(2) >= 0, '有鑽地怪');
assert.ok(types.indexOf(3) >= 0, '有重型怪');
const tank = S.monsters.filter(function (m) { return m.type === 3; })[0], norm = S.monsters.filter(function (m) { return m.type === 0; })[0];
assert.ok(tank.hp > norm.hp * 2 && tank.hp < norm.hp * 2.5, '重型血量約 2.2 倍：' + tank.hp + ' vs ' + norm.hp);
// 第 1 關沒有重型
const E = new W.Sim(); E.mode = 'hunt'; E.map = 0; E.addPlayer('a', 'a', {}); E.startDay(1);
assert.ok(E.monsters.every(function (m) { return m.type !== 3; }), '第 1 關沒有重型');
// 跑一段時間不出錯
for (let i = 0; i < 300; i++) S.step(0.05);
assert.ok(S.phase === 'play' || S.phase === 'won' || S.phase === 'lost', '模擬正常');
console.log('monsters ok');
