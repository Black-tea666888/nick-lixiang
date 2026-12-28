// 怪物出手：先蓄力再撲。站著不動會被打、往旁邊閃一定躲得掉、有護盾不會被當目標、後期直直後退躲不掉
const fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', 'js');
for (const f of ['race_tracks.js', 'race_arenas.js']) eval.call(global, fs.readFileSync(path.join(dir, f), 'utf8').replace(/^const (RACE_\w+)/m, 'global.$1'));
const W = require(path.join(dir, 'sim.js'));
// 找一塊四周都空的地：戶外地圖
function arena(day, type) {
  const S = new W.Sim(); S.mode = 'coop'; S.map = 7; S.addPlayer('a', 'a', {}); S.startDay(day); const p = S.players[0], m = S.monsters[0];
  let c = null; W.floorCells.forEach(function (f) { const x = (f[0] + 0.5) * W.CS, z = (f[1] + 0.5) * W.CS; if (c || Math.hypot(x - W.VAN[0], z - W.VAN[1]) < 9) return; for (let dx = -5; dx <= 5; dx += 0.5) for (let dz = -5; dz <= 5; dz += 0.5) if (W.blocked(x + dx, z + dz, 0.4)) return; c = [x, z]; });
  assert.ok(c, '要有空地'); S.monsters = [m]; m.type = type || 0; m.statue = false; m.under = false; m.dead = m.cool = 0; m.state = 'chase'; m.target = 'a'; m.x = c[0]; m.z = c[1]; p.x = c[0]; p.z = c[1] + 2.2; p.hp = 100; p.monCd = 0; m.rot = 0; return { S: S, p: p, m: m };
}
function run(day, type, move, pre) {
  const q = arena(day, type), log = []; if (pre) pre(q); let t = 0, wind = -1, end = null;
  while (t < 1.4 && !end) { q.S.events.length = 0; q.S._monster(q.m, 0, 1 / 30, [q.p]); t += 1 / 30; q.S.events.forEach(function (e) { log.push(e.t); if (e.t === 'wind') wind = t; if (e.t === 'hit' || e.t === 'whiff' || e.t === 'caught') end = { t: e.t, dt: t - wind }; }); if (wind >= 0 && t - wind > 0.18) move(q.p, 1 / 30); }   // 0.18 秒反應時間
  return { end: end, hp: q.p.hp, wind: wind, log: log };
}
const still = function () {}, side = function (p, d) { p.x += 4.2 * d; }, back = function (p, d) { p.z += 4.2 * d; };
[1, 5, 12].forEach(function (d) { const a = run(d, 0, still); assert.strictEqual(a.end && a.end.t, 'hit', '第 ' + d + ' 關站著不動要被打 ' + a.log); assert.strictEqual(a.hp, 50); assert.ok(a.end.dt >= 0.4, '至少 0.4 秒預告：' + a.end.dt); });
[1, 5, 12].forEach(function (d) { const a = run(d, 0, side); assert.strictEqual(a.end && a.end.t, 'whiff', '第 ' + d + ' 關用走的往旁邊閃要躲得掉 ' + JSON.stringify(a)); assert.strictEqual(a.hp, 100); });
assert.strictEqual(run(1, 0, back).end.t, 'whiff', '第 1 關後退躲得掉'); assert.strictEqual(run(14, 0, back).end.t, 'hit', '後期直直後退躲不掉');
assert.ok(run(3, 3, still).end.dt > run(3, 0, still).end.dt + 0.15, '重型蓄力比較久');
const sh = run(1, 0, still, function (q) { q.p.shieldT = 5; }); assert.ok(sh.wind < 0 && sh.hp === 100, '有護盾不出手');
const st = arena(1, 0); st.S._monster(st.m, 0, 1 / 30, [st.p]); assert.ok(st.m.wind > 0); st.m.cool = 1; st.S._monster(st.m, 0, 1 / 30, [st.p]); assert.strictEqual(st.m.wind, 0, '被定住要中斷');
console.log('strike ok');
