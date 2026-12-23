/* 大逃殺空投：時間到才出現、落地後才撿得到、落點在安全區內、撿了滿血＋護甲＋火力，而且不會重生 */
'use strict';
const assert = require('assert');
global.window = global;
const W = (function () { const m = require('../js/sim.js'); return m && m.Sim ? m : global.RR.World; })();
const s = new W.Sim(); s.mode = 'br'; s.map = 1; s.addPlayer('me', 'me', {}); s.startDay ? s.startDay(1) : s.start(1);
s.players = s.players.slice(0, 2); s.players[1].ai = false; s.players[1].hp = 1e9;
const me = s.players[0]; let air = null, landed = 0;
for (let t = 0; t < 60 && !landed; t += 0.05) {
  s.players.forEach(function (p) { p.hp = 100; }); s.step(0.05);
  s.events.splice(0).forEach(function (e) { if (e.t === 'adrop') { air = e; air.at = t; } if (e.t === 'drop' && air && e.list[0][0] === air.i) landed = t; });
  if (air && !landed) assert(s.items[air.i].taken, '還在空中不能撿');
}
assert(air && air.at > 39 && air.at < 45, '第 40 秒左右空投'); assert(landed - air.at > 5.5, '落地要 6 秒');
assert(Math.hypot(air.x - s.zone.x, air.z - s.zone.z) <= s.zone.r, '落在安全區內');
me.x = air.x; me.z = air.z; me.hp = 30; s.step(0.05);
assert(me.armor && me.boost && me.hp >= 149, '滿血護甲＋火力'); assert(s.items[air.i].taken && !(s.items[air.i].rt > 0), '不重生');
console.log('airdrop ok');
